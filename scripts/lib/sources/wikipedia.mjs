const ENDPOINT = 'https://ru.wikipedia.org/w/api.php'

export function createWikipedia(http) {
  async function summary(title) {
    if (!title) return null

    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      redirects: '1',
      prop: 'pageimages|extracts',
      piprop: 'thumbnail',
      pithumbsize: '640',
      exintro: '1',
      explaintext: '1',
      titles: title,
    })

    try {
      const data = await http.fetchJson(`${ENDPOINT}?${params.toString()}`)
      const page = data?.query?.pages?.[0]
      if (!page || page.missing) return null
      return {
        title: page.title ?? title,
        extract: page.extract ?? null,
        thumbnail: page.thumbnail?.source ?? null,
      }
    } catch {
      return null
    }
  }

  return { summary }
}
