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
