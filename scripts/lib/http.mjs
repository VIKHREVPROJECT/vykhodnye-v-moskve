import { createHash } from 'node:crypto'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function createHttp(config) {
  const cacheEnabled = config.cache !== false
  let lastRequestAt = 0

  async function waitForRateLimit() {
    const wait = lastRequestAt + config.rateLimitMs - Date.now()
    if (wait > 0) await sleep(wait)
    lastRequestAt = Date.now()
  }

  function cachePath(key) {
    const hash = createHash('sha1').update(key).digest('hex')
    return join(config.cacheDir, `${hash}.json`)
  }

  async function readCache(key) {
    if (!cacheEnabled) return null
    try {
      const path = cachePath(key)
      const info = await stat(path)
      if (Date.now() - info.mtimeMs > CACHE_TTL_MS) return null
      return JSON.parse(await readFile(path, 'utf8'))
    } catch {
      return null
    }
  }

  async function writeCache(key, data) {
    if (!cacheEnabled) return
    try {
      await mkdir(config.cacheDir, { recursive: true })
      await writeFile(cachePath(key), JSON.stringify(data), 'utf8')
    } catch {
      // кэш не критичен
    }
  }

  async function request(url, options = {}) {
    let lastError = null
    for (let attempt = 1; attempt <= config.retries; attempt += 1) {
      await waitForRateLimit()
      try {
        const response = await fetch(url, {
          ...options,
          headers: {
            'User-Agent': config.userAgent,
            Accept: 'application/json',
            ...(options.headers ?? {}),
          },
        })
        if (!response.ok) {
          const error = new Error(`HTTP ${response.status} для ${url}`)
          error.status = response.status
          throw error
        }
        return response
      } catch (error) {
        lastError = error
        if (error.status === 404) break
        await sleep(1000 * attempt)
      }
    }
    throw lastError ?? new Error(`Не удалось загрузить ${url}`)
  }

  async function fetchJson(url, options = {}) {
    const key = `${url}\n${options.body ?? ''}`
    const cached = await readCache(key)
    if (cached !== null) return cached
    const response = await request(url, options)
    const data = await response.json()
    await writeCache(key, data)
    return data
  }

  async function fetchBinary(url) {
    const response = await request(url, { headers: { Accept: '*/*' } })
    return Buffer.from(await response.arrayBuffer())
  }

  return { fetchJson, fetchBinary }
}
