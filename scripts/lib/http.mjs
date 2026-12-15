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

  async function request(url, options, decode) {
    let lastError = null
    for (let attempt = 1; attempt <= config.retries; attempt += 1) {
      await waitForRateLimit()
      try {
        const response = await fetch(url, {
          ...(config.timeoutMs ? { signal: AbortSignal.timeout(config.timeoutMs) } : {}),
          ...(config.redirect ? { redirect: config.redirect } : {}),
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
          error.retryAfter = response.headers.get('retry-after')
          throw error
        }
        return await decode(response)
      } catch (error) {
        lastError = error
        if (attempt === config.retries || error.status === 404) break
        if (config.transientRetries && error.status && error.status !== 429 && error.status < 500) break
        const retryAfter = error.retryAfter == null ? 0 : /^\d+$/.test(error.retryAfter)
          ? Number(error.retryAfter) * 1000
          : Date.parse(error.retryAfter) - Date.now()
        if (config.transientRetries && retryAfter > 60_000) break
        const delay = config.transientRetries ? 1000 * 2 ** (attempt - 1) : 1000 * attempt
        await sleep(Math.max(delay, retryAfter || 0))
      }
    }
    throw lastError ?? new Error(`Не удалось загрузить ${url}`)
  }

  async function fetchJson(url, options = {}) {
    const key = `${url}\n${options.body ?? ''}`
    const cached = await readCache(key)
    if (cached !== null) return cached
    const data = await request(url, options, (response) => response.json())
    await writeCache(key, data)
    return data
  }

  async function fetchBinary(url) {
    return request(url, { headers: { Accept: '*/*' } }, async (response) => Buffer.from(await response.arrayBuffer()))
  }

  async function fetchText(url, options = {}) {
    const key = `text\n${url}`
    const cached = await readCache(key)
    if (cached !== null) return cached
    const text = await request(url, options, (response) => response.text())
    await writeCache(key, text)
    return text
  }

  return { fetchJson, fetchBinary, fetchText }
}
