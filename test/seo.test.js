'use strict';

const fs = require('fs');
const path = require('path');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8');
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));

describe('robots.txt', () => {
  it('allows every crawler, including AI agents, and points at the sitemap', () => {
    assert.match(robots, /User-agent:\s*\*/);
    assert.match(robots, /Allow:\s*\//);
    assert.match(robots, /Sitemap:\s*https:\/\/santgenis3\.com\/sitemap\.xml/);
    assert.equal(/disallow:\s*\//i.test(robots), false);
    assert.equal(/gptbot|claudebot|perplexity/i.test(robots), false);
    assert.equal(/\.md/.test(robots), false);
  });
});

describe('sitemap.xml', () => {
  it('lists only the canonical html urls', () => {
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    assert.deepEqual(locs, ['https://santgenis3.com/', 'https://santgenis3.com/tour']);
    assert.equal((sitemap.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) || []).length, 2);
    assert.equal(sitemap.includes('.md'), false);
    assert.equal(sitemap.includes('llms.txt'), false);
    assert.equal(sitemap.includes('www.santgenis3.com'), false);
  });
});

describe('canonical host redirect', () => {
  it('prepares a 301 from www to the apex without touching other hosts', () => {
    const www = vercel.redirects.find((rule) => rule.destination === 'https://santgenis3.com/$1');
    assert.equal(www.statusCode, 301);
    assert.equal(www.has[0].value, 'www.santgenis3.com');
    assert.equal(vercel.proxy.matcher.includes('/'), false);
    assert.equal(vercel.proxy.matcher.includes('/tour'), false);
    assert.deepEqual(vercel.proxy.matcher, ['/index.md', '/llms.txt', '/tour/index.md', '/tour.md']);
  });
});
