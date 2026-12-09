#!/usr/bin/env node
// Prerender: собирает SSR-бандл и записывает статические HTML-страницы в dist/.
//
// Зачем: сайт — SPA, а поисковикам нужен готовый HTML. Скрипт рендерит
// ключевые маршруты и 632 страницы мест, кладёт в <head> title/description/
// canonical/JSON-LD, а в HTML — данные для гидратации (window.__PLACES__).
//
// Запускается после `vite build` (см. package.json → build).
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'

const SITE = 'https://weekendmos.ru'
const ROOT = process.cwd()

// Подписи категорий — те же, что в src/data.ts (CATEGORIES).
const CATEGORY_LABEL = {
  museum: 'Музеи',
  gallery: 'Галереи и выставки',
  theatre: 'Театры',
  cinema: 'Кинотеатры',
  park: 'Парки',
  active: 'Активный отдых',
}

// schema.org: тип объекта по категории.
const SCHEMA_TYPE = {
  museum: 'Museum',
  gallery: 'ArtGallery',
  theatre: 'PerformingArtsTheater',
  cinema: 'MovieTheater',
  park: 'Park',
  active: 'SportsActivityLocation',
}

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const jsonForScript = (value) =>
  JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e')

const places = JSON.parse(await readFile(join(ROOT, 'data/places.json'), 'utf8'))
const template = await readFile(join(ROOT, 'dist/index.html'), 'utf8')

// ---------------------------------------------------------------- SSR-бандл
async function buildServerBundle() {
  await build({
    root: ROOT,
    logLevel: 'warn',
    build: {
      ssr: 'src/app/entry-server.tsx',
      outDir: 'dist-ssr',
      emptyOutDir: true,
      minify: false,
      target: 'node20',
    },
  })
  const files = await readdir(join(ROOT, 'dist-ssr'))
  const bundle = files.find((file) => /^entry-server\.(m?js)$/.test(file))
  if (!bundle) throw new Error(`SSR-бандл не найден: ${files.join(', ')}`)
  return import(pathToFileURL(join(ROOT, 'dist-ssr', bundle)).href)
}

// ---------------------------------------------------------------- <head>
function headFor({ title, description, url, type = 'website', robots, canonical = true, jsonLd = [] }) {
  const blocks = jsonLd
    .map((item) => `<script type="application/ld+json">${jsonForScript(item)}</script>`)
    .join('\n    ')
  return { title, description, url, type, robots, canonical, blocks }
}

function applyHead(html, head) {
  let out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(head.title)}</title>`)
    .replace(
      /(<meta\s+name="description"\s+content=")[^"]*(")/,
      `$1${escapeHtml(head.description)}$2`,
    )
    .replace(
      /(<meta\s+property="og:title"\s+content=")[^"]*(")/,
      `$1${escapeHtml(head.title)}$2`,
    )
    .replace(
      /(<meta\s+property="og:description"\s+content=")[^"]*(")/,
      `$1${escapeHtml(head.description)}$2`,
    )
    .replace(
      /(<meta\s+property="og:type"\s+content=")[^"]*(")/,
      `$1${head.type}$2`,
    )

  const extras = [`<meta property="og:url" content="${head.url}" />`]
  if (head.canonical) extras.unshift(`<link rel="canonical" href="${head.url}" />`)
  if (head.robots) extras.unshift(`<meta name="robots" content="${head.robots}" />`)
  if (head.blocks) extras.push(head.blocks)

  return out.replace('</head>', `    ${extras.join('\n    ')}\n  </head>`)
}

function applyBody(html, markup, seed) {
  const data = seed
    ? `<script>window.__PLACES__=${jsonForScript(seed.list)};window.__PLACES_FULL__=${
        seed.full ? 'true' : 'false'
      }</script>\n    `
    : ''
  return html.replace(
    '<div id="root"></div>',
    `${data}<div id="root">${markup}</div>`,
  )
}

// ---------------------------------------------------------------- страницы
function placeJsonLd(place) {
  const category = place.category
  const url = `${SITE}/place/${place.id}/`
  const data = {
    '@context': 'https://schema.org',
    '@type': SCHEMA_TYPE[category] ?? 'TouristAttraction',
    name: place.name,
    url,
    inLanguage: 'ru-RU',
    address: {
      '@type': 'PostalAddress',
      streetAddress: place.address || 'Москва',
      addressLocality: 'Москва',
      addressCountry: 'RU',
    },
  }
  if (place.description) data.description = place.description.slice(0, 300)
  if (Number.isFinite(place.lat) && Number.isFinite(place.lon)) {
    data.geo = {
      '@type': 'GeoCoordinates',
      latitude: place.lat,
      longitude: place.lon,
    }
  }
  if (place.photo && !place.photo.startsWith('/cat-')) {
    data.image = `${SITE}${place.photo}`
  }
  if (place.openingHours) data.openingHours = place.openingHours
  if (place.price) data.priceRange = `от ${place.price} ₽`
  if (place.website) data.sameAs = place.website
  return data
}

function breadcrumbJsonLd(place) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Главная', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Все места', item: `${SITE}/catalog` },
      {
        '@type': 'ListItem',
        position: 3,
        name: CATEGORY_LABEL[place.category] ?? place.name,
        item: `${SITE}/catalog#${place.category}`,
      },
      { '@type': 'ListItem', position: 4, name: place.name, item: `${SITE}/place/${place.id}/` },
    ],
  }
}

function placeDescription(place) {
  const label = CATEGORY_LABEL[place.category] ?? 'место'
  const parts = [`${place.name} — ${label} в Москве`]
  if (place.address) parts.push(`Адрес: ${place.address}`)
  if (place.openingHours) parts.push(`Часы работы: ${place.openingHours}`)
  if (place.price) parts.push(`Цена: от ${place.price} ₽`)
  return `${parts.join('. ')}.`
}

const pages = []

function addPage({ url, file, title, description, type, jsonLd = [], seed = null, urlPath, robots, canonical }) {
  pages.push({ url, file, title, description, type, jsonLd, seed, urlPath, robots, canonical })
}

// Главная
addPage({
  url: `${SITE}/`,
  urlPath: '/',
  file: 'index.html',
  title: 'Выходные в Москве — маршрут и места',
  description:
    'Сервис планирования выходных в Москве: подбор музеев, галерей, театров, кино, парков и активного отдыха, персональный план дня и карта маршрута.',
  type: 'website',
})

// Каталог
addPage({
  url: `${SITE}/catalog`,
  urlPath: '/catalog',
  file: 'catalog.html',
  title: 'Все места Москвы — каталог | Выходные в Москве',
  description:
    'Каталог мест Москвы: музеи, галереи, театры, кинотеатры, парки и активный отдых — с адресами, часами работы и ценами.',
  type: 'website',
  seed: { list: places, full: true },
  jsonLd: [
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Места Москвы',
      numberOfItems: places.length,
      itemListElement: places.map((place, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: place.name,
        url: `${SITE}/place/${place.id}/`,
      })),
    },
  ],
})

// SPA-страницы
const simple = [
  {
    urlPath: '/places',
    file: 'places.html',
    title: 'Список мест Москвы | Выходные в Москве',
    description:
      'Все места ЦАО по категориям: музеи, галереи, театры, кино, парки и активный отдых — с адресами и картой.',
  },
  {
    urlPath: '/plan',
    file: 'plan.html',
    title: 'План дня в Москве | Выходные в Москве',
    description:
      'Соберите план дня: формат отдыха, возраст, бюджет и время — сервис расставит места по утру, дню и вечеру.',
  },
  {
    urlPath: '/game',
    file: 'game.html',
    title: 'Игра «Исследователь города» — скоро | Выходные в Москве',
    description:
      'Квизы о Москве на 1–3 минуты: «Собери слово», «В какой Москве ты родился», литературный квиз и необычные места. Раздел в разработке.',
  },
  {
    urlPath: '/game/word',
    file: 'game/word.html',
    title: 'Собери слово — игра «Исследователь города» | Выходные в Москве',
    description:
      'Проведите пальцем по буквам и соберите название московского места: 12 слов от коротких к длинным, 2–3 минуты, очки и уровни. Игра «Исследователь города».',
  },
  {
    urlPath: '/epochs',
    file: 'epochs.html',
    title: 'Эпохи Москвы — история города по периодам | Выходные в Москве',
    description:
      'Семь эпох Москвы: от первого упоминания в 1147 году до современного мегаполиса. Кратко о событиях, зданиях и людях каждого периода.',
  },
  {
    urlPath: '/game/epochs',
    file: 'game/epochs.html',
    title: 'Квиз «Эпохи Москвы» — угадайте период | Выходные в Москве',
    description:
      'Восемь событий из истории Москвы — определите, к какой эпохе они относятся. Квиз с фактами и объяснениями.',
  },
  {
    urlPath: '/game/rating',
    file: 'game/rating.html',
    title: 'Рейтинг игры «Исследователь города» | Выходные в Москве',
    description:
      'Лучшие результаты в игре «Собери слово»: рейтинг за неделю и за всё время. Сыграйте раунд и попробуйте побить.',
  },
  {
    urlPath: '/suggest',
    file: 'suggest.html',
    title: 'Предложить место — добавьте место в базу | Выходные в Москве',
    description:
      'Знаете музей, парк или театр, которого нет в каталоге? Предложите место — мы проверим и добавим в базу «Выходных в Москве».',
  },
  {
    urlPath: '/admin/submissions',
    file: 'admin/submissions.html',
    title: 'Модерация заявок | Выходные в Москве',
    description: 'Служебная страница модерации заявок на места.',
    robots: 'noindex, nofollow',
  },
  {
    urlPath: '/feedback',
    file: 'feedback.html',
    title: 'Оставить отзыв | Выходные в Москве',
    description:
      'Расскажите, каким получился план выходных: что понравилось, что улучшить. Отзыв помогает сделать сервис лучше.',
  },
  {
    urlPath: '/privacy',
    file: 'privacy.html',
    title: 'Политика конфиденциальности | Выходные в Москве',
    description:
      'Как сервис «Выходные в Москве» обрабатывает персональные данные: цели, состав данных, сроки и права пользователя.',
  },
  {
    urlPath: '/report',
    file: 'report.html',
    title: 'Отчёт по отзывам | Выходные в Москве',
    description: 'Сводный отчёт по отзывам сервиса «Выходные в Москве».',
    robots: 'noindex, nofollow',
  },
]

for (const page of simple) {
  addPage({
    url: `${SITE}${page.urlPath}`,
    urlPath: page.urlPath,
    file: page.file,
    title: page.title,
    description: page.description,
    type: 'website',
    robots: page.robots,
    canonical: page.canonical,
    // Формам нужны места сразу: иначе план пишет «Загружаем базу…» —
    // это дёргало бы пользователя и ухудшало первый рендер.
    seed:
      page.urlPath === '/places' || page.urlPath === '/plan'
        ? { list: places, full: true }
        : null,
  })
}

// 404: отдаётся nginx для неизвестных адресов.
addPage({
  url: `${SITE}/404`,
  urlPath: '/404',
  file: '404.html',
  title: 'Страница не найдена | Выходные в Москве',
  description: 'Такой страницы нет — начните с каталога мест Москвы.',
  type: 'website',
  robots: 'noindex, nofollow',
  canonical: false,
})

// Страницы мест
for (const place of places) {
  addPage({
    url: `${SITE}/place/${place.id}/`,
    urlPath: `/place/${place.id}/`,
    file: `place/${place.id}/index.html`,
    title: `${place.name} — ${CATEGORY_LABEL[place.category] ?? 'место'} | Выходные в Москве`,
    description: placeDescription(place),
    type: 'article',
    seed: { list: [place], full: false },
    jsonLd: [placeJsonLd(place), breadcrumbJsonLd(place)],
  })
}

// ---------------------------------------------------------------- рендер
const { render } = await buildServerBundle()
const started = Date.now()

for (const page of pages) {
  const markup = render(page.urlPath, page.seed?.list ?? null, page.seed?.full ?? false)
  const head = headFor(page)
  let html = applyHead(template, head)
  html = applyBody(html, markup, page.seed)
  const target = join(ROOT, 'dist', page.file)
  await mkdir(join(target, '..'), { recursive: true })
  await writeFile(target, html)
}

// ---------------------------------------------------------------- sitemap
const sitemapUrls = [
  { loc: `${SITE}/`, priority: '1.0', changefreq: 'weekly' },
  { loc: `${SITE}/catalog`, priority: '0.9', changefreq: 'weekly' },
  { loc: `${SITE}/places`, priority: '0.8', changefreq: 'weekly' },
  { loc: `${SITE}/plan`, priority: '0.8', changefreq: 'weekly' },
  { loc: `${SITE}/game`, priority: '0.5', changefreq: 'monthly' },
  { loc: `${SITE}/game/word`, priority: '0.7', changefreq: 'weekly' },
  { loc: `${SITE}/game/rating`, priority: '0.5', changefreq: 'weekly' },
  { loc: `${SITE}/epochs`, priority: '0.6', changefreq: 'monthly' },
  { loc: `${SITE}/game/epochs`, priority: '0.6', changefreq: 'monthly' },
  { loc: `${SITE}/suggest`, priority: '0.4', changefreq: 'monthly' },
  { loc: `${SITE}/feedback`, priority: '0.3', changefreq: 'monthly' },
  { loc: `${SITE}/privacy`, priority: '0.2', changefreq: 'yearly' },
  ...places.map((place) => ({
    loc: `${SITE}/place/${place.id}/`,
    priority: '0.6',
    changefreq: 'monthly',
  })),
]

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (item) =>
      `  <url>\n    <loc>${item.loc}</loc>\n    <changefreq>${item.changefreq}</changefreq>\n    <priority>${item.priority}</priority>\n  </url>`,
  )
  .join('\n')}
</urlset>
`

await writeFile(join(ROOT, 'dist/sitemap.xml'), sitemap)
await writeFile(join(ROOT, 'public/sitemap.xml'), sitemap)
await rm(join(ROOT, 'dist-ssr'), { recursive: true, force: true })

console.log(
  `Prerender: ${pages.length} страниц (${places.length} мест) за ${Math.round(
    (Date.now() - started) / 1000,
  )} с`,
)
