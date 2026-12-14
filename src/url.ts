// URL query parameters for shareable launch links (e.g. ?explore=1&wood=split&yt=...).
// Pure: no DOM or Babylon dependencies, so Node tests run directly against it.
import type { Config } from './model.ts'
import {
  applyExperience,
  applyPreset,
  experiences,
  legacyRealistic,
  matchPreset,
  presetKeys,
  type ExperienceId,
} from './difficulty.ts'
import { levels } from './levels.ts'

export type YouTubeLaunch = {
  kind: 'video' | 'playlist'
  videoId?: string
  listId?: string
  start?: number
  loop: boolean
  /** Canonical youtube.com link (for pre-filling the Music panel). */
  url: string
  /** Privacy-enhanced embed URL ready for the iframe. */
  embedUrl: string
}

export type LaunchOptions = {
  explore: boolean
  difficulty?: 0 | 1 | 2 | 3
  experience?: ExperienceId
  woodSupply?: 0 | 1 | 2 | 3
  waterSupply?: 0 | 1
  requireMatches?: boolean
  hunger?: boolean
  peeEnabled?: boolean
  manualVomit?: boolean
  fartEnabled?: boolean
  sicknessMode?: 0 | 1 | 2
  immuneSmoke?: boolean
  immuneAir?: boolean
  devPanel?: boolean
  chopDifficulty?: 0 | 1 | 2
  chopInjury?: 0 | 1 | 2
  scenario?: 0 | 1 | 2
  level?: number
  season?: 0 | 1 | 2 | 3
  compactPlayer?: boolean
  youtube?: YouTubeLaunch
}

export type LaunchResult = {
  explore: boolean
  youtube?: YouTubeLaunch
  overridden: Set<keyof Config>
}

const VIDEO_ID = /^[\w-]{11}$/
const LIST_ID = /^[\w-]{10,}$/
const BARE_LIST_ID = /^[\w-]{12,}$/

function parseBool(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined
  const v = raw.trim().toLowerCase()
  if (v === '' || v === '1' || v === 'true' || v === 'yes' || v === 'on')
    return true
  if (v === '0' || v === 'false' || v === 'no' || v === 'off') return false
  return undefined
}

function parseEnum<T extends number>(
  raw: string | undefined,
  table: Record<string, T>,
): T | undefined {
  if (raw === undefined) return undefined
  const v = raw.trim().toLowerCase()
  return Object.prototype.hasOwnProperty.call(table, v) ? table[v] : undefined
}

/** Parse seconds from "90", "90s", "1m30s", "1h2m3s". */
export function parseTimeSeconds(raw: string | undefined): number | undefined {
  if (!raw) return undefined
  const s = raw.trim().toLowerCase()
  if (/^\d+$/.test(s)) {
    const n = Number(s)
    return n > 0 && n <= 86400 ? n : undefined
  }
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(s)
  if (!m || (!m[1] && !m[2] && !m[3])) return undefined
  const n = Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)
  return n > 0 && n <= 86400 ? n : undefined
}

type ParsedYt = { videoId?: string; listId?: string; start?: number }

/** Extract a YouTube video id, playlist id and optional start time from a full URL or bare id. */
function parseYtValue(raw: string | undefined, allowBare: 'any' | 'video' | 'playlist'): ParsedYt {
  if (!raw) return {}
  const trimmed = raw.trim()
  if (!trimmed) return {}
  if (trimmed.includes('://') || trimmed.includes('.') || trimmed.includes('/')) {
    try {
      const url = new URL(trimmed.includes('://') ? trimmed : 'https://' + trimmed)
      const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '')
      if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host))
        return {}
      const parts = url.pathname.split('/')
      const v =
        host === 'youtu.be'
          ? parts[1]
          : url.searchParams.get('v') ||
            (['shorts', 'embed', 'live'].includes(parts[1]) ? parts[2] : '')
      const list = url.searchParams.get('list') || ''
      const out: ParsedYt = {}
      if (allowBare !== 'playlist' && v && VIDEO_ID.test(v)) out.videoId = v
      if (allowBare !== 'video' && list && LIST_ID.test(list)) out.listId = list
      const start = parseTimeSeconds(
        url.searchParams.get('t') || url.searchParams.get('start') || undefined,
      )
      if (start !== undefined) out.start = start
      return out
    } catch {
      return {}
    }
  }
  if (allowBare === 'video') {
    return VIDEO_ID.test(trimmed) ? { videoId: trimmed } : {}
  }
  if (allowBare === 'playlist') {
    return LIST_ID.test(trimmed) ? { listId: trimmed } : {}
  }
  if (VIDEO_ID.test(trimmed)) return { videoId: trimmed }
  if (BARE_LIST_ID.test(trimmed)) return { listId: trimmed }
  return {}
}

export function buildYouTubeLaunch(
  videoId: string | undefined,
  listId: string | undefined,
  loop = true,
  start?: number,
): YouTubeLaunch | undefined {
  const v = videoId && VIDEO_ID.test(videoId) ? videoId : undefined
  const l = listId && LIST_ID.test(listId) ? listId : undefined
  if (!v && !l) return undefined

  const base = 'https://www.youtube-nocookie.com/embed/'
  const qp = new URLSearchParams()
  if (l) qp.set('list', l)
  qp.set('playsinline', '1')
  qp.set('autoplay', '1')
  if (loop) {
    qp.set('loop', '1')
    // YouTube requires playlist=<videoId> to loop a single video embed.
    if (v && !l) qp.set('playlist', v)
  }
  if (v && start !== undefined && start > 0) qp.set('start', String(start))

  const embedUrl = v
    ? `${base}${v}?${qp.toString()}`
    : `${base}videoseries?${qp.toString()}`

  const canon = new URLSearchParams()
  if (v) canon.set('v', v)
  if (l) canon.set('list', l)
  if (v && start !== undefined && start > 0) canon.set('t', String(start))
  const url = v
    ? `https://www.youtube.com/watch?${canon.toString()}`
    : `https://www.youtube.com/playlist?${canon.toString()}`

  return {
    kind: v ? 'video' : 'playlist',
    ...(v ? { videoId: v } : {}),
    ...(l ? { listId: l } : {}),
    ...(v && start !== undefined ? { start } : {}),
    loop,
    url,
    embedUrl,
  }
}

const difficultyMap: Record<string, 0 | 1 | 2 | 3> = {
  '0': 0,
  relaxed: 0,
  fun: 0,
  '1': 1,
  normal: 1,
  '2': 2,
  realistic: 2,
  '3': 3,
  hardcore: 3,
}

const experienceMap: Record<string, ExperienceId> = {
  peaceful: 'clean',
  fun: 'fun',
  clean: 'clean',
  zen: 'clean',
  pure: 'clean',
  realistic: 'realistic',
  sandbox: 'sandbox',
  mad: 'sandbox',
  chaos: 'sandbox',
}

const sicknessMap: Record<string, 0 | 1 | 2> = {
  '0': 0,
  off: 0,
  none: 0,
  '1': 1,
  cough: 1,
  '2': 2,
  vomit: 2,
  full: 2,
}

const woodMap: Record<string, 0 | 1 | 2 | 3> = {
  '0': 0,
  endless: 0,
  free: 0,
  '1': 1,
  stocked: 1,
  pile: 1,
  '2': 2,
  split: 2,
  cut: 2,
  chop: 2,
  '3': 3,
  finite: 3,
  prefilled: 3,
}

const waterMap: Record<string, 0 | 1> = {
  '0': 0,
  tap: 0,
  '1': 1,
  gather: 1,
  snow: 1,
}

const chopDiffMap: Record<string, 0 | 1 | 2> = {
  '0': 0,
  casual: 0,
  '1': 1,
  skilled: 1,
  '2': 2,
  master: 2,
}

const chopInjuryMap: Record<string, 0 | 1 | 2> = {
  '0': 0,
  off: 0,
  none: 0,
  '1': 1,
  cuts: 1,
  '2': 2,
  hazardous: 2,
}

const scenarioMap: Record<string, 0 | 1 | 2> = {
  '0': 0,
  free: 0,
  '1': 1,
  fire: 1,
  'fire-and-ice': 1,
  '2': 2,
  aufguss: 2,
}

const levelMap: Record<string, number> = {
  '0': 0,
  inari: 0,
  'lake-inari': 0,
  '1': 1,
  lodge: 1,
  'pine-lodge': 1,
}

const seasonMap: Record<string, 0 | 1 | 2 | 3> = {
  '0': 0,
  winter: 0,
  '1': 1,
  spring: 1,
  '2': 2,
  summer: 2,
  '3': 3,
  autumn: 3,
  fall: 3,
}

export function parseLaunchParams(search: string): LaunchOptions {
  const params = new Map<string, string>()
  for (const [k, v] of new URLSearchParams(search)) {
    params.set(k.trim().toLowerCase(), v)
  }
  const get = (...keys: string[]) => {
    for (const k of keys) {
      if (params.has(k)) return params.get(k)
    }
    return undefined
  }

  let explore = parseBool(get('explore'))
  if (explore === undefined) {
    const mode = get('mode')?.trim().toLowerCase()
    if (mode === 'explore' || mode === 'walk' || mode === 'foot' || mode === 'e')
      explore = true
    else if (mode === 'default' || mode === 'quick' || mode === 'seated')
      explore = false
  }

  let woodSupply = parseEnum(get('wood', 'logs'), woodMap)
  if (woodSupply === undefined) {
    const mustCut = parseBool(get('split', 'cut', 'chop'))
    if (mustCut === true) woodSupply = 2
    else if (mustCut === false) woodSupply = 0
  }

  // YouTube background music: accepts bare video/playlist IDs, full URLs,
  // and video+playlist pairs (even unencoded ?yt=https://youtube.com/watch?v=...&list=...).
  const primaryYt = parseYtValue(get('yt', 'music', 'bgm'), 'any')
  const explicitV = parseYtValue(get('v'), 'video')
  const explicitList = parseYtValue(get('playlist', 'list'), 'playlist')
  const videoId = primaryYt.videoId ?? explicitV.videoId
  const listId = primaryYt.listId ?? explicitList.listId
  const start =
    parseTimeSeconds(get('start', 't')) ?? primaryYt.start ?? explicitV.start
  const loop = parseBool(get('loop')) ?? true
  const youtube = buildYouTubeLaunch(videoId, listId, loop, start)

  const compactParam = parseBool(get('compact'))
  const videoParam = parseBool(get('video'))
  const compactPlayer =
    compactParam !== undefined
      ? compactParam
      : videoParam !== undefined
        ? !videoParam
        : undefined

  const out: LaunchOptions = { explore: explore ?? false }
  const rawPreset = get('difficulty', 'preset')
  const difficulty = parseEnum(rawPreset, difficultyMap)
  if (difficulty !== undefined) out.difficulty = difficulty
  const rawExp = rawPreset?.trim().toLowerCase()
  const experience =
    (difficulty === undefined && rawExp && experienceMap[rawExp]) ||
    (get('experience')?.trim().toLowerCase()
      ? experienceMap[get('experience')!.trim().toLowerCase()]
      : undefined)
  if (experience !== undefined) out.experience = experience
  if (woodSupply !== undefined) out.woodSupply = woodSupply
  const waterSupply = parseEnum(get('water'), waterMap)
  if (waterSupply !== undefined) out.waterSupply = waterSupply
  const requireMatches = parseBool(get('matches'))
  if (requireMatches !== undefined) out.requireMatches = requireMatches
  const hunger = parseBool(get('hunger'))
  if (hunger !== undefined) out.hunger = hunger
  const peeEnabled = parseBool(get('pee', 'peeing'))
  if (peeEnabled !== undefined) out.peeEnabled = peeEnabled
  const manualVomit = parseBool(get('puke', 'vomit', 'manualvomit'))
  if (manualVomit !== undefined) out.manualVomit = manualVomit
  const fartEnabled = parseBool(get('fart', 'farting'))
  if (fartEnabled !== undefined) out.fartEnabled = fartEnabled
  const sicknessMode = parseEnum(get('sickness', 'sicknessmode'), sicknessMap)
  if (sicknessMode !== undefined) out.sicknessMode = sicknessMode
  const immuneSmoke = parseBool(get('immunesmoke', 'smokeimmune'))
  if (immuneSmoke !== undefined) out.immuneSmoke = immuneSmoke
  const immuneAir = parseBool(get('immuneair', 'airimmune'))
  if (immuneAir !== undefined) out.immuneAir = immuneAir
  const devPanel = parseBool(get('dev', 'devpanel', 'debug'))
  if (devPanel !== undefined) out.devPanel = devPanel
  const chopDifficulty = parseEnum(
    get('chopdifficulty', 'chop-difficulty'),
    chopDiffMap,
  )
  if (chopDifficulty !== undefined) out.chopDifficulty = chopDifficulty
  const chopInjury = parseEnum(get('chopinjury', 'chop-injury'), chopInjuryMap)
  if (chopInjury !== undefined) out.chopInjury = chopInjury
  const scenario = parseEnum(get('scenario'), scenarioMap)
  if (scenario !== undefined) out.scenario = scenario
  const level = parseEnum(get('level'), levelMap)
  if (level !== undefined && level < levels.length) out.level = level
  const season = parseEnum(get('season'), seasonMap)
  if (season !== undefined) out.season = season
  if (compactPlayer !== undefined) out.compactPlayer = compactPlayer
  if (youtube) out.youtube = youtube

  return out
}

const roomKeys = ['width', 'depth', 'layout', 'wood'] as const satisfies readonly (keyof Config)[]

export function applyLaunchParams(c: Config, search: string): LaunchResult {
  const opts = parseLaunchParams(search)
  const overridden = new Set<keyof Config>()
  let touchedPresetKey = false

  if (opts.difficulty !== undefined) {
    applyPreset(c, opts.difficulty)
    for (const k of presetKeys) overridden.add(k)
    overridden.add('difficulty')
    overridden.add('realistic')
  }
  if (opts.experience !== undefined) {
    applyExperience(c, opts.experience)
    for (const k of Object.keys(experiences[opts.experience].patch) as (keyof Config)[])
      overridden.add(k)
    overridden.add('difficulty')
    overridden.add('realistic')
  }

  const setKey = <K extends keyof Config>(key: K, val: Config[K] | undefined) => {
    if (val === undefined) return
    c[key] = val
    overridden.add(key)
    if ((presetKeys as readonly string[]).includes(key)) touchedPresetKey = true
  }

  setKey('woodSupply', opts.woodSupply)
  setKey('waterSupply', opts.waterSupply)
  setKey('requireMatches', opts.requireMatches)
  setKey('hunger', opts.hunger)
  setKey('peeEnabled', opts.peeEnabled)
  setKey('manualVomit', opts.manualVomit)
  setKey('fartEnabled', opts.fartEnabled)
  setKey('sicknessMode', opts.sicknessMode)
  setKey('immuneSmoke', opts.immuneSmoke)
  setKey('immuneAir', opts.immuneAir)
  setKey('devPanel', opts.devPanel)
  setKey('chopDifficulty', opts.chopDifficulty)
  setKey('chopInjury', opts.chopInjury)
  setKey('scenario', opts.scenario)
  setKey('season', opts.season)

  // Background music via URL defaults to compact audio-only pill unless video=1 / compact=0.
  if (opts.compactPlayer !== undefined) {
    setKey('compactPlayer', opts.compactPlayer)
  } else if (opts.youtube) {
    setKey('compactPlayer', true)
  }

  if (opts.level !== undefined) {
    c.level = opts.level
    Object.assign(c, levels[opts.level].room)
    overridden.add('level')
    for (const k of roomKeys) overridden.add(k)
  }

  if (touchedPresetKey) {
    c.difficulty = matchPreset(c)
    c.realistic = legacyRealistic(c)
    overridden.add('difficulty')
    overridden.add('realistic')
  }

  return { explore: opts.explore, youtube: opts.youtube, overridden }
}

/**
 * Build the config object written to localStorage: keys still held by active
 * URL overrides fall back to `base` so opening a shared link never pollutes
 * the default URL's persisted settings.
 */
export function configToPersist(
  c: Config,
  base: Config,
  overridden: ReadonlySet<keyof Config>,
): Config {
  const out = { ...c }
  if (!overridden.size) return out
  for (const k of overridden) Object.assign(out, { [k]: base[k] })
  out.difficulty = matchPreset(out)
  out.realistic = legacyRealistic(out)
  return out
}
