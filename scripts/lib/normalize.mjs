const ESTIMATES = {
  museum: { price: 500, durationMin: 120, minAge: 0, kidsFriendly: true, indoor: true },
  gallery: { price: 400, durationMin: 60, minAge: 0, kidsFriendly: true, indoor: true },
  theatre: { price: 1000, durationMin: 150, minAge: 6, kidsFriendly: false, indoor: true },
  cinema: { price: 400, durationMin: 120, minAge: 6, kidsFriendly: true, indoor: true },
  park: { price: 0, durationMin: 60, minAge: 0, kidsFriendly: true, indoor: false },
  active: { price: 1500, durationMin: 90, minAge: 6, kidsFriendly: false, indoor: false },
}

const fallbackDescription = (name) =>
  `${name} — место из курируемой базы «Выходные в Москве».`

const DAY_NAMES = {
  Mo: 'Пн',
  Tu: 'Вт',
  We: 'Ср',
  Th: 'Чт',
  Fr: 'Пт',
  Sa: 'Сб',
  Su: 'Вс',
}

export function formatOpeningHours(raw) {
  if (!raw) return ''
  let text = raw
  for (const [en, ru] of Object.entries(DAY_NAMES)) {
    text = text.replace(new RegExp(`\\b${en}\\b`, 'g'), ru)
  }
  text = text.replace(/(\d{1,2}:\d{2})-(\d{1,2}:\d{2})/g, '$1–$2')
  return text
}

function cleanText(text) {
  return text
    .replace(/\u0301/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function trimDescription(extract, name) {
  if (!extract || !extract.trim()) return fallbackDescription(name)
  const text = cleanText(extract)
  const sentences = text.split(/(?<=[.!?])\s+/)
  let result = ''
  for (const sentence of sentences) {
    const candidate = result ? `${result} ${sentence}` : sentence
    if (candidate.length > 300) {
      if (!result) {
        result = `${sentence.slice(0, 280).replace(/\s+\S*$/, '')}…`
      }
      break
    }
    result = candidate
  }
  return result || fallbackDescription(name)
}

export function normalizePlace({ seed, coords, wiki, category, osm }) {
  const estimates = ESTIMATES[category] ?? {}
  const estimatedFields = ['price', 'durationMin', 'minAge', 'kidsFriendly', 'indoor']

  let price = estimates.price ?? 0
  if (osm?.tags?.fee === 'no') {
    price = 0
    const index = estimatedFields.indexOf('price')
    if (index !== -1) estimatedFields.splice(index, 1)
  }

  return {
    id: seed.id,
    category,
    name: seed.name,
    address: seed.address,
    lat: Number(coords.lat),
    lon: Number(coords.lon),
    photo: wiki?.thumbnail ?? null,
    description: trimDescription(wiki?.extract, seed.name),
    price,
    durationMin: estimates.durationMin ?? 60,
    minAge: estimates.minAge ?? 0,
    kidsFriendly: estimates.kidsFriendly ?? true,
    indoor: estimates.indoor ?? true,
    openingHours: formatOpeningHours(osm?.tags?.opening_hours),
    website: seed.website ?? '',
    source: 'curated',
    estimatedFields,
  }
}
