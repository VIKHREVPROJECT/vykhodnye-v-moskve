const um = 'https://um.mos.ru'
const kuda = 'https://kudamoscow.ru'
const museum = {
  entityCode: 'museum', name: 'Тестовый музей часов', address: 'Улица Примерная, 18',
  coordinates: [55.78, 37.61], workingHours: '<p>Вт–Вс 10:00–18:00</p>', price: 'Билет 500 ₽',
  mediaFiles: { images: [{ file: '/media/test.jpg', authorName: 'Автор фикстуры' }] },
}
const event = {
  '@type': 'Event', name: 'Тестовое зимнее событие', startDate: '2099-12-20', endDate: '2099-12-27',
  location: { name: 'Галерея «Графика»', address: { streetAddress: 'г. Москва, ул. ул. Примерная, д. 5564, кв. 50' } },
  offers: { price: 500 }, description: 'Текст фикстуры, запрещённый к копированию', image: 'https://example.test/no.jpg',
}
const eventCard = (data) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`
const kudaPlaces = [
  ['/place/fixture-museum/', 'Музей геологии', 'Museum', 55.58],
  ['/place/fixture-theatre/', 'Театр «Малый зал»', 'PerformingArtsTheater', 55.60],
  ['/place/fixture-park/', 'Парк «Липы»', 'Park', 55.62],
  ['/place/fixture-gallery/', 'Галерея «Графика»', 'ArtGallery', 55.64],
  ['/cinema/fixture-cinema/', 'Кинотеатр «Радуга»', 'MovieTheater', 55.66],
  ['/place/fixture-sport/', 'Скалодром «Вершина»', 'SportsActivityLocation', 55.68],
]
const placeLink = ([path, name]) => `<a href="${path}">${name}</a>`
const urls = new Map([
  [`${um}/robots.txt`, 'User-agent: *\nDisallow: /virtual-tours/\n'],
  [`${um}/api/v2/museums?page=1`, { result: [{ slug: 'fixture_museum' }, { slug: 'fixture_building' }, { slug: 'fixture_short' }] }],
  [`${um}/api/v2/museums/fixture_museum`, museum],
  [`${um}/api/v2/museums/fixture_building`, { ...museum, entityCode: 'building' }],
  [`${um}/api/v2/museums/fixture_short`, { ...museum, publishAt: '2099-12-20', unpublishAt: '2099-12-26' }],
  [`${kuda}/robots.txt`, 'User-agent: *\nDisallow: /api\n'],
  [`${kuda}/place/museum/`, placeLink(kudaPlaces[0])],
  [`${kuda}/place/theatre/`, placeLink(kudaPlaces[1])],
  [`${kuda}/place/park/`, placeLink(kudaPlaces[2])],
  [`${kuda}/place/`, kudaPlaces.map(placeLink).join('')],
  [`${kuda}/event/fun/`, '<a href="/event/fixture-seven/">Семь</a><a href="/event/fixture-six/">Шесть</a><a href="/event/fixture-undated/">Без даты</a>'],
  [`${kuda}/event/fixture-seven/`, eventCard(event)],
  [`${kuda}/event/fixture-six/`, eventCard({ ...event, endDate: '2099-12-26' })],
  [`${kuda}/event/fixture-undated/`, eventCard({ ...event, endDate: undefined })],
])
for (const [path, name, type, lat] of kudaPlaces) {
  urls.set(kuda + path, `<h1>${name}</h1>` + eventCard({
    '@type': type, name, address: { streetAddress: `Улица Примерная, ${Math.round(lat * 100)}` },
    geo: { latitude: lat, longitude: 37.61 }, description: 'Исходный текст площадки',
  }))
}
globalThis.fetch = async (value) => {
  const url = String(value)
  if (url.startsWith(`${um}/img/unsafe/`)) {
    return new Response(new Uint8Array(Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64')))
  }
  if (!urls.has(url)) throw new Error(`Незапланированный запрос фикстуры: ${url}`)
  const body = urls.get(url)
  return typeof body === 'string' ? new Response(body) : Response.json(body)
}
