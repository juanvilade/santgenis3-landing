'use strict';

const { extractHome, extractTour } = require('./document');

function offerCells(offer) {
  if (offer.kind === 'vivienda') {
    const detail = [offer.type, offer.inclusions].filter(Boolean).join('. ');
    return [detail ? `${offer.name} (${detail})` : offer.name, offer.interior, offer.exterior, offer.text];
  }
  return [offer.name, '', '', offer.text];
}

function toLlms({ homeHtml, tourHtml, origin }) {
  const home = extractHome(homeHtml);
  const tour = extractTour(tourHtml);
  const lines = [
    `# ${home.h1 || 'SantGenís3'}`,
    '',
    home.description ? `> ${home.description}` : '',
    '',
    home.location,
    '',
    home.legal,
    '',
    '## Páginas',
    '',
    `- [SantGenís3](${origin}/index.md): promoción, tipologías, calidades, precios, hitos y contacto`,
    `- [Visita virtual de Los Miradores](${origin}/tour/index.md): ${tour.subtitle || tour.title}`,
    '',
    '## Tipologías',
    '',
  ];

  for (const typology of home.typologies) {
    lines.push(`- **${typology.name}**: ${typology.paragraphs.join(' ')}`);
  }

  lines.push('', '## Viviendas y anexos publicados', '');
  lines.push('| Unidad | m² interior | m² exterior | Precio |');
  lines.push('| --- | --- | --- | --- |');
  for (const offer of home.offers) {
    const [name, interior, exterior, price] = offerCells(offer);
    lines.push(`| ${name} | ${interior} | ${exterior} | ${price} |`);
  }

  if (home.pricingNote) {
    lines.push('', home.pricingNote);
  }

  if (home.timeline.length) {
    lines.push('', '## Hitos publicados', '');
    for (const item of home.timeline) {
      lines.push(`- ${item.date}: ${item.label}`);
    }
  }

  if (home.payments.length) {
    lines.push('', '## Forma de pago', '');
    for (const step of home.payments) {
      lines.push(`- ${step.percent}: ${step.description.replace(/\n/g, ' ')}`);
    }
  }

  lines.push('', '## Contacto', '');
  if (home.contact.phone) lines.push(`- Teléfono: [${home.contact.phone}](${home.contact.phoneHref})`);
  if (home.contact.email) lines.push(`- Correo: [${home.contact.email}](${home.contact.emailHref})`);
  lines.push(`- Web: ${origin}/`);
  if (home.model) {
    lines.push('', '## Maqueta', '');
    lines.push(`- [${home.model.label}](${home.model.href})`);
    if (home.model.note) lines.push(`- ${home.model.note}`);
  }
  lines.push('');
  return `${lines.filter((line, index, all) => line !== '' || all[index - 1] !== '').join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

module.exports = { toLlms };
