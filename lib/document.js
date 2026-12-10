'use strict';

const { clean, elementText, parseHtml, parseEuro } = require('./html-text');

function metaContent(root, name) {
  return root.querySelector(`meta[name="${name}"]`)?.getAttribute('content') || '';
}

function extractOffers(root) {
  const table = root.querySelector('table');
  if (!table) return [];
  const offers = [];
  for (const row of table.querySelectorAll('tbody tr')) {
    const cells = row.querySelectorAll('td');
    if (!cells.length) continue;
    const price = parseEuro(elementText(cells[cells.length - 1]));
    if (cells.length >= 4) {
      const nameCell = cells[0];
      const type = clean(nameCell.querySelector('.type-label')?.text || '');
      const inclusions = clean(nameCell.querySelector('.unit-inclusions')?.text || '');
      const textNode = [...nameCell.childNodes].find((node) => node.nodeType === 3 && clean(node.text));
    const name = clean(textNode ? textNode.text : elementText(nameCell));
      offers.push({
        kind: 'vivienda',
        name,
        type,
        inclusions,
        interior: clean(elementText(cells[1])),
        exterior: clean(elementText(cells[2])),
        ...price,
      });
      continue;
    }
    offers.push({
      kind: 'anexo',
      name: clean(elementText(cells[0])),
      type: '',
      inclusions: '',
      interior: '',
      exterior: '',
      ...price,
    });
  }
  return offers;
}

function extractTypologies(root) {
  return [...root.querySelectorAll('.project-type')].map((card) => ({
    name: clean(card.querySelector('h3')?.text || ''),
    paragraphs: [...card.querySelectorAll('p')].map((paragraph) => elementText(paragraph)).filter(Boolean),
  }));
}

function extractJoined(typologies) {
  for (const typology of typologies) {
    const priceParagraph = typology.paragraphs.find((paragraph) => /\(5 hab/.test(paragraph));
    if (!priceParagraph) continue;
    const priceMatch = priceParagraph.match(/(\d{1,3}(?:\.\d{3})+)\s*€\s*\(5 hab/);
    if (!priceMatch) continue;
    const detail = typology.paragraphs.find((paragraph) => /5 habitaciones/.test(paragraph)) || '';
    const areas = [...detail.matchAll(/(\d+)\s*m²/g)];
    return {
      typology: typology.name,
      priceParagraph,
      detail,
      amount: Number(priceMatch[1].replace(/\./g, '')),
      area: areas.length ? Number(areas[areas.length - 1][1]) : null,
    };
  }
  return null;
}

function extractTimeline(root) {
  return [...root.querySelectorAll('.timeline-item')].map((item) => ({
    date: clean(item.querySelector('.date')?.text || ''),
    label: clean(item.querySelector('.label')?.text || ''),
    done: Boolean(item.classList && item.classList.contains('done')),
  })).filter((item) => item.date || item.label);
}

function extractFeatures(root) {
  return [...root.querySelectorAll('.feature')].map((feature) => ({
    name: clean(feature.querySelector('h4')?.text || ''),
    value: clean(feature.querySelector('p')?.text || ''),
  })).filter((feature) => feature.name && feature.value);
}

function extractPayments(root) {
  return [...root.querySelectorAll('.payment-step')].map((step) => ({
    percent: clean(step.querySelector('.pct')?.text || ''),
    description: elementText(step.querySelector('.desc')),
  })).filter((step) => step.percent);
}

function extractContact(root) {
  const phoneLink = root.querySelector('a[href^="tel:"]');
  const emailLink = root.querySelector('a[href^="mailto:"]');
  return {
    phone: phoneLink ? clean(phoneLink.text) : '',
    phoneHref: phoneLink?.getAttribute('href') || '',
    email: emailLink ? clean(emailLink.text) : '',
    emailHref: emailLink?.getAttribute('href') || '',
  };
}

function extractHome(html) {
  const root = parseHtml(html);
  const typologies = extractTypologies(root);
  const joined = extractJoined(typologies);
  const location = root.querySelector('#location .section-text');
  const modelLink = root.querySelector('#model-3d a[href]');
  return {
    lang: root.querySelector('html')?.getAttribute('lang') || 'es',
    title: clean(root.querySelector('title')?.text || ''),
    description: clean(metaContent(root, 'description')),
    h1: clean(root.querySelector('h1')?.text || ''),
    offers: extractOffers(root),
    typologies,
    joined,
    timeline: extractTimeline(root),
    features: extractFeatures(root),
    payments: extractPayments(root),
    contact: extractContact(root),
    pricingNote: elementText(root.querySelector('.pricing-note')),
    legal: elementText(root.querySelector('footer')),
    location: elementText(location),
    model: modelLink ? {
      href: modelLink.getAttribute('href') || '',
      label: clean(modelLink.text),
      note: elementText(root.querySelector('.model-3d-note')),
    } : null,
    addressLine: 'C/ Costa Pacheco 6-8',
  };
}

function tourRoomNames(html) {
  const block = String(html).match(/const ROOM_DEFS = \{([\s\S]*?)\n\};/);
  if (!block) return [];
  return [...block[1].matchAll(/name:\s*'([^']+)'/g)].map((match) => match[1]);
}

function extractTour(html) {
  const root = parseHtml(html);
  return {
    lang: root.querySelector('html')?.getAttribute('lang') || 'es',
    title: clean(root.querySelector('title')?.text || ''),
    subtitle: clean(root.querySelector('.ld-sub')?.text || ''),
    brand: clean(root.querySelector('.ld-brand')?.text || ''),
    rooms: tourRoomNames(html),
  };
}

module.exports = {
  extractHome,
  extractTour,
  extractOffers,
  tourRoomNames,
};
