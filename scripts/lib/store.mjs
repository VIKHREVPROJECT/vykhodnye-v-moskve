import { randomUUID } from 'node:crypto'
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export async function writeJsonAtomic(path, data) {
  await writeTextAtomic(path, `${JSON.stringify(data, null, 2)}\n`)
}

export async function writeTextAtomic(path, text) {
  await mkdir(dirname(path), { recursive: true })
  const temp = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temp, text, { encoding: 'utf8', flag: 'wx' })
    await rename(temp, path)
  } finally {
    await rm(temp, { force: true })
  }
}

export async function savePhoto(http, url, dest) {
  try {
    await stat(dest)
    return true
  } catch {
    // файла ещё нет — скачиваем
  }

  try {
    const buffer = await http.fetchBinary(url)
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, buffer)
    return true
  } catch {
    return false
  }
}
