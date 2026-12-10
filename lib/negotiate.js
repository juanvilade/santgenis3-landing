'use strict';

const { classifyVisitor, prefersMarkdown } = require('./visitors');

const CANONICAL_ORIGIN = 'https://santgenis3.com';

const ROUTES = {
  '/': { page: 'home', kind: 'html', alternate: '/index.md', canonicalPath: '/' },
  '/index.html': { page: 'home', kind: 'html', alternate: '/index.md', canonicalPath: '/' },
  '/index.md': { page: 'home', kind: 'markdown', alternate: '/index.md', canonicalPath: '/' },
  '/llms.txt': { page: 'llms', kind: 'llms', alternate: null, canonicalPath: '/llms.txt' },
  '/tour': { page: 'tour', kind: 'html', alternate: '/tour/index.md', canonicalPath: '/tour' },
  '/tour/': { page: 'tour', kind: 'html', alternate: '/tour/index.md', canonicalPath: '/tour' },
  '/tour/index.html': { page: 'tour', kind: 'html', alternate: '/tour/index.md', canonicalPath: '/tour' },
  '/tour/index.md': { page: 'tour', kind: 'markdown', alternate: '/tour/index.md', canonicalPath: '/tour' },
  '/tour.md': { page: 'tour', kind: 'markdown', alternate: '/tour/index.md', canonicalPath: '/tour' },
};

function bareHost(hostHeader) {
  return String(hostHeader || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '');
}

function canonicalOrigin(hostHeader) {
  const host = bareHost(hostHeader);
  if (host === 'santgenis3.com' || host === 'www.santgenis3.com') return CANONICAL_ORIGIN;
  return null;
}

function requestOrigin(hostHeader, proto) {
  return canonicalOrigin(hostHeader) || `${proto || 'https'}://${bareHost(hostHeader) || 'localhost'}`;
}

function normalizePath(pathname) {
  const value = pathname || '/';
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
}

function negotiate({
  method = 'GET',
  pathname = '/',
  accept = '',
  userAgent = '',
  host = '',
} = {}) {
  const path = normalizePath(pathname);
  const route = ROUTES[path];
  const visitorClass = classifyVisitor(userAgent);
  const readable = method === 'GET' || method === 'HEAD';

  if (!route || !readable) {
    return {
      action: 'static',
      visitorClass,
      format: 'html',
      analyticsPath: path === '/' ? '/' : path,
      headers: {},
    };
  }

  const explicitMachineDocument = route.kind === 'markdown' || route.kind === 'llms';
  let serveMachine = explicitMachineDocument;
  if (!explicitMachineDocument) {
    if (visitorClass === 'buscador') serveMachine = false;
    else if (visitorClass === 'agente-ia') serveMachine = true;
    else serveMachine = prefersMarkdown(accept);
  }

  const format = !serveMachine ? 'html' : (route.kind === 'llms' ? 'llms' : 'markdown');
  const analyticsPath = route.canonicalPath;

  if (!serveMachine) {
    const headers = { Vary: 'Accept, User-Agent' };
    if (route.alternate) {
      headers.Link = `<${route.alternate}>; rel="alternate"; type="text/markdown"`;
    }
    return {
      action: 'static',
      visitorClass,
      format,
      page: route.page,
      analyticsPath,
      headers,
    };
  }

  return {
    action: 'render',
    visitorClass,
    format,
    page: route.page,
    analyticsPath,
    rewrite: `/api/markdown?page=${route.page}`,
    headers: {},
  };
}

module.exports = {
  CANONICAL_ORIGIN,
  ROUTES,
  canonicalOrigin,
  requestOrigin,
  negotiate,
};
