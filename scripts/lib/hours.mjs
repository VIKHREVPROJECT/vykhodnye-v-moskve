// Формат часов работы из выгрузок data.mos.ru.
// В разных датасетах разные имена полей: DayOfWeek/Hours и DayWeek/WorkHours.

export const DAYS = {
  понедельник: 'Пн',
  вторник: 'Вт',
  среда: 'Ср',
  четверг: 'Чт',
  пятница: 'Пт',
  суббота: 'Сб',
  воскресенье: 'Вс',
}

export const ORDER = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function normalizeValue(value) {
  const text = String(value).replace(/\s+/g, ' ').trim()
  // «выходной», «закрыто», «нерабочий день» — день не работает.
  if (/^(выходн|закрыт|нерабоч)/i.test(text)) return 'выходной'
  if (/круглосуточн/i.test(text) || /^00:00\s*-\s*23:59$/.test(text)) return '00:00-23:59'
  return text.replace(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/g, '$1–$2')
}

// Приводит массив WorkingHours к строке «Пн-Пт 10:00–20:00; Сб-Вс 11:00–18:00».
// Дни без записи считаются выходными. Если открытых дней нет — null.
export function formatMosHours(hours) {
  if (!Array.isArray(hours) || hours.length === 0) return null

  const byDay = {}
  for (const item of hours) {
    if (!item || typeof item !== 'object') continue
    const rawDay = String(item.DayWeek ?? item.DayOfWeek ?? '')
      .toLowerCase()
      .trim()
    const day = DAYS[rawDay]
    const value = item.WorkHours ?? item.Hours
    if (!day || value == null || value === '') continue
    byDay[day] = normalizeValue(value)
  }
  if (Object.keys(byDay).length === 0) return null

  const parts = []
  let index = 0
  while (index < ORDER.length) {
    const value = byDay[ORDER[index]] ?? 'выходной'
    let end = index
    while (end + 1 < ORDER.length && (byDay[ORDER[end + 1]] ?? 'выходной') === value) {
      end += 1
    }
    if (value !== 'выходной') {
      const range = index === end ? ORDER[index] : `${ORDER[index]}-${ORDER[end]}`
      parts.push(`${range} ${value}`)
    }
    index = end + 1
  }

  return parts.length > 0 ? parts.join('; ') : null
}

// Годится ли строка как адрес сайта (для дозаполнения поля website).
export function cleanMosWebsite(value) {
  const raw = Array.isArray(value)
    ? (value[0]?.WebSite ?? value[0]?.Website ?? '')
    : value
  let site = String(raw ?? '').split(',')[0].trim()
  if (!site || !/\./.test(site)) return null
  site = site.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
  if (/^(www\.)?mos\.ru$/i.test(site)) return null
  return `https://${site}`
}
