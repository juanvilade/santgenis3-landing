'use strict';

const fs = require('fs');
const path = require('path');
const { CANONICAL_ORIGIN } = require('../lib/negotiate');
const { buildHomeSchema, buildTourSchema, serializeJsonLd } = require('../lib/schema');

const root = path.join(__dirname, '..');

function upsert(file, { canonical, alternate, schema }) {
  const source = fs.readFileSync(file, 'utf8');
  let html = source
    .replace(/\n?<link rel="canonical"[^>]*>/g, '')
    .replace(/\n?<link rel="alternate" type="text\/markdown"[^>]*>/g, '')
    .replace(/\n?<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
  const links = [
    `<link rel="canonical" href="${canonical}">`,
    `<link rel="alternate" type="text/markdown" href="${alternate}" title="Versión Markdown">`,
  ].join('\n');
  if (html.includes('<meta name="description"')) {
    html = html.replace(/(<meta name="description"[^>]*>)/, `$1\n${links}`);
  } else {
    html = html.replace(/(<title>[\s\S]*?<\/title>)/, `$1\n  ${links}`);
  }
  const json = `<script type="application/ld+json">\n${serializeJsonLd(schema)}\n</script>\n`;
  html = html.replace('</head>', `${json}</head>`);
  fs.writeFileSync(file, html);
}

const homePath = path.join(root, 'index.html');
const tourPath = path.join(root, 'tour', 'index.html');
upsert(homePath, {
  canonical: `${CANONICAL_ORIGIN}/`,
  alternate: '/index.md',
  schema: buildHomeSchema(fs.readFileSync(homePath, 'utf8')),
});
upsert(tourPath, {
  canonical: `${CANONICAL_ORIGIN}/tour`,
  alternate: '/tour/index.md',
  schema: buildTourSchema(fs.readFileSync(tourPath, 'utf8')),
});
