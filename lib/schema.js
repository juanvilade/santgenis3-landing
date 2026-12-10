'use strict';

const { CANONICAL_ORIGIN } = require('./negotiate');
const { extractHome, extractTour } = require('./document');

const RESIDENCE_ID = `${CANONICAL_ORIGIN}/#santgenis3`;
const ORGANIZATION_ID = `${CANONICAL_ORIGIN}/#agudells-homes`;

function legalDescription(home, extra) {
  return [extra, home.pricingNote, home.legal].filter(Boolean).join(' ');
}

function offerForUnit(home, offer, index) {
  const description = legalDescription(home, [
    offer.type,
    offer.inclusions,
    offer.interior ? `${offer.interior} m² interior` : '',
    offer.exterior ? `${offer.exterior} m² exterior` : '',
  ].filter(Boolean).join('. '));
  const base = {
    '@type': 'Offer',
    '@id': `${CANONICAL_ORIGIN}/#offer-${index + 1}`,
    name: [offer.name, offer.type].filter(Boolean).join(' — '),
    url: `${CANONICAL_ORIGIN}/`,
    availability: 'https://schema.org/InStock',
    seller: { '@id': ORGANIZATION_ID },
    itemOffered: {
      '@type': 'Accommodation',
      name: offer.name,
      accommodationCategory: offer.type || undefined,
      floorSize: offer.interior ? {
        '@type': 'QuantitativeValue',
        value: Number(offer.interior),
        unitCode: 'MTK',
      } : undefined,
    },
    description,
  };
  if (offer.consult || offer.amount === null) return base;
  if (offer.from) {
    base.priceSpecification = {
      '@type': 'PriceSpecification',
      minPrice: offer.amount,
      priceCurrency: 'EUR',
      valueAddedTaxIncluded: false,
    };
    return base;
  }
  base.price = String(offer.amount);
  base.priceCurrency = 'EUR';
  base.valueAddedTaxIncluded = false;
  return base;
}

function withoutEmpty(value) {
  if (Array.isArray(value)) return value.map(withoutEmpty);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => entry !== undefined && entry !== null && entry !== '')
      .map(([key, entry]) => [key, withoutEmpty(entry)]),
  );
}

function joinedOffer(home) {
  if (!home.joined) return null;
  return {
    '@type': 'Offer',
    '@id': `${CANONICAL_ORIGIN}/#offer-miradores-unidos`,
    name: `${home.joined.typology} (5 hab.)`,
    url: `${CANONICAL_ORIGIN}/`,
    price: String(home.joined.amount),
    priceCurrency: 'EUR',
    valueAddedTaxIncluded: false,
    availability: 'https://schema.org/InStock',
    seller: { '@id': ORGANIZATION_ID },
    description: legalDescription(home, [home.joined.detail, home.joined.priceParagraph].filter(Boolean).join(' ')),
    itemOffered: {
      '@type': 'Accommodation',
      name: `${home.joined.typology} (5 hab.)`,
      numberOfRooms: 5,
      floorSize: home.joined.area ? {
        '@type': 'QuantitativeValue',
        value: home.joined.area,
        unitCode: 'MTK',
      } : undefined,
    },
  };
}

function buildHomeSchema(html) {
  const home = extractHome(html);
  const housing = home.offers.filter((offer) => offer.kind === 'vivienda');
  const offers = home.offers.map((offer, index) => withoutEmpty(offerForUnit(home, offer, index)));
  const joined = joinedOffer(home);
  if (joined) offers.push(withoutEmpty(joined));
  return withoutEmpty({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${CANONICAL_ORIGIN}/#webpage`,
        url: `${CANONICAL_ORIGIN}/`,
        name: home.title,
        description: home.description,
        inLanguage: home.lang || 'es',
        mainEntity: { '@id': RESIDENCE_ID },
      },
      {
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: 'Agudells Homes',
        url: `${CANONICAL_ORIGIN}/`,
        email: home.contact.email || undefined,
        telephone: home.contact.phoneHref ? home.contact.phoneHref.replace(/^tel:/, '') : undefined,
      },
      {
        '@type': ['Residence', 'ApartmentComplex'],
        '@id': RESIDENCE_ID,
        name: home.h1 || 'SantGenís3',
        url: `${CANONICAL_ORIGIN}/`,
        description: [home.description, home.legal].filter(Boolean).join(' '),
        address: {
          '@type': 'PostalAddress',
          streetAddress: home.addressLine,
          addressLocality: 'Barcelona',
          addressCountry: 'ES',
        },
        containedInPlace: {
          '@type': 'Place',
          name: "Sant Genís dels Agudells, Vall d'Hebron, Barcelona",
        },
        numberOfAccommodationUnits: housing.length,
        image: `${CANONICAL_ORIGIN}/img/render_cp6-8.jpg`,
        sponsor: { '@id': ORGANIZATION_ID },
        amenityFeature: home.features.map((feature) => ({
          '@type': 'LocationFeatureSpecification',
          name: feature.name,
          value: feature.value,
        })),
      },
      home.model ? {
        '@type': 'CreativeWork',
        '@id': `${CANONICAL_ORIGIN}/#maqueta`,
        name: 'Maqueta interactiva',
        url: home.model.href,
        description: home.model.note,
        about: { '@id': RESIDENCE_ID },
      } : null,
      ...offers,
    ].filter(Boolean),
  });
}

function buildTourSchema(html) {
  const tour = extractTour(html);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: tour.title,
    url: `${CANONICAL_ORIGIN}/tour`,
    inLanguage: tour.lang || 'es',
    description: tour.subtitle,
    about: {
      '@type': 'Accommodation',
      name: 'Los Miradores',
      description: tour.subtitle,
    },
  };
}

function serializeJsonLd(value) {
  return JSON.stringify(value, null, 2).replace(/</g, '\\u003c');
}

module.exports = {
  buildHomeSchema,
  buildTourSchema,
  serializeJsonLd,
};
