#!/usr/bin/env node
// Отправка sitemap в IndexNow (Bing, Яндекс и др.).
// Ключ лежит в public/<key>.txt; URL файла должен быть доступен.
//   node scripts/seo/indexnow.mjs
import { readFile, readdir } from 'node:fs/promises'

const host = 'weekendmos.ru'
const keyFile = (await readdir('public')).find((name) => /^[a-f0-9]{32}\.txt$/.test(name))
if (!keyFile) {
  console.error('Нет ключа IndexNow в public/')
  process.exit(1)
}
const key = await readFile(`public/${keyFile}`, 'utf8')
const sitemap = await readFile('public/sitemap.xml', 'utf8')
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) =>
  encodeURI(match[1].replace(/&amp;/g, '&')),
)
const headers = {
  'content-type': 'application/json; charset=utf-8',
  'user-agent': 'vykhodnye-v-moskve/1.0 (SEO; github.com/VIKHREVPROJECT)',
}
let ok = 0
for (let i = 0; i < urlList.length; i += 200) {
  const chunk = urlList.slice(i, i + 200)
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      host,
      key,
      keyLocation: `https://${host}/${keyFile}`,
      urlList: chunk,
    }),
  })
  if (response.ok) ok += chunk.length
  console.log(`IndexNow ${response.status}: ${chunk.length} URL`)
}
console.log(`Отправлено URL: ${ok} из ${urlList.length}; ключ: ${keyFile}`)
