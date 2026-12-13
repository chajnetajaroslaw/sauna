/** Recently played YouTube links (last few) plus pinned favourites, stored as plain URLs. */
export const MAX_RECENT = 3
export const MAX_FAVOURITES = 12
export const YT_STORE = 'loyly-youtube-v1'

export type YtHistory = { recent: string[]; favourites: string[] }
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

const key = (url: string) => {
  const info = ytInfo(url)
  return info ? info.kind + ':' + info.id : ''
}
const same = (a: string, b: string) => !!key(a) && key(a) === key(b)

/** Put a just-played link at the top of the recent list (deduplicated, capped). */
export function remember(h: YtHistory, url: string): YtHistory {
  if (!key(url)) return h
  return {
    ...h,
    recent: [url, ...h.recent.filter((u) => !same(u, url))].slice(0, MAX_RECENT),
  }
}

export function isFavourite(h: YtHistory, url: string) {
  return h.favourites.some((u) => same(u, url))
}

export function toggleFavourite(h: YtHistory, url: string): YtHistory {
  if (!key(url)) return h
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
      if (typeof u === 'string' && key(u) && !out.some((o) => same(o, u)))
        out.push(u)
    return out.slice(0, max)
  }
  return {
    recent: clean(data?.recent, MAX_RECENT),
    favourites: clean(data?.favourites, MAX_FAVOURITES),
  }
}

/** Short human label: video id or a trimmed playlist id. */
export function ytLabel(url: string) {
  const info = ytInfo(url)
  if (!info) return url
  return info.kind === 'video'
    ? 'Video · ' + info.id
    : 'Playlist · ' + info.id.slice(0, 10) + '…'
}
