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
  it('serves html to a normal browser and to curl', () => {
    for (const ua of [BROWSER, 'curl/8.5.0']) {
      const result = decision(ua, 'text/html');
      assert.equal(result.action, 'static');
      assert.equal(result.format, 'html');
      assert.equal(result.visitorClass, 'humano');
      assert.match(result.headers.Link, /rel="alternate"; type="text\/markdown"/);
      assert.match(result.headers.Vary, /Accept/);
      assert.match(result.headers.Vary, /User-Agent/);
      assert.equal(result.headers['X-Robots-Tag'], undefined);
    }
  });

  it('serves markdown when Accept prefers text/markdown', () => {
    const result = decision('curl/8.5.0', 'text/markdown');
    assert.equal(result.action, 'render');
    assert.equal(result.format, 'markdown');
    assert.equal(result.page, 'home');
    assert.equal(result.rewrite, '/api/markdown?page=home');
  });

  it('serves markdown to known AI agents even if they ask for html', () => {
    const result = decision('Mozilla/5.0 (compatible; GPTBot/1.2)', 'text/html');
    assert.equal(result.visitorClass, 'agente-ia');
    assert.equal(result.action, 'render');
    assert.equal(result.format, 'markdown');
  });

  it('keeps html for Googlebot and Bingbot even when they ask for markdown', () => {
    for (const ua of [GOOGLE, BING]) {
      const result = decision(ua, 'text/markdown');
      assert.equal(result.visitorClass, 'buscador');
      assert.equal(result.action, 'static');
      assert.equal(result.format, 'html');
    }
  });

  it('serves the markdown document itself to every caller, including Googlebot', () => {
    const result = decision(GOOGLE, 'text/html', '/index.md');
    assert.equal(result.action, 'render');
    assert.equal(result.format, 'markdown');
    assert.equal(result.visitorClass, 'buscador');
  });

  it('negotiates the tour and llms.txt separately', () => {
    assert.equal(decision('ClaudeBot', 'text/html', '/tour').rewrite, '/api/markdown?page=tour');
    assert.equal(decision(BROWSER, 'text/html', '/tour/').action, 'static');
    assert.equal(decision(BROWSER, '*/*', '/llms.txt').page, 'llms');
    assert.equal(decision(BROWSER, '*/*', '/llms.txt').format, 'llms');
  });

  it('does not negotiate asset or unsafe methods', () => {
    const asset = negotiate({ method: 'GET', pathname: '/img/render_cp6-8.jpg', userAgent: 'GPTBot' });
    assert.equal(asset.action, 'static');
    assert.deepEqual(asset.headers, {});
    const post = negotiate({ method: 'POST', pathname: '/', userAgent: 'GPTBot' });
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
