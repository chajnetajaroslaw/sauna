/** Recently played YouTube links (last few) plus pinned favourites, stored as plain URLs. */
export const MAX_RECENT = 3
export const MAX_FAVOURITES = 12
export const YT_STORE = 'loyly-youtube-v1'

export type YtHistory = { recent: string[]; favourites: string[]; titles?: Record<string, string> }
export type YtInfo = { kind: 'video' | 'playlist'; id: string }

export const emptyHistory = (): YtHistory => ({ recent: [], favourites: [] })

/** Video or playlist id behind a YouTube link, or undefined for anything else. */
export function ytInfo(input: string): YtInfo | undefined {
  try {
    const url = new URL(input),
      host = url.hostname.replace(/^(www\.|m\.|music\.)/, '')
    if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host))
      return undefined
    const parts = url.pathname.split('/')
    const v =
      host === 'youtu.be'
        ? parts[1]
        : url.searchParams.get('v') ||
          (['shorts', 'embed', 'live'].includes(parts[1]) ? parts[2] : '')
    if (v && /^[\w-]{11}$/.test(v)) return { kind: 'video', id: v }
    const list = url.searchParams.get('list')
    if (list && /^[\w-]{10,}$/.test(list)) return { kind: 'playlist', id: list }
  } catch {}
  return undefined
}

export const ytKey = (url: string) => {
  const info = ytInfo(url)
  return info ? info.kind + ':' + info.id : ''
}
const same = (a: string, b: string) => !!ytKey(a) && ytKey(a) === ytKey(b)

/** Never retain titles of forgotten songs. */
export function withTitles(h: YtHistory, titles = h.titles): YtHistory {
  const keep: Record<string, string> = {}
  for (const url of [...h.recent, ...h.favourites]) {
    const k = ytKey(url)
    const label = titles?.[k]
    if (typeof label === 'string' && label.trim()) keep[k] = label.trim().slice(0, 140)
  }
  return Object.keys(keep).length ? { ...h, titles: keep } : { recent: h.recent, favourites: h.favourites }
}

/** Put a just-played link at the top of the recent list (deduplicated, capped). */
export function remember(h: YtHistory, url: string): YtHistory {
  if (!ytKey(url)) return h
  return {
    ...h,
    recent: [url, ...h.recent.filter((u) => !same(u, url))].slice(0, MAX_RECENT),
  }
}

export function isFavourite(h: YtHistory, url: string) {
  return h.favourites.some((u) => same(u, url))
}

export function toggleFavourite(h: YtHistory, url: string): YtHistory {
  if (!ytKey(url)) return h
  return {
    ...h,
    favourites: isFavourite(h, url)
      ? h.favourites.filter((u) => !same(u, url))
      : [url, ...h.favourites].slice(0, MAX_FAVOURITES),
  }
}

export function forget(
  h: YtHistory,
  list: 'recent' | 'favourites',
  index: number,
): YtHistory {
  if (index < 0 || index >= h[list].length) return h
  return { ...h, [list]: h[list].filter((_, i) => i !== index) }
}

/** Parse stored JSON, dropping anything that is not a valid, unique YouTube link. */
export function readHistory(raw: string | null): YtHistory {
  let data: any
  try {
    data = JSON.parse(raw || '{}')
  } catch {
    return emptyHistory()
  }
  const clean = (list: unknown, max: number) => {
    const out: string[] = []
    if (!Array.isArray(list)) return out
    for (const u of list)
      if (typeof u === 'string' && ytKey(u) && !out.some((o) => same(o, u)))
        out.push(u)
    return out.slice(0, max)
  }
  return withTitles({
    recent: clean(data?.recent, MAX_RECENT),
    favourites: clean(data?.favourites, MAX_FAVOURITES),
  }, data?.titles)
}

/** Short human label: video id or a trimmed playlist id. */
export function ytLabel(url: string) {
  const info = ytInfo(url)
  if (!info) return url
  return info.kind === 'video'
    ? 'Video · ' + info.id
    : 'Playlist · ' + info.id.slice(0, 10) + '…'
}
