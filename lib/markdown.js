'use strict';

const { parseHtml, elementText, qualifyUrl, dedupeMarquees, clean } = require('./html-text');
const { tourRoomNames } = require('./document');

const INLINE_TAGS = new Set(['span', 'small', 'strong', 'em', 'b', 'i', 'abbr', 'sup', 'sub', 'label']);

function escapeMd(value) {
  return clean(value).replace(/\\/g, '\\\\').replace(/[\[\]]/g, '\\$&');
}

function joinInline(current, addition) {
  if (!addition) return current;
  if (!current || /\s$/.test(current) || /^\s/.test(addition)) return `${current}${addition}`;
  const prev = current.slice(-1);
  const letter = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/;
  if (letter.test(prev) && /^\d+$/.test(addition)) return `${current}${addition}`;
  if (letter.test(addition[0])) return `${current} ${addition}`;
  return `${current}${addition}`;
}

function skip(element) {
  if (!element || element.nodeType !== 1) return true;
  const tag = String(element.tagName || '').toLowerCase();
  if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'template') return true;
  if (element.getAttribute && element.getAttribute('aria-hidden') === 'true') return true;
  if (element.hasAttribute && element.hasAttribute('hidden')) return true;
  if (element.id === 'imageModal') return true;
  if (element.classList && element.classList.contains('hamburger')) return true;
  if (element.classList && element.classList.contains('typology-options')) return true;
  if (tag === 'input' && element.getAttribute('name') === 'company') return true;
  return false;
}

function isImagePath(url) {
  return /\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/i.test(url || '');
}

function renderImage(element, origin, srcOverride) {
  const alt = element.getAttribute('alt') || '';
  const src = srcOverride || element.getAttribute('src') || '';
  if (!src) return '';
  return `![${escapeMd(alt)}](${qualifyUrl(src, origin)})`;
}

function renderInline(element, origin) {
  if (!element || skip(element)) return '';
  let text = '';
  for (const child of element.childNodes || []) {
    if (child.nodeType === 3) {
      text += child.text || '';
      continue;
    }
    if (child.nodeType !== 1 || skip(child)) continue;
    const tag = String(child.tagName || '').toLowerCase();
    if (tag === 'br') {
      text += '\n';
      continue;
    }
    if (tag === 'a') {
      text += renderAnchor(child, origin, true);
      continue;
    }
    if (tag === 'img') {
      text += ` ${renderImage(child, origin)} `;
      continue;
    }
    text += renderInline(child, origin);
  }
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
}

function renderAnchor(element, origin, inline) {
  const href = element.getAttribute('href') || '';
  const image = element.querySelector('img');
  if (image && isImagePath(href)) return renderImage(image, origin, href);
  if (image && !clean(elementText(element).replace(elementText(image), ''))) {
    return renderImage(image, origin);
  }
  const label = renderInline(element, origin) || clean(elementText(element));
  if (!label) return '';
  const target = qualifyUrl(href, origin) || href;
  const markdown = `[${escapeMd(label)}](${target})`;
  return inline ? markdown : markdown;
}

function renderTable(table) {
  const rows = [...table.querySelectorAll('tr')].map((row) => {
    const cells = [];
    for (const cell of row.querySelectorAll('th, td')) {
      const span = Number(cell.getAttribute('colspan') || 1);
      cells.push(elementText(cell).replace(/\|/g, '\\|').replace(/\n/g, ' '));
      for (let index = 1; index < span; index += 1) cells.push('');
    }
    return cells;
  }).filter((row) => row.length);
  if (!rows.length) return '';
  const width = Math.max(...rows.map((row) => row.length));
  const padded = rows.map((row) => {
    const copy = row.slice();
    while (copy.length < width) copy.push('');
    return copy;
  });
  const header = padded[0];
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...padded.slice(1).map((row) => `| ${row.join(' | ')} |`),
  ];
  return `${lines.join('\n')}\n\n`;
}

function renderForm(form) {
  const lines = ['Formulario de contacto:'];
  for (const field of form.querySelectorAll('input, textarea')) {
    if (skip(field)) continue;
    const type = (field.getAttribute('type') || field.tagName || '').toLowerCase();
    if (type === 'hidden' || type === 'submit') continue;
    const label = field.getAttribute('placeholder') || field.getAttribute('aria-label') || field.getAttribute('name');
    if (!label) continue;
    lines.push(`- ${label}${field.hasAttribute('required') ? ' (obligatorio)' : ''}`);
  }
  const button = form.querySelector('button');
  const buttonText = button ? clean(button.text) : '';
  if (buttonText) lines.push(`- ${buttonText}`);
  return `${lines.join('\n')}\n\n`;
}

function renderVideo(video, origin) {
  const source = video.querySelector('source')?.getAttribute('src') || video.getAttribute('src') || '';
  const poster = video.getAttribute('poster') || '';
  const parts = [];
  if (source) parts.push(`[Vídeo](${qualifyUrl(source, origin)})`);
  if (poster) parts.push(`![Vídeo](${qualifyUrl(poster, origin)})`);
  return parts.length ? `${parts.join('\n\n')}\n\n` : '';
}

function renderBlock(element, origin) {
  if (!element || skip(element)) return '';
  const tag = String(element.tagName || '').toLowerCase();
  if (tag === 'table') return renderTable(element);
  if (tag === 'form') return renderForm(element);
  if (tag === 'video') return renderVideo(element, origin);
  if (tag === 'img') return `${renderImage(element, origin)}\n\n`;
  if (/^h[1-6]$/.test(tag)) {
    const text = renderInline(element, origin).replace(/\s*\n\s*/g, ' ').trim();
    return text ? `${'#'.repeat(Number(tag[1]))} ${text}\n\n` : '';
  }
  if (tag === 'ul' || tag === 'ol') {
    const items = element.childNodes.filter((node) => node.nodeType === 1 && String(node.tagName).toLowerCase() === 'li');
    const lines = items.map((item, index) => {
      const text = renderInline(item, origin);
      return text ? `${tag === 'ol' ? `${index + 1}.` : '-'} ${text}` : '';
    }).filter(Boolean);
    return lines.length ? `${lines.join('\n')}\n\n` : '';
  }

  let buffer = '';
  let inline = '';
  const flush = () => {
    const text = inline.replace(/[ \t]{2,}/g, ' ').trim();
    if (text) buffer += `${text}\n\n`;
    inline = '';
  };

  for (const child of element.childNodes || []) {
    if (child.nodeType === 3) {
      inline += child.text || '';
      continue;
    }
    if (child.nodeType !== 1 || skip(child)) continue;
    const childTag = String(child.tagName || '').toLowerCase();
    if (childTag === 'br') {
      inline += '\n';
      continue;
    }
    if (INLINE_TAGS.has(childTag)) {
      inline = joinInline(inline, renderInline(child, origin));
      continue;
    }
    if (childTag === 'a' && !child.querySelector('div, p, section, table, ul, ol, h1, h2, h3, h4, img, video')) {
      inline += ` ${renderAnchor(child, origin, true)} `;
      continue;
    }
    flush();
    if (childTag === 'a') buffer += `${renderAnchor(child, origin, false)}\n\n`;
    else if (childTag === 'img') buffer += `${renderImage(child, origin)}\n\n`;
    else buffer += renderBlock(child, origin);
  }
  flush();
  return buffer;
}

function htmlToMarkdown(html, { origin, page = 'home' } = {}) {
  const root = parseHtml(html);
  dedupeMarquees(root);
  const title = clean(root.querySelector('title')?.text || '');
  const description = root.querySelector('meta[name="description"]')?.getAttribute('content') || '';
  let markdown = '';
  if (title) markdown += `# ${clean(title)}\n\n`;
  if (description) markdown += `${clean(description)}\n\n`;
  const body = root.querySelector('body');
  if (body) markdown += renderBlock(body, origin);
  if (page === 'tour') {
    const rooms = tourRoomNames(html);
    if (rooms.length) {
      markdown += `## Estancias\n\n${rooms.map((room) => `- ${room}`).join('\n')}\n\n`;
    }
  }
  return `${markdown.replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

module.exports = { htmlToMarkdown };
