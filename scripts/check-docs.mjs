#!/usr/bin/env node
// Проверка свежести документации: ловит устаревшие числа и обещания.
// Запускается в CI (pnpm run check:docs), исторические документы пропускает.
import { readFile, readdir } from 'node:fs/promises'
import { join, relative } from 'node:path'

const ROOT = process.cwd()
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-ssr',
  '.agents',
  'reports', // недельные отчёты — исторические
  '01-инициация', // документы этапа инициации
])

// [регулярка, что делать]
const FORBIDDEN = [
  [/\b319\s+мест/gi, 'база выросла до 632 мест'],
  [/\b327\s+мест/gi, 'база выросла до 632 мест'],
  [/\b182\/632/gi, 'часы работы: 384/632'],
  [/164 из 319/gi, 'фото: 469 из 632'],
  [/Vercel\s*\/\s*Netlify/gi, 'деплой на VPS (Docker + Compose)'],
]

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue
      yield* walk(join(dir, entry.name))
    } else if (entry.name.endsWith('.md')) {
      yield join(dir, entry.name)
    }
  }
}

const files = [join(ROOT, 'README.md'), join(ROOT, 'CONTRIBUTING.md')]
for await (const file of walk(join(ROOT, 'docs'))) files.push(file)

let problems = 0
for (const file of files) {
  const text = await readFile(file, 'utf8')
  const lines = text.split('\n')
  for (const [pattern, hint] of FORBIDDEN) {
    for (let i = 0; i < lines.length; i += 1) {
      if (pattern.test(lines[i])) {
        pattern.lastIndex = 0
        console.error(`${relative(ROOT, file)}:${i + 1}: устарело — ${hint}`)
        problems += 1
      }
    }
  }
}

if (problems > 0) {
  console.error(`\n${problems} устаревших мест в документации. Обновите docs/ и README.`)
  process.exit(1)
}
console.log(`Документация в порядке (${files.length} файлов).`)
