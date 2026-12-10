'use strict';

const fs = require('fs');
const path = require('path');
const { requestOrigin } = require('./negotiate');
const { htmlToMarkdown } = require('./markdown');
const { toLlms } = require('./llms');

const ROOT = path.join(__dirname, '..');
const FILES = {
  home: path.join(ROOT, 'index.html'),
  tour: path.join(ROOT, 'tour', 'index.html'),
};

function machineHeaders({ contentType, canonical, alternate }) {
  const links = [`<${canonical}>; rel="canonical"`];
  if (alternate) links.push(`<${alternate}>; rel="alternate"; type="text/markdown"`);
  return {
    'Content-Type': contentType,
    Vary: 'Accept, User-Agent',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
    Link: links.join(', '),
  };
}

function renderPage(page, { host = '', proto = 'https' } = {}) {
  if (page !== 'home' && page !== 'tour' && page !== 'llms') return null;
  const origin = requestOrigin(host, proto);
  if (page === 'llms') {
    return {
      body: toLlms({
        homeHtml: fs.readFileSync(FILES.home, 'utf8'),
        tourHtml: fs.readFileSync(FILES.tour, 'utf8'),
        origin,
      }),
      headers: machineHeaders({
        contentType: 'text/plain; charset=utf-8',
        canonical: `${origin}/llms.txt`,
      }),
    };
  }
  const html = fs.readFileSync(FILES[page], 'utf8');
  const canonicalPath = page === 'home' ? '/' : '/tour';
  const alternatePath = page === 'home' ? '/index.md' : '/tour/index.md';
  return {
    body: htmlToMarkdown(html, { origin, page }),
    headers: machineHeaders({
      contentType: 'text/markdown; charset=utf-8',
      canonical: `${origin}${canonicalPath}`,
      alternate: `${origin}${alternatePath}`,
    }),
  };
}

module.exports = { renderPage, FILES };
