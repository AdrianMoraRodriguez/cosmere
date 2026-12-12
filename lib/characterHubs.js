// Character hub pages: instead of rendering content directly, show sub-page cards.
// To add a new character, copy any entry below and update the slug + stories array.
const SUBPAGES_TEMPLATE = [
  {
    key: 'Diario',
    label: 'Diario',
    icon: '📖',
    description: 'Entradas del diario de campaña',
    contentSource: 'parent',
  },
  {
    key: 'Short Stories',
    label: 'Short Stories',
    icon: '✨',
    description: 'Historias cortas y relatos',
    contentSource: 'stories',
    stories: [],
  },
  {
    key: 'About',
    label: 'About',
    icon: '👤',
    description: 'Opiniones y perspectivas del personaje',
    contentSource: 'placeholder',
  },
];

// Hubs por campaña: la clave es el id de la campaña y, dentro, el slug.
const CHARACTER_HUBS_BY_CAMPAIGN = {
 archivo: {
  'Caminapiedras/Party Principal/Yara Elorin': {
    subpages: [
      SUBPAGES_TEMPLATE[0],
      {
        ...SUBPAGES_TEMPLATE[1],
        stories: [
          { key: '1', label: 'Historia 1' },
          { key: '2', label: 'Historia 2' },
          { key: '3', label: 'Historia 3' },
          { key: '4', label: 'Historia 4' },
          { key: '5', label: 'Historia 5' },
          { key: '6', label: 'Historia 6' },
        ],
      },
      SUBPAGES_TEMPLATE[2],
    ],
  },
  'Caminapiedras/Party Principal/Bokao Nel': {
    subpages: SUBPAGES_TEMPLATE,
  },
  'Caminapiedras/Party Principal/Neshor': {
    subpages: SUBPAGES_TEMPLATE,
  },
  'Caminapiedras/Party Principal/Nathur': {
    subpages: SUBPAGES_TEMPLATE,
  },
  'Caminapiedras/Party Principal/Nor Damoi': {
    subpages: SUBPAGES_TEMPLATE,
  },
  "Caminapiedras/Party Principal/Arluno'ratha'tu": {
    subpages: SUBPAGES_TEMPLATE,
  },
  'Caminapiedras/Party Principal/Calki': {
    subpages: SUBPAGES_TEMPLATE,
  },
  'Caminapiedras/Party Principal/Sidoa Damoi': {
    subpages: SUBPAGES_TEMPLATE,
  },
  'Caminapiedras/Party Principal/Niffty': {
    subpages: SUBPAGES_TEMPLATE,
  },
  'Caminapiedras/Party Principal/Valisha': {
    subpages: SUBPAGES_TEMPLATE,
  },
  'Caminapiedras/Party Principal/Dyr Dyu': {
    subpages: SUBPAGES_TEMPLATE,
  },
 },
};

/** Devuelve la configuración del hub de un slug en una campaña, o null. */
export function getHubConfig(campaignId, slug) {
  return CHARACTER_HUBS_BY_CAMPAIGN[campaignId]?.[slug] ?? null;
}

/**
 * Si `slug` es una subpágina virtual (p. ej. "…/Yara Elorin/Diario"),
 * devuelve { hubSlug, hub, subpage }. Si no, null.
 */
export function getVirtualSubpage(campaignId, slug) {
  const hubs = CHARACTER_HUBS_BY_CAMPAIGN[campaignId] || {};
  for (const [hubSlug, hub] of Object.entries(hubs)) {
    for (const sub of hub.subpages) {
      if (slug === `${hubSlug}/${sub.key}`) {
        return { hubSlug, hub, subpage: sub };
      }
    }
  }
  return null;
}
