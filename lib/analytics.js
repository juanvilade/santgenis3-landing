'use strict';

// Records the visitor class in the Web Analytics endpoint already used by the
// site. The official server SDK also forwards the visitor IP, cookie and raw
// User-Agent. This beacon sends only the class, the format and the path.
function recordVisitorClass({ origin, pathname, clase, formato }) {
  const endpointHost = process.env.VERCEL_WEB_ANALYTICS_ENDPOINT || process.env.VERCEL_URL;
  if (!endpointHost || !clase || !pathname) return Promise.resolve(false);

  const endpoint = endpointHost.startsWith('http')
    ? endpointHost
    : `https://${endpointHost}/_vercel/insights/event`;
  const headers = {
    'content-type': 'application/json',
    'x-va-server': '1',
    'user-agent': 'SantGenis3VisitorClass/1.0',
  };
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (bypass) headers['x-vercel-protection-bypass'] = bypass;

  return fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      o: `${origin}${pathname}`,
      ts: Date.now(),
      sdkn: 'santgenis3-landing',
      sdkv: '1.0.0',
      r: '',
      en: 'Clase de visitante',
      ed: {
        clase,
        formato,
        ruta: pathname,
      },
    }),
  }).then(() => true).catch(() => false);
}

module.exports = { recordVisitorClass };
