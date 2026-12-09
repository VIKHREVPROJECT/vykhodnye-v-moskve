import { readFile } from 'node:fs/promises'
import { buildPlan } from '../../src/features/plan/plan.js'

const places = JSON.parse(await readFile('data/places.json', 'utf8'))

function show(name, profile) {
  console.log(`\n=== ${name} ===`)
  const plan = buildPlan(profile, places)
  for (const slot of plan.slots) {
    console.log(
      `${slot.label} ${slot.startTime}–${slot.endTime}: ${slot.place.name} ` +
        `(${slot.place.category}, ${slot.price} ₽, дорога ${slot.etaFromPreviousMin} мин)` +
        (slot.notes.length > 0 ? ` [${slot.notes.join('; ')}]` : ''),
    )
  }
  console.log(`Итого: ${plan.totalPrice} ₽, в пути ~${plan.totalTravelMin} мин`)
  console.log(`Альтернативы: ${plan.alternatives.map((p) => p.name).join(', ')}`)
}

show('Василий (семья, дети 5 и 9)', {
  company: 'family',
  age: 35,
  kidsAges: [5, 9],
  start: { lat: 55.66, lon: 37.48 },
  maxTravelMin: 40,
  budget: 5000,
  startTime: '13:00',
  endTime: '21:00',
  interests: ['museum', 'park', 'active'],
  eveningWithKids: true,
  day: 5,
})

show('Пара (вдвоём, вечер без детей)', {
  company: 'couple',
  age: 28,
  start: { lat: 55.75, lon: 37.62 },
  maxTravelMin: 30,
  budget: 4000,
  startTime: '12:00',
  endTime: '22:00',
  interests: ['gallery', 'theatre', 'cinema'],
  eveningWithKids: false,
})

show('Одиночка (все интересы)', {
  company: 'solo',
  age: 24,
  start: { lat: 55.76, lon: 37.6 },
  maxTravelMin: 25,
  budget: 2000,
  startTime: '11:00',
  endTime: '19:00',
  interests: [],
  eveningWithKids: false,
})

// Проверки гипотез персонализации (09.12): транспорт, число мест, посещённые.
const base = {
  company: 'solo',
  age: 35,
  kidsAges: [],
  start: { lat: 55.7558, lon: 37.6173 },
  maxTravelMin: 40,
  budget: 5000,
  startTime: '10:00',
  endTime: '21:00',
  interests: ['museum', 'park', 'active'],
  eveningWithKids: false,
  day: 5,
}

let failures = 0
function check(label, condition) {
  console.log(`${condition ? '✓' : '✗'} ${label}`)
  if (!condition) failures += 1
}

const two = buildPlan({ ...base, placesCount: 2, transport: 'public' }, places)
const three = buildPlan({ ...base, placesCount: 3, transport: 'public' }, places)
const four = buildPlan({ ...base, placesCount: 4, transport: 'public' }, places)
check('2 места → 2 слота', two.slots.length === 2)
check('3 места → 3 слота', three.slots.length === 3)
check('4 места → 4 слота', four.slots.length === 4)

const publicPlan = buildPlan({ ...base, placesCount: 3, transport: 'public' }, places)
const carPlan = buildPlan({ ...base, placesCount: 3, transport: 'car' }, places)
check('личный транспорт быстрее общественного', carPlan.totalTravelMin <= publicPlan.totalTravelMin)

const variant0 = buildPlan({ ...base, placesCount: 3, variant: 0 }, places)
const variant1 = buildPlan({ ...base, placesCount: 3, variant: 1 }, places)
check(
  'вариант 1 — другие места',
  variant0.slots.map((slot) => slot.place.id).join() !==
    variant1.slots.map((slot) => slot.place.id).join(),
)

const visitedId = publicPlan.slots[0]?.place.id
const afterVisit = buildPlan({ ...base, placesCount: 3, visited: [visitedId] }, places)
check('посещённое место исключено из плана', !afterVisit.slots.some((slot) => slot.place.id === visitedId))

if (failures > 0) process.exitCode = 1
