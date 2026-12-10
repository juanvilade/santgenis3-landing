import { next, rewrite } from '@vercel/functions';
import { negotiate, requestOrigin } from './lib/negotiate.js';
import { recordVisitorClass } from './lib/analytics.js';

export const config = {
  runtime: 'nodejs',
};

function bareHost(value) {
  return String(value || '').split(',')[0].trim();
}

export default function proxy(request, context) {
  try {
    const url = new URL(request.url);
    const host = bareHost(request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host);
    const proto = bareHost(request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '') || 'https');
    const decision = negotiate({
      method: request.method,
      pathname: url.pathname,
      accept: request.headers.get('accept') || '',
      userAgent: request.headers.get('user-agent') || '',
      host,
    });

    if (decision.visitorClass && decision.analyticsPath) {
      const job = recordVisitorClass({
        origin: requestOrigin(host, proto),
        pathname: decision.analyticsPath,
        clase: decision.visitorClass,
        formato: decision.format,
      });
      if (context && typeof context.waitUntil === 'function') context.waitUntil(job);
    }

    if (decision.action === 'render') {
      return rewrite(new URL(decision.rewrite, request.url));
    }
    return next(decision.headers && Object.keys(decision.headers).length ? { headers: decision.headers } : undefined);
  } catch {
    return next();
  }
}
