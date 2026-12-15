import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { planMerge } from '../lib/catalog-merge.mjs'
import { eventDates, findMuseum, museumDateReason, robotsAllows } from '../lib/catalog-parser.mjs'
import { eventFacts, listingCards, listingLinks, parseEvent, placeFacts } from '../lib/kudamoscow-event.mjs'

const today = '2026-12-15'

test('события: шесть дней, ровно семь, истечение, пропущенная и несуществующая даты', () => {
  assert.equal(eventDates('2026-12-20', '2026-12-26', today).reason, 'short')
  assert.deepEqual(eventDates('2026-12-20', '2026-12-27', today), {
    eventStart: '2026-12-20', eventEnd: '2026-12-27',
  })
  assert.equal(eventDates('2026-12-01', '2026-12-14', today).reason, 'expired')
  assert.equal(eventDates('2026-12-20', null, today).reason, 'missing-or-invalid-dates')
  assert.equal(eventDates('2026-11-31', '2026-12-20', today).reason, 'missing-or-invalid-dates')
  assert.equal(eventDates('2026-12-08', '2026-12-15', today).eventEnd, today)
  assert.equal(eventDates('2026-12-20T23:30:00Z', '2026-12-27T23:30:00Z', today).eventStart, '2026-12-21')
})

test('музеи: истечение, короткая публикация, временный проект и постоянный музей', () => {
  assert.equal(museumDateReason({ unpublishAt: '2026-12-14' }, today), 'expired')
  assert.equal(museumDateReason({ publishAt: '2026-12-20', unpublishAt: '2026-12-26' }, today), 'short')
  assert.equal(museumDateReason({ name: '«Выставка часов»' }, today), 'temporary-without-end')
  assert.equal(museumDateReason({ name: 'Музей часов' }, today), null)
})

test('дедуп музеев: нормализация, расстояние, токены и разные категории', () => {
  const name = '«Музей Ёлки»'
  const candidate = { category: 'museum', name, lat: 55.75, lon: 37.6 }
  const exact = { ...candidate, name: 'музей елки', lat: 55.78 }
  const far = { ...exact, lat: 55.85 }
  const gallery = { ...exact, name, category: 'gallery', lat: 55.75 }
  const sameBuilding = { ...candidate, name: 'Старый музей', lat: 55.7502 }
  const tokens = { ...candidate, name: 'Городской музей ёлки', lat: 55.76 }
  assert.equal(findMuseum([far, gallery], candidate), undefined)
  assert.equal(findMuseum([sameBuilding, exact], candidate), exact)
  assert.equal(findMuseum([sameBuilding, tokens], candidate), tokens)
  assert.equal(findMuseum([sameBuilding], candidate), sameBuilding)
})

test('KudaMoscow: ссылки, JSON-LD, цена, отсев редакционных статей', () => {
  const links = listingLinks(`<a href="/event/fun/">Праздники</a>
    <a href='/event/zimnij-den/?ref=listing'>День</a><a href="/event/zimnij-den/">День</a>
    <a href="https://elsewhere.test/event/other/">Другое</a><a href="/event/fun/all/2/">Далее</a>`)
  assert.deepEqual([...links], ['https://kudamoscow.ru/event/zimnij-den/'])
  const event = {
    '@type': ['Thing', 'Event'], name: 'Зимний день', startDate: '2026-12-20', endDate: '2026-12-27',
    location: { name: 'Тестовый зал', address: { streetAddress: 'Лесная, д. 5' } },
    offers: [{ price: '1 200' }, { price: 500 }],
  }
  const html = `<script type="application/ld+json">broken</script>
    <SCRIPT TYPE='application/ld+json'>${JSON.stringify({ '@graph': [event] })}</SCRIPT>`
  assert.equal(eventFacts(parseEvent(html), today).price, 500)
  assert.equal(eventFacts(parseEvent(html), today).category, 'offer')
  assert.equal(eventFacts({ ...event, name: 'Топ‑10 выставок' }, today).reason, 'editorial')
  assert.equal(eventFacts({ ...event, endDate: undefined }, today).reason, 'missing-or-invalid-dates')
  assert.equal(eventFacts({ ...event, location: { name: 'Тестовый зал' } }, today).reason, 'missing-name-or-address')
})

test('robots: конкретная группа, подстановки и приоритет Allow', () => {
  const rules = 'User-agent: *\nDisallow: /\nUser-agent: VykhodnyeVMoskve\nDisallow: /event/*/all/\n'
    + 'Allow: /event/fun/all/2/$\nDisallow: /api\n'
  assert.equal(robotsAllows(rules, 'https://kudamoscow.ru/event/fun/'), true)
  assert.equal(robotsAllows(rules, 'https://kudamoscow.ru/event/fun/all/2/'), true)
  assert.equal(robotsAllows(rules, 'https://kudamoscow.ru/event/fun/all/3/'), false)
  assert.equal(robotsAllows(rules, 'https://kudamoscow.ru/api/test'), false)
})

const base = {
  lat: 55.75, lon: 37.6, address: 'Лесная, д. 5', price: 1300,
  minAge: 0, durationMin: 90, kidsFriendly: true, indoor: true, estimatedFields: [],
}
const event = {
  ...base, id: 'kuda-zimnij-den', name: 'Зимний день', source: 'kudamoscow.ru', category: 'active',
  eventStart: '2026-12-20', eventEnd: '2026-12-27', venueName: 'Тестовый зал',
  sourceUrl: 'https://kudamoscow.ru/event/zimnij-den/?ref=x', photo: 'https://kudamoscow.ru/logo.png',
}
const museum = {
  ...base, id: 'um-new-museum', name: 'Музей часов', source: 'um.mos.ru', category: 'museum',
  sourceUrl: 'https://um.mos.ru/museums/new_museum/', photo: '/cat-museum.jpg', openingHours: 'Вт–Вс 10:00–18:00',
}

test('слияние: событие на известной площадке, коллизии id и идемпотентность', () => {
  const venue = { ...base, category: 'active', name: 'Другой зал', address: 'Москва, ул. Лесная, 5' }
  assert.equal(planMerge([venue], [event], 'kuda', today).report[0].reason, 'added')
  const existing = { ...venue, id: event.id, address: 'Тверская, 1' }
  const first = planMerge([existing], [event, event], 'kuda', today)
  assert.deepEqual(first.report.map(({ reason }) => reason), ['added', 'duplicate'])
  assert.equal(first.places[1].id, 'kuda-zimnij-den-2')
  assert.equal(first.places[1].photo, '/cat-active.jpg')
  assert.equal(first.places[1].venueName, undefined)
  assert.deepEqual(planMerge(first.places, [event], 'kuda', today).places, first.places)
})

test('места и специализированные события сохраняют категории', () => {
  const cards = listingCards(`<a href="/place/example/">Галерея «Пример»</a>
    <a href="/place/park/">Парки</a><a href="/cinema/example/">Москино</a>`, 'place')
  assert.deepEqual([...cards.values()], ['gallery', 'cinema'])
  const fromHtml = placeFacts('<h2>Информация</h2><h3><span>Адрес</span></h3><p>Москва, Лесная, 5</p><h1>Галерея «Пример»</h1>', null)
  assert.equal(fromHtml.address, 'Москва, Лесная, 5')
  assert.equal(fromHtml.category, 'gallery')
  const existing = { ...museum, name: 'Галерея «Пример»', category: 'gallery' }
  const facts = eventFacts({
    '@type': 'ExhibitionEvent', name: 'Особая программа',
    startDate: '2026-12-20', endDate: '2026-12-27',
    location: { name: fromHtml.name, address: fromHtml.address },
  }, today)
  assert.equal(facts.category, 'gallery')
  assert.equal(eventFacts({
    name: 'Кинопоказ «Пример»', startDate: '2026-12-20', endDate: '2026-12-27', location: { address: 'Лесная, 5' },
  }, today).category, 'cinema')
  const planned = planMerge([existing], [
    { ...event, ...facts, price: facts.price ?? 0 }, { ...event, category: 'park', name: 'Тестовый парк',
      sourceUrl: 'https://kudamoscow.ru/place/test-park/', eventStart: undefined, eventEnd: undefined },
  ], 'kuda', today)
  assert.deepEqual(planned.report.map(({ reason }) => reason), ['added', 'added'])
  assert.equal(planned.places[1].photo, '/cat-gallery.jpg')
  assert.equal(planned.places[2].photo, '/cat-park.jpg')
  assert.equal(planned.places[2].eventEnd, undefined)
})

test('слияние музеев заполняет пустые поля и сохраняет курируемые значения', () => {
  const curated = { ...museum, sourceUrl: undefined, openingHours: '', photo: '/places/curated.webp',
    description: 'Короткое описание.', price: 0 }
  const item = { place: museum }
  const first = planMerge([curated], [item], 'um', today)
  assert.equal(first.report[0].reason, 'enriched')
  assert.deepEqual(first.places, [{ ...curated, openingHours: museum.openingHours }])
  assert.equal(curated.openingHours, '')
  assert.deepEqual(planMerge(first.places, [item], 'um', today).places, first.places)
})

test('CLI: dry-run, снимок перед --apply, повтор и проверка устаревшего превью', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'catalog-parser-test-'))
  try {
    await mkdir(join(cwd, 'data'))
    const path = join(cwd, 'data/places.json')
    const preview = join(cwd, 'preview.json')
    const original = '[]\n'
    const future = { ...event, eventStart: '2099-12-20', eventEnd: '2099-12-27' }
    await writeFile(path, original)
    await writeFile(preview, JSON.stringify([future, { ...event, eventStart: '2000-01-01', eventEnd: '2000-01-08' }]))
    const script = fileURLToPath(new URL('../data/merge-kudamoscow.mjs', import.meta.url))
    const run = (...args) => {
      const result = spawnSync(process.execPath, [script, `--preview=${preview}`, ...args], { cwd, encoding: 'utf8' })
      assert.equal(result.status, 0, result.stderr)
      return JSON.parse(result.stdout).counts
    }
    assert.deepEqual(run(), { added: 1, expired: 1 })
    assert.equal(await readFile(path, 'utf8'), original)
    assert.deepEqual(run('--apply'), { added: 1, expired: 1 })
    const backups = join(cwd, 'data/cache/parsers/backups')
    const [backup] = await readdir(backups)
    assert.equal(await readFile(join(backups, backup), 'utf8'), original)
    const updated = await readFile(path, 'utf8')
    assert.deepEqual(run('--apply'), { duplicate: 1, expired: 1 })
    assert.equal(await readFile(path, 'utf8'), updated)
    assert.deepEqual(await readdir(backups), [backup])
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
})

test('оба парсера читают фикстуры источников и пишут JSON-превью', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'catalog-parser-preview-'))
  try {
    await mkdir(join(cwd, 'data'))
    await mkdir(join(cwd, 'public'))
    const path = join(cwd, 'data/places.json')
    await writeFile(path, '[]\n')
    const fixture = new URL('./fixtures/parser-fetch.mjs', import.meta.url).href
    const execute = promisify(execFile)
    const run = async (name, ...args) => {
      const script = fileURLToPath(new URL(`../data/${name}.mjs`, import.meta.url))
      const { stdout } = await execute(process.execPath, [`--import=${fixture}`, script, ...args], { cwd })
      return JSON.parse(stdout).counts
    }
    const [um, kuda] = await Promise.all([
      run('parse-um', '--limit=3', '--out=um.json'),
      run('parse-kudamoscow', '--sections=museum,theatre,park,places,fun', '--limit=3', '--out=kuda.json'),
    ])
    assert.deepEqual(um, { candidate: 1, 'not-museum': 1, short: 1 })
    assert.deepEqual(kuda, { candidate: 7, short: 1, 'missing-or-invalid-dates': 1 })
    assert.equal(await readFile(path, 'utf8'), '[]\n')
    assert.deepEqual(await run('merge-um', '--preview=um.json'), { added: 1 })
    assert.equal(await readFile(path, 'utf8'), '[]\n')
    assert.deepEqual(await run('merge-um', '--preview=um.json', '--apply'), { added: 1 })
    assert.deepEqual(await run('merge-um', '--preview=um.json', '--apply'), { duplicate: 1 })
    assert.deepEqual(await run('merge-kudamoscow', '--preview=kuda.json', '--apply'), { added: 7 })
    const [museum, ...kudaPlaces] = JSON.parse(await readFile(path, 'utf8'))
    const event = kudaPlaces.at(-1)
    assert.deepEqual(kudaPlaces.map(({ category }) => category),
      ['museum', 'theatre', 'park', 'gallery', 'cinema', 'active', 'offer'])
    assert.equal(museum.photo, '/places/um-fixture-museum.webp')
    assert.equal(museum.license, 'CC BY 3.0')
    assert.equal(museum.photoCredit, 'Автор фикстуры')
    assert.equal(museum.sourceUrl, 'https://um.mos.ru/museums/fixture_museum/')
    assert.equal((await readFile(join(cwd, 'public', museum.photo))).toString('ascii', 8, 12), 'WEBP')
    assert.equal(event.photo, '/cat-active.jpg')
    assert.equal(event.category, 'offer')
    assert.equal(event.lat, kudaPlaces.find(({ category }) => category === 'gallery').lat)
    assert.doesNotMatch(event.description, /запрещённый к копированию/)
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
})
