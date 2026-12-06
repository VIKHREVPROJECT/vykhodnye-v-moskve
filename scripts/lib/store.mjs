import { mkdir, rename, stat, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export async function writeJsonAtomic(path, data) {
  await writeTextAtomic(path, `${JSON.stringify(data, null, 2)}\n`)
}

export async function writeTextAtomic(path, text) {
  await mkdir(dirname(path), { recursive: true })
  const temp = `${path}.tmp`
  await writeFile(temp, text, 'utf8')
  await rename(temp, path)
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
