// Движок подбора плана дня: профиль → маршрут по местам.
// Чистая логика без сети и UI. Правила — docs/questionnaire-logic.md.

const SPEED_KMH = 20
const TRAVEL_BUFFER_MIN = 5
// Коэффициент времени в пути: общественный транспорт — база, личный — быстрее.
const TRANSPORT_FACTOR = { public: 1, car: 0.8 }
const PERIOD_LABEL = { morning: 'Утро', day: 'День', evening: 'Вечер' }
const DAY_KEYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

// Подпись слота по фактическому времени начала (а не по номеру слота)
function labelForStart(startMinutes) {
  const hour = Math.floor(startMinutes / 60)
  if (hour < 12) return 'Утро'
  if (hour < 17) return 'День'
  return 'Вечер'
}

export function haversineKm(a, b) {
  const r = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLon = ((b.lon - a.lon) * Math.PI) / 180
  const lat1 = (a.lat * Math.PI) / 180
  const lat2 = (b.lat * Math.PI) / 180
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(h))
}

export function estimateEtaMin(a, b, transport = 'public') {
  const factor = TRANSPORT_FACTOR[transport] ?? 1
  const base = (haversineKm(a, b) / SPEED_KMH) * 60 + TRAVEL_BUFFER_MIN
  return Math.max(3, Math.round(base * factor))
}

export function parseTime(text) {
  const [h, m] = String(text).split(':').map(Number)
  return h * 60 + (m || 0)
}

export function formatTime(minutes) {
  const h = Math.floor(minutes / 60) % 24
  const m = Math.round(minutes % 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function parseDays(text) {
  const days = []
  for (const rawChunk of text.split(',')) {
    const chunk = rawChunk.trim()
    const range = chunk.match(
      /^(Пн|Вт|Ср|Чт|Пт|Сб|Вс)\s*[-–]\s*(Пн|Вт|Ср|Чт|Пт|Сб|Вс)$/,
    )
    if (range) {
      const from = DAY_KEYS.indexOf(range[1])
      const to = DAY_KEYS.indexOf(range[2])
      for (let i = 0; i < 7; i += 1) {
        const day = (from + i) % 7
        days.push(day)
        if (day === to) break
      }
    } else {
      const index = DAY_KEYS.indexOf(chunk)
      if (index !== -1) days.push(index)
    }
  }
  return [...new Set(days)]
}

export function parseOpeningHours(raw) {
  if (!raw) return null
  const result = {}
  const fullDay = { start: 0, end: 24 * 60 }

  for (const part of raw.split(';')) {
    const text = part.trim()

    // «Пн-Вс круглосуточно», «24/7», «круглосуточно» — открыто всегда.
    const always = text.match(/^(.*?)(?:круглосуточно|24\/7)$/i)
    if (always && !/\d{1,2}:\d{2}/.test(always[1])) {
      const days = parseDays(always[1])
      for (const day of days.length > 0 ? days : [0, 1, 2, 3, 4, 5, 6]) {
        if (!result[day]) result[day] = []
        result[day].push(fullDay)
      }
      continue
    }

    // «Пн-Вс закрыто», «Пн закрыто» — закрытые дни; план их не выбирает.
    const closed = text.match(/^(.*?)(?:закрыто|выходной|нерабочий день)$/i)
    if (closed && !/\d{1,2}:\d{2}/.test(closed[1])) {
      const days = parseDays(closed[1])
      for (const day of days.length > 0 ? days : [0, 1, 2, 3, 4, 5, 6]) {
        if (!result[day]) result[day] = []
      }
      continue
    }

    const match = text.match(
      /^([^0-9]+)\s*(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})$/,
    )
    if (!match) continue
    const start = parseTime(match[2])
    const end = parseTime(match[3])
    for (const day of parseDays(match[1])) {
      if (!result[day]) result[day] = []
      result[day].push({ start, end })
    }
  }
  return Object.keys(result).length > 0 ? result : null
}

function isOpenRange(hours, day, startMin, endMin) {
  if (!hours) return null
  const intervals = hours[day]
  if (!intervals) return false
  return intervals.some(
    (interval) => startMin >= interval.start && endMin <= interval.end,
  )
}

function scorePlace(place, ctx) {
  const interestMatch =
    ctx.interests.length === 0 || ctx.interests.includes(place.category) ? 1 : 0

  const ageOk = place.minAge <= ctx.ageLimit
  const ageScore = ageOk ? 1 : 0.3

  const proximity = Math.max(
    0,
    Math.min(1, 1 - ctx.eta / Math.max(ctx.maxTravelMin, 1)),
  )

  const budgetScore = Math.max(
    0,
    Math.min(1, 1 - place.price / Math.max(ctx.priceLeft, 1)),
  )

  const diversity =
    ctx.previousCategory && ctx.previousCategory === place.category ? 0.4 : 1

  let periodBonus = 0
  if (ctx.period === 'morning') {
    if (['park', 'museum', 'gallery', 'active'].includes(place.category)) {
      periodBonus = 0.12
    }
    if (['cinema', 'theatre'].includes(place.category)) {
      periodBonus = -0.3
    }
  } else if (ctx.period === 'day') {
    if (['museum', 'gallery', 'park', 'active'].includes(place.category)) {
      periodBonus = 0.1
    }
    if (['cinema', 'theatre'].includes(place.category)) {
      periodBonus = -0.12
    }
  } else if (ctx.period === 'evening') {
    const preferred = ctx.eveningWithKids
      ? ['park', 'active', 'theatre', 'museum']
      : ['theatre', 'cinema', 'active', 'gallery']
    if (preferred.includes(place.category)) periodBonus = 0.15
  }

  const familyBonus = ctx.isFamily && place.kidsFriendly ? 0.1 : 0

  // Повтор категории в рамках одного плана — сильный штраф (разнообразие)
  const repeatPenalty =
    ctx.usedCategories && ctx.usedCategories.includes(place.category) ? -0.4 : 0

  return (
    0.35 * interestMatch +
    0.25 * ageScore +
    0.2 * proximity +
    0.15 * budgetScore +
    0.05 * diversity +
    periodBonus +
    familyBonus +
    repeatPenalty
  )
}

export function buildPlan(profile, places) {
  const startMin = parseTime(profile.startTime)
  const endMin = parseTime(profile.endTime)
  const totalMin = Math.max(endMin - startMin, 180)
  const slotCount = Math.min(4, Math.max(2, Number(profile.placesCount) || 3))
  const slotLen = Math.floor(totalMin / slotCount)
  const transport = profile.transport === 'car' ? 'car' : 'public'
  const visited = new Set(profile.visited ?? [])
  const nowMs = Date.now()
  const eventActive = (place) => {
    if (place.eventEnd && Date.parse(place.eventEnd) < nowMs) return false
    if (place.eventStart && Date.parse(place.eventStart) > nowMs) return false
    return true
  }
  // Вариант плана: 0 — лучший, 1–4 — следующие по скору. «Обновить маршруты»
  // увеличивает variant и автоматически показывает другие места.
  const variant = Math.max(0, Number(profile.variant) || 0)

  const interests = profile.interests ?? []
  const kidsAges = profile.kidsAges ?? []
  const minKidAge = kidsAges.length > 0 ? Math.min(...kidsAges) : null
  const ageLimit =
    profile.company === 'family' && minKidAge !== null ? minKidAge : profile.age
  const day = profile.day ?? 5

  const periods = Array.from({ length: slotCount }, (_, i) => ({
    key: i === 0 ? 'morning' : i === slotCount - 1 ? 'evening' : 'day',
    start: startMin + i * slotLen,
    end: i === slotCount - 1 ? endMin : startMin + (i + 1) * slotLen,
  }))

  const slots = []
  const chosen = new Set()
  const usedCategories = []
  let budgetLeft = profile.budget
  let currentTime = startMin
  let previousPoint = profile.start

  for (let i = 0; i < periods.length; i += 1) {
    const period = periods[i]
    const slotMinutes = Math.max(period.end - period.start, 30)

    const candidates = places
      .filter((place) => !chosen.has(place.id))
      .filter((place) => !visited.has(place.id))
      .filter(eventActive)
      .filter(
        (place) => interests.length === 0 || interests.includes(place.category),
      )
      .filter((place) => (place.price ?? 0) <= budgetLeft)
      .map((place) => {
        const eta = estimateEtaMin(previousPoint, place, transport)
        const estStart = Math.max(period.start, currentTime + eta)
        const estEnd = estStart + (place.durationMin ?? 60)
        const hours = parseOpeningHours(place.openingHours)
        const open = isOpenRange(hours, day, estStart, estEnd)
        const feasible =
          eta + (place.durationMin ?? 60) <= slotMinutes && open !== false

        const score = scorePlace(place, {
          interests,
          ageLimit,
          isFamily: profile.company === 'family',
          eta,
          maxTravelMin: profile.maxTravelMin,
          priceLeft: budgetLeft,
          previousCategory: slots[i - 1]?.place.category ?? null,
          usedCategories: [...usedCategories],
          eveningWithKids: profile.eveningWithKids,
          period: period.key,
        })

        return { place, eta, feasible, score, open }
      })
      .sort((a, b) => b.score - a.score)

    const feasible = candidates.filter((c) => c.feasible)
    const pool = feasible.length > 0 ? feasible : candidates
    const top = pool.slice(0, Math.min(5, pool.length))
    const best = top[variant % Math.max(top.length, 1)]
    if (!best) continue

    const place = best.place
    const startAt = Math.max(period.start, currentTime + best.eta)
    const endAt = startAt + (place.durationMin ?? 60)

    const notes = []
    if (place.minAge > ageLimit) notes.push(`Рекомендовано ${place.minAge}+`)
    if (best.open === null) notes.push('Часы уточните')

    const reasons = []
    if (interests.includes(place.category)) reasons.push('в ваших интересах')
    if (profile.company === 'family' && place.kidsFriendly) reasons.push('подходит с детьми')
    if (best.eta <= profile.maxTravelMin) reasons.push('недалеко от старта')
    if (place.price === 0) reasons.push('бесплатно')
    else if ((place.price ?? 0) <= budgetLeft) reasons.push('вписывается в бюджет')
    if (reasons.length === 0) reasons.push('хорошо вписывается в маршрут')

    slots.push({
      period: period.key,
      label: labelForStart(startAt),
      place,
      startTime: formatTime(startAt),
      endTime: formatTime(endAt),
      etaFromPreviousMin: best.eta,
      price: place.price ?? 0,
      notes,
      reasons,
      alternatives: candidates
        .filter((candidate) => candidate.place.id !== place.id)
        .slice(0, 5)
        .map((candidate) => candidate.place),
    })

    chosen.add(place.id)
    usedCategories.push(place.category)
    budgetLeft -= place.price ?? 0
    currentTime = endAt
    previousPoint = place
  }

  const alternatives = places
    .filter((place) => !chosen.has(place.id))
    .filter((place) => !visited.has(place.id))
    .filter(eventActive)
    .filter(
      (place) => interests.length === 0 || !interests.includes(place.category),
    )
    .map((place) => ({ place, eta: estimateEtaMin(profile.start, place, transport) }))
    .sort((a, b) => a.eta - b.eta)
    .slice(0, 6)
    .map((item) => item.place)

  return {
    slots,
    totalPrice: slots.reduce((sum, slot) => sum + slot.price, 0),
    totalTravelMin: slots.reduce((sum, slot) => sum + slot.etaFromPreviousMin, 0),
    alternatives,
  }
}
