#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises'

const source = await readFile('data/places.json', 'utf8')
await writeFile('public/places.json', source)
console.log('public/places.json обновлён из data/places.json')
