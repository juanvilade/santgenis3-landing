'use strict';

const { parse } = require('node-html-parser');

function clean(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function elementText(element) {
  if (!element) return '';
  const parts = [];
  function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      parts.push(node.text || '');
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = String(node.tagName || '').toLowerCase();
    if (tag === 'script' || tag === 'style') return;
    if (tag === 'br') {
      parts.push('\n');
      return;
    }
    parts.push(' ');
    for (const child of node.childNodes || []) walk(child);
    parts.push(' ');
  }
  walk(element);
  return parts.join('').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{2,}/g, '\n').trim();
}

function parseHtml(html) {
  return parse(String(html || ''), { blockTextElements: { script: true, style: true, noscript: true } });
}

function qualifyUrl(url, origin) {
  const value = String(url || '').trim();
  if (!value) return '';
  if (/^(https?:|mailto:|tel:|#|data:)/i.test(value)) return value;
  if (value.startsWith('//')) return `https:${value}`;
  const path = value.startsWith('/') ? value : `/${value}`;
  return `${origin}${path}`;
}

function dedupeMarquees(root) {
  for (const inner of root.querySelectorAll('.track-marquee-inner')) {
    const items = inner.childNodes.filter((node) => (
      node.nodeType === 1 && node.classList && node.classList.contains('track-marquee-item')
    ));
    if (items.length < 2 || items.length % 2 !== 0) continue;
    const half = items.length / 2;
    const signature = (item) => item.querySelector('img')?.getAttribute('src') || elementText(item);
    let repeated = true;
    for (let index = 0; index < half; index += 1) {
      if (signature(items[index]) !== signature(items[index + half])) {
        repeated = false;
        break;
      }
    }
    if (!repeated) continue;
    for (let index = half; index < items.length; index += 1) items[index].remove();
  }
}

function parseEuro(value) {
  const text = clean(value);
  const consult = /consultar/i.test(text);
  const from = /desde/i.test(text);
  const match = text.match(/(\d{1,3}(?:\.\d{3})+|\d+)/);
  if (!match) return { text, amount: null, from, consult };
  return {
    text,
    amount: Number(match[1].replace(/\./g, '')),
    from,
    consult,
  };
}

module.exports = {
  clean,
  elementText,
  parseHtml,
  qualifyUrl,
  dedupeMarquees,
  parseEuro,
};
