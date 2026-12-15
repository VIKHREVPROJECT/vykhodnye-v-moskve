const um = 'https://um.mos.ru'
const kuda = 'https://kudamoscow.ru'
const museum = {
  entityCode: 'museum', name: 'Тестовый музей часов', address: 'Улица Примерная, 18',
  coordinates: [55.78, 37.61], workingHours: '<p>Вт–Вс 10:00–18:00</p>', price: 'Билет 500 ₽',
  mediaFiles: { images: [{ file: '/media/test.jpg', authorName: 'Автор фикстуры' }] },
}
const event = {
  '@type': 'Event', name: 'Тестовое зимнее событие', startDate: '2099-12-20', endDate: '2099-12-27',
  location: { name: 'Тестовый павильон', address: { streetAddress: 'Проезд Примерный, 8' },
    geo: { latitude: 55.8, longitude: 37.62 } },
  offers: { price: 500 }, description: 'Текст фикстуры, запрещённый к копированию', image: 'https://example.test/no.jpg',
}
const eventCard = (data) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`
const urls = new Map([
  [`${um}/robots.txt`, 'User-agent: *\nDisallow: /virtual-tours/\n'],
  [`${um}/api/v2/museums?page=1`, { result: [{ slug: 'fixture_museum' }, { slug: 'fixture_building' }, { slug: 'fixture_short' }] }],
  [`${um}/api/v2/museums/fixture_museum`, museum],
  [`${um}/api/v2/museums/fixture_building`, { ...museum, entityCode: 'building' }],
  [`${um}/api/v2/museums/fixture_short`, { ...museum, publishAt: '2099-12-20', unpublishAt: '2099-12-26' }],
  [`${kuda}/robots.txt`, 'User-agent: *\nDisallow: /api\n'],
  [`${kuda}/event/fun/`, '<a href="/event/fixture-seven/">Семь</a><a href="/event/fixture-six/">Шесть</a><a href="/event/fixture-undated/">Без даты</a>'],
  [`${kuda}/event/fixture-seven/`, eventCard(event)],
  [`${kuda}/event/fixture-six/`, eventCard({ ...event, endDate: '2099-12-26' })],
  [`${kuda}/event/fixture-undated/`, eventCard({ ...event, endDate: undefined })],
])
globalThis.fetch = async (value) => {
  const url = String(value)
  if (url.startsWith(`${um}/img/unsafe/`)) {
    return new Response(new Uint8Array(Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64')))
  }
  if (!urls.has(url)) throw new Error(`Незапланированный запрос фикстуры: ${url}`)
  const body = urls.get(url)
  return typeof body === 'string' ? new Response(body) : Response.json(body)
}
