'use strict';

const { renderPage } = require('../lib/render');

module.exports = function handler(req, res) {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).end('Method not allowed');
    return;
  }

  const page = String((req.query && req.query.page) || '');
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const rendered = renderPage(page, { host, proto });
  if (!rendered) {
    res.status(404).end('Not found');
    return;
  }

  for (const [key, value] of Object.entries(rendered.headers)) {
    res.setHeader(key, value);
  }
  if (method === 'HEAD') {
    res.status(200).end();
    return;
  }
  res.status(200).send(rendered.body);
};
