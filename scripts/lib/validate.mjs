const REQUIRED = [
  'id',
  'category',
  'name',
  'address',
  'lat',
  'lon',
  'photo',
  'description',
  'price',
  'durationMin',
  'minAge',
  'kidsFriendly',
  'indoor',
  'website',
  'source',
  'estimatedFields',
]

const CATEGORIES = ['museum', 'gallery', 'theatre', 'cinema', 'park', 'active']

export function validatePlace(place) {
  const errors = []

  for (const field of REQUIRED) {
    const value = place[field]
    if (value === undefined || value === null || value === '') {
      errors.push(`не заполнено поле «${field}»`)
    }
  }

  if (place.category && !CATEGORIES.includes(place.category)) {
    errors.push('неизвестная категория')
  }
  if (typeof place.lat !== 'number' || place.lat < 55.1 || place.lat > 56.1) {
    errors.push('lat вне Москвы')
  }
  if (typeof place.lon !== 'number' || place.lon < 36.8 || place.lon > 38.0) {
    errors.push('lon вне Москвы')
  }
  if (typeof place.price !== 'number' || place.price < 0) {
    errors.push('неверная цена')
  }
  if (!Number.isInteger(place.durationMin) || place.durationMin < 1) {
    errors.push('неверная длительность')
  }
  if (![0, 6, 12, 18].includes(place.minAge)) {
    errors.push('неверный minAge')
  }
  if (typeof place.kidsFriendly !== 'boolean') {
    errors.push('неверный kidsFriendly')
  }
  if (typeof place.indoor !== 'boolean') {
    errors.push('неверный indoor')
  }
  if (!Array.isArray(place.estimatedFields)) {
    errors.push('неверный estimatedFields')
  }

  return errors
}
