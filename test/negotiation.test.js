'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { classifyVisitor, prefersMarkdown } = require('../lib/visitors');
const { negotiate } = require('../lib/negotiate');
const { recordVisitorClass } = require('../lib/analytics');

const BROWSER = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const GOOGLE = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const BING = 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)';

function decision(userAgent, accept = '', pathname = '/') {
  return negotiate({ method: 'GET', pathname, accept, userAgent, host: 'santgenis3.com' });
}

describe('visitor class', () => {
  it('treats browsers and curl as humans', () => {
    assert.equal(classifyVisitor(BROWSER), 'humano');
    assert.equal(classifyVisitor('curl/8.5.0'), 'humano');
  });

  it('recognises the named AI agents', () => {
    for (const ua of ['GPTBot/1.2', 'ChatGPT-User', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot/1.0', 'Google-Extended', 'Applebot-Extended']) {
      assert.equal(classifyVisitor(ua), 'agente-ia', ua);
    }
  });

  it('keeps classic search crawlers out of the AI class', () => {
    assert.equal(classifyVisitor(GOOGLE), 'buscador');
    assert.equal(classifyVisitor(BING), 'buscador');
    assert.equal(classifyVisitor('Mozilla/5.0 (compatible; Applebot/0.1)'), 'buscador');
    assert.equal(classifyVisitor('Mozilla/5.0 (compatible; GoogleOther)'), 'buscador');
  });

  it('groups other automated clients without calling them humans', () => {
    assert.equal(classifyVisitor('facebookexternalhit/1.1'), 'bot-desconocido');
    assert.equal(classifyVisitor('Mozilla/5.0 Chrome-Lighthouse'), 'bot-desconocido');
    assert.equal(classifyVisitor('SomeRandomBot/1.0'), 'bot-desconocido');
    assert.equal(classifyVisitor(''), 'bot-desconocido');
  });
});

describe('markdown preference', () => {
  it('accepts an explicit markdown request', () => {
    assert.equal(prefersMarkdown('text/markdown'), true);
    assert.equal(prefersMarkdown('text/markdown, text/html;q=0.8'), true);
  });

  it('keeps html when markdown is absent, tied or less preferred', () => {
    assert.equal(prefersMarkdown('text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'), false);
    assert.equal(prefersMarkdown('text/html, text/markdown'), false);
    assert.equal(prefersMarkdown('text/html, text/markdown;q=0.1'), false);
    assert.equal(prefersMarkdown('*/*'), false);
    assert.equal(prefersMarkdown(''), false);
  });
});

describe('negotiation', () => {
  it('serves the same html to people, Googlebot, Bingbot and GPTBot', () => {
    const cases = [
      decision(BROWSER, 'text/html', '/'),
      decision('curl/8.5.0', 'text/markdown', '/'),
      decision(GOOGLE, 'text/markdown', '/'),
      decision(BING, 'text/html', '/tour'),
      decision('GPTBot/1.2', 'text/html', '/'),
      decision('ClaudeBot', 'text/markdown', '/tour/'),
    ];
    for (const result of cases) {
      assert.equal(result.action, 'static');
      assert.equal(result.format, 'html');
      assert.equal(result.headers.Vary, undefined);
      assert.equal(result.rewrite, undefined);
    }
  });

  it('serves markdown only at the markdown urls and llms.txt', () => {
    const home = decision(GOOGLE, 'text/html', '/index.md');
    assert.equal(home.action, 'render');
    assert.equal(home.format, 'markdown');
    assert.equal(home.rewrite, '/api/markdown?page=home');
    assert.equal(home.headers.Vary, undefined);

    const tour = decision('GPTBot/1.2', '*/*', '/tour/index.md');
    assert.equal(tour.action, 'render');
    assert.equal(tour.page, 'tour');

    const alias = decision(BROWSER, 'text/markdown', '/tour.md');
    assert.equal(alias.action, 'render');

    const llms = decision(BROWSER, '*/*', '/llms.txt');
    assert.equal(llms.action, 'render');
    assert.equal(llms.format, 'llms');
    assert.equal(llms.page, 'llms');
  });

  it('does not negotiate assets or unsafe methods', () => {
    const asset = negotiate({ method: 'GET', pathname: '/img/render_cp6-8.jpg', userAgent: 'GPTBot' });
    assert.equal(asset.action, 'static');
    assert.deepEqual(asset.headers, {});
    const post = negotiate({ method: 'POST', pathname: '/index.md', userAgent: 'GPTBot' });
    assert.equal(post.action, 'static');
  });
});

describe('analytics beacon', () => {
  it('sends only the class, format and path', async () => {
    const calls = [];
    const original = global.fetch;
    global.fetch = async (url, init) => {
      calls.push({ url, init });
      return { ok: true };
    };
    process.env.VERCEL_URL = 'preview.example.vercel.app';
    delete process.env.VERCEL_WEB_ANALYTICS_ENDPOINT;
    try {
      const sent = await recordVisitorClass({
        origin: 'https://santgenis3.com',
        pathname: '/',
        clase: 'agente-ia',
        formato: 'markdown',
      });
      assert.equal(sent, true);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, 'https://preview.example.vercel.app/_vercel/insights/event');
      assert.equal(calls[0].init.headers.cookie, undefined);
      assert.equal(calls[0].init.headers['x-forwarded-for'], undefined);
      assert.equal(calls[0].init.headers['x-vercel-ip'], undefined);
      assert.equal(calls[0].init.headers['user-agent'], 'SantGenis3VisitorClass/1.0');
      const body = JSON.parse(calls[0].init.body);
      assert.deepEqual(body.ed, { clase: 'agente-ia', formato: 'markdown', ruta: '/' });
      assert.equal(body.o, 'https://santgenis3.com/');
      assert.equal(JSON.stringify(body).includes('GPTBot'), false);
    } finally {
      global.fetch = original;
      delete process.env.VERCEL_URL;
    }
  });
});
