'use strict';

const { classifyVisitor } = require('./visitors');

const CANONICAL_ORIGIN = 'https://santgenis3.com';

// HTML routes are never negotiated. Serving a different body for a User-Agent
// or for Accept on the same URL requires Vary, and Vary splits the HTML cache.
// Markdown is a separate URL (/index.md, /tour/index.md, /llms.txt).
const MACHINE_ROUTES = {
  '/index.md': { page: 'home', format: 'markdown', canonicalPath: '/' },
  '/llms.txt': { page: 'llms', format: 'llms', canonicalPath: '/llms.txt' },
  '/tour/index.md': { page: 'tour', format: 'markdown', canonicalPath: '/tour' },
  '/tour.md': { page: 'tour', format: 'markdown', canonicalPath: '/tour' },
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
  userAgent = '',
} = {}) {
  const path = normalizePath(pathname);
  const visitorClass = classifyVisitor(userAgent);
  const readable = method === 'GET' || method === 'HEAD';
  const route = readable ? MACHINE_ROUTES[path] : null;

  if (!route) {
    return {
      action: 'static',
      visitorClass,
      format: 'html',
      analyticsPath: path,
      headers: {},
    };
  }

  return {
    action: 'render',
    visitorClass,
    format: route.format,
    page: route.page,
    analyticsPath: path,
    rewrite: `/api/markdown?page=${route.page}`,
    headers: {},
  };
}

module.exports = {
  CANONICAL_ORIGIN,
  MACHINE_ROUTES,
  canonicalOrigin,
  requestOrigin,
  negotiate,
};
