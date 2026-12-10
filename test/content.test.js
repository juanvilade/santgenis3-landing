'use strict';

const fs = require('fs');
const path = require('path');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { extractHome, extractTour } = require('../lib/document');
const { htmlToMarkdown } = require('../lib/markdown');
const { toLlms } = require('../lib/llms');
const { buildHomeSchema, buildTourSchema } = require('../lib/schema');
const { renderPage } = require('../lib/render');

const root = path.join(__dirname, '..');
const homeHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const tourHtml = fs.readFileSync(path.join(root, 'tour', 'index.html'), 'utf8');
const origin = 'https://santgenis3.com';

function jsonLd(html) {
  const match = html.match(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/);
  assert.ok(match, 'expected JSON-LD');
  return JSON.parse(match[1]);
}

describe('home markdown', () => {
  const markdown = htmlToMarkdown(homeHtml, { origin, page: 'home' });
  const home = extractHome(homeHtml);

  it('contains the published prices, inclusions and legal notices', () => {
    for (const offer of home.offers) {
      assert.ok(markdown.includes(offer.text), offer.text);
      assert.ok(markdown.includes(offer.name), offer.name);
      if (offer.inclusions) assert.ok(markdown.includes(offer.inclusions), offer.inclusions);
    }
    assert.ok(markdown.includes(home.pricingNote));
    assert.ok(markdown.includes('no constituye oferta vinculante'));
    assert.ok(markdown.includes('IVA 10%'));
    assert.ok(markdown.includes('AJD 1,5%'));
  });

  it('contains the published timeline, contact and model disclaimer', () => {
    for (const item of home.timeline) {
      assert.ok(markdown.includes(item.date), item.date);
      assert.ok(markdown.includes(item.label), item.label);
    }
    assert.ok(markdown.includes(home.contact.phone));
    assert.ok(markdown.includes(home.contact.email));
    assert.ok(markdown.includes(home.model.href));
    assert.ok(markdown.includes(home.model.note));
    assert.ok(markdown.includes('730.000 €'));
    assert.ok(markdown.includes('140 m²'));
  });

  it('does not repeat the marquee loop or leak implementation text', () => {
    const images = markdown.match(/track_record_elies_pages_35\.jpg/g) || [];
    assert.equal(images.length, 1);
    assert.equal(markdown.includes('<script'), false);
    assert.equal(markdown.includes('company'), false);
    assert.equal(markdown.includes('font-family'), false);
    assert.equal(markdown.includes('08035'), false);
    assert.equal(markdown.includes('Entrega prevista 1T 2028'), false);
  });

  it('points images and the video at the same files', () => {
    assert.ok(markdown.includes(`${origin}/video/sg3-full-tour.mp4`));
    assert.ok(markdown.includes(`${origin}/img/isometricos-v8/bajo-1.webp`));
    assert.ok(markdown.includes('Isométrico de Bajo 1.ª, Garden Houses'));
  });
});

describe('tour markdown', () => {
  const markdown = htmlToMarkdown(tourHtml, { origin, page: 'tour' });
  const tour = extractTour(tourHtml);

  it('uses the visible copy and the room labels shown in the visit', () => {
    assert.ok(markdown.includes(tour.title));
    assert.ok(markdown.includes('Los Miradores · 67m² · Planta tipo'));
    assert.ok(markdown.includes('Planta tipo · Puerta 1ª'));
    assert.ok(markdown.includes('Visita Virtual · Click para comenzar'));
    assert.ok(markdown.includes('SantGenís3'));
    assert.equal(markdown.includes('SantGenís 3'), false);
    for (const room of tour.rooms) assert.ok(markdown.includes(room), room);
    assert.equal(markdown.includes('56.05'), false);
    assert.equal(markdown.includes('x0:'), false);
  });
});

describe('llms.txt', () => {
  const text = toLlms({ homeHtml, tourHtml, origin });
  const home = extractHome(homeHtml);

  it('indexes the promotion with the same prices and notices', () => {
    assert.ok(text.startsWith('# SantGenís3'));
    assert.ok(text.includes(home.description));
    assert.ok(text.includes(home.location));
    assert.ok(text.includes(home.legal));
    assert.ok(text.includes(home.pricingNote));
    assert.ok(text.includes(`${origin}/index.md`));
    assert.ok(text.includes(`${origin}/tour/index.md`));
    for (const offer of home.offers) assert.ok(text.includes(offer.text), offer.text);
    for (const item of home.timeline) assert.ok(text.includes(item.label), item.label);
    assert.ok(text.includes(home.contact.phone));
    assert.ok(text.includes('Herramienta visual de trabajo'));
    assert.equal(text.includes('08035'), false);
  });
});

describe('structured data', () => {
  const schema = buildHomeSchema(homeHtml);
  const offers = schema['@graph'].filter((node) => node['@type'] === 'Offer');
  const home = extractHome(homeHtml);

  it('publishes Residence, Organization and one Offer per published price', () => {
    const types = schema['@graph'].map((node) => node['@type']);
    assert.ok(types.some((type) => Array.isArray(type) && type.includes('Residence') && type.includes('ApartmentComplex')));
    assert.ok(types.includes('Organization'));
    assert.equal(offers.length, home.offers.length + (home.joined ? 1 : 0));
    const residence = schema['@graph'].find((node) => Array.isArray(node['@type']));
    assert.equal(residence.numberOfAccommodationUnits, 8);
    assert.equal(residence.address.streetAddress, 'C/ Costa Pacheco 6-8');
    assert.equal(residence.address.postalCode, undefined);
    assert.equal(JSON.stringify(schema).includes('08035'), false);
  });

  it('keeps offer amounts identical to the table and the joined typology', () => {
    for (const offer of home.offers) {
      const node = offers.find((item) => item.name.startsWith(offer.name));
      assert.ok(node, offer.name);
      if (offer.consult) {
        assert.equal(node.price, undefined);
      } else if (offer.from) {
        assert.equal(node.priceSpecification.minPrice, offer.amount);
        assert.equal(node.priceSpecification.valueAddedTaxIncluded, false);
      } else {
        assert.equal(node.price, String(offer.amount));
        assert.equal(node.valueAddedTaxIncluded, false);
      }
      assert.ok(node.description.includes('no constituye oferta vinculante'));
      assert.ok(node.description.includes('Precios sin impuestos'));
    }
    const joined = offers.find((item) => item['@id'].endsWith('offer-miradores-unidos'));
    assert.equal(joined.price, String(home.joined.amount));
    assert.equal(joined.itemOffered.floorSize.value, home.joined.area);
  });

  it('matches the JSON-LD embedded in the html files', () => {
    assert.deepEqual(jsonLd(homeHtml), schema);
    assert.deepEqual(jsonLd(tourHtml), buildTourSchema(tourHtml));
    assert.match(homeHtml, /<link rel="canonical" href="https:\/\/santgenis3\.com\/">/);
    assert.match(homeHtml, /<meta property="og:url" content="https:\/\/santgenis3\.com\/">/);
    assert.match(homeHtml, /<meta property="og:title" content="SantGenís3 — Residencial Obra Nueva · Vall d'Hebron, Barcelona">/);
    assert.equal(homeHtml.includes('hreflang'), false);
    assert.match(homeHtml, /<link rel="alternate" type="text\/markdown" href="\/index\.md"/);
    assert.match(tourHtml, /<link rel="canonical" href="https:\/\/santgenis3\.com\/tour">/);
    assert.match(tourHtml, /<meta property="og:url" content="https:\/\/santgenis3\.com\/tour">/);
    assert.match(tourHtml, /<meta name="description" content="Los Miradores · 67m² · Planta tipo">/);
    assert.match(tourHtml, /<link rel="alternate" type="text\/markdown" href="\/tour\/index\.md"/);
    assert.equal(tourHtml.includes('hreflang'), false);
    assert.equal(homeHtml.split('<body>')[1].includes('application/ld+json'), false);
  });
});

describe('rendered responses', () => {
  it('returns markdown and llms with negotiation headers and noindex only on those bodies', () => {
    const markdown = renderPage('home', { host: 'www.santgenis3.com', proto: 'https' });
    assert.match(markdown.headers['Content-Type'], /^text\/markdown/);
    assert.match(markdown.headers.Link, /<https:\/\/santgenis3\.com\/>; rel="canonical"/);
    assert.equal(markdown.headers['X-Robots-Tag'], 'noindex');
    assert.equal(markdown.headers.Vary, undefined);
    assert.equal(markdown.headers['Cache-Control'], 'public, max-age=0, must-revalidate');
    assert.ok(markdown.body.includes('590.000 €'));

    const tour = renderPage('tour', { host: 'preview.vercel.app', proto: 'https' });
    assert.match(tour.headers.Link, /<https:\/\/preview\.vercel\.app\/tour>; rel="canonical"/);

    const llms = renderPage('llms', { host: 'santgenis3.com', proto: 'https' });
    assert.match(llms.headers['Content-Type'], /^text\/plain/);
    assert.ok(llms.body.includes('https://santgenis3.com/index.md'));
    assert.equal(renderPage('../etc/passwd', { host: 'santgenis3.com' }), null);
  });
});
