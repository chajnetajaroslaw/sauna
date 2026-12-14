import '@fontsource-variable/manrope'
import '@fontsource-variable/newsreader'
import './style.css'
import { AdaptiveQuality, graphicsPreset } from './quality'
import {
  createElement,
  HeartPulse,
  Flame,
  Thermometer,
  Droplet,
  Timer,
  Pause,
  Play,
  Settings2,
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
  Music2,
  Leaf,
  Waves,
  Armchair,
  Keyboard,
  ChevronDown,
  X,
  Plus,
  RotateCcw,
  Check,
  Sun,
  Snowflake,
  Flower2,
  Wind,
  TreePine,
  Users,
  EyeOff,
  Headphones,
  LayoutGrid,
  GlassWater,
  ChevronRight,
  SunMoon,
  LogIn,
  Footprints,
  LifeBuoy,
  Speaker,
  GripHorizontal,
  Minimize2,
  Maximize2,
  UtensilsCrossed,
  Square,
  Sparkles,
  Frown,
  Star,
  Pencil,
  ListMusic,
  Beer,
  Mountain,
  Shield,
  Skull,
  Search,
  Terminal,
  Zap,
  type IconNode,
} from 'lucide'
import {
  defaults,
  scoopSizes,
  readConfig,
  dimensions,
  sky,
  smooth,
  Sauna,
  seasons,
  scents,
  type Config,
  type Action,
} from './model'
import { levels } from './levels'
import { GAME_NAME, GAME_TITLE } from './brand'
import { beerBrands } from './beers'
import { cigaretteBrands } from './cigpacks'
import { matchboxBrands } from './matchboxes'
import { speakerFinishes, speakerSpot } from './speaker'
import { scenarios } from './scenarios'
import { clamp } from './model'
import { createView } from './view'
import {
  blend,
  describe,
  ingredient,
  ingredients,
  profile,
  recipeOf,
  shares,
  total,
  type Mix,
} from './infusions'
import { ballSize } from './snowpot'
import {
  applyExperience,
  applyPreset,
  difficultyBlurbs,
  difficultyNames,
  experiences,
  matchExperience,
  matchPreset,
  presetKeys,
  rules,
  sessionKeys,
  type ExperienceId,
} from './difficulty'
import { createDevPanel } from './devpanel'
import {
  PROGRESS_STORE,
  applyRound,
  claimMilestones,
  detrain,
  emptyProgress,
  levels as adaptLevels,
  localDay,
  nextMilestone,
  readProgress,
} from './progress'
import { createBodyHud } from './bodyhud'
import { impairmentChannels, soberChannels } from './impairment'
import { cssScreen } from './postfx'
import { Sound, tracks, youtubeSource } from './audio'
import { Jukebox } from './jukebox'
import {
  YT_STORE,
  forget,
  isFavourite,
  readHistory,
  remember,
  toggleFavourite,
  ytInfo,
  ytKey,
  withTitles,
  ytLabel,
} from './ythistory'
import { applyLaunchParams, configToPersist, type YouTubeLaunch } from './url'
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T
const icon = (i: IconNode, size = 20) =>
  createElement(i, { width: size, height: size, 'stroke-width': 1.65 })
    .outerHTML
const btn = (a: string, html: string, cls = '', title = '') =>
  `<button data-a="${a}" class="${cls}" ${title ? 'title="' + title + '" aria-label="' + title + '"' : ''}>${html}</button>`
const circle = (a: string, i: IconNode, label: string) =>
  btn(a, icon(i), 'round glass', label)
const two = (n: number) => String(Math.floor(n)).padStart(2, '0')
const clock = (hour: number) => two(hour) + ':' + two((hour * 60) % 60)
const time = (n: number) => two(n / 60) + ':' + two(n % 60)
const dropLabels: Record<string, string> = {
  cigarette: 'Snap cig (hold)',
  matches: 'Put matches back',
  beer: 'Throw bottle',
  steak: 'Toss food',
  sausage: 'Toss food',
  log: 'Toss log',
  snowball: 'Return snow',
  basket: 'Return to block',
  water: 'Return water',
}
const store = 'loyly-design-v1'
let data
try {
  data = JSON.parse(localStorage.getItem(store) || '{}')
} catch {}
const baseConfig = readConfig(data)
if (!data || !Object.keys(data).length) applyExperience(baseConfig, 'fun')
const c = { ...baseConfig },
  launch = applyLaunchParams(c, location.search),
  s = new Sauna(),
  sound = new Sound()
s.start(c)
const save = () => {
  try {
    localStorage.setItem(
      store,
      JSON.stringify(configToPersist(c, baseConfig, launch.overridden)),
    )
  } catch {}
}
const view = createView($<HTMLCanvasElement>('room'), c, s, sound, save)
const graphics = new AdaptiveQuality()
// Adaptation progress lives in its own key so resetting it never touches config.
let progress = (() => {
  try {
    return readProgress(localStorage.getItem(PROGRESS_STORE))
  } catch {
    return readProgress(null)
  }
})()
if (c.detraining) detrain(progress, localDay())
let dayBonus = progress.lastPlayedDay !== localDay(),
  progressSavedAt = 0,
  progressDirty = false,
  resetArmed = 0,
  pendingRestart = false,
  lastSweat = 0
const syncAdapt = () => {
  s.adapt = c.progression ? adaptLevels(progress) : { heatA: 0, coldA: 0 }
}
syncAdapt()
const saveProgress = (force = false) => {
  progressDirty = true
  const t = performance.now()
  if (!force && t - progressSavedAt < 5000) return
  progressSavedAt = t
  progressDirty = false
  try {
    localStorage.setItem(PROGRESS_STORE, JSON.stringify(progress))
  } catch {}
}
const flushProgress = () => progressDirty && saveProgress(true)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushProgress()
})
window.addEventListener('beforeunload', flushProgress)
let ytHistory = (() => {
  try {
    return readHistory(localStorage.getItem(YT_STORE))
  } catch {
    return readHistory(null)
  }
})()
const jukebox = new Jukebox()
const saveYt = () => {
  ytHistory = withTitles(ytHistory)
  try {
    localStorage.setItem(YT_STORE, JSON.stringify(ytHistory))
  } catch {}
}
const hud = $('hud'),
  panel = $('panel'),
  video = $('video')
let current = '',
  message = 0,
  hidden = false,
  oldLight = '',
  lastSeason = -1,
  previous = { ...c },
  exploreModal = false,
  lastYtUrl = launch.youtube?.url ?? '',
  pendingYt: YouTubeLaunch | null = null,
  lastConditionHtml = '',
  videoPos: { x: number; y: number } | null = null
const temp = (n: number) =>
  Math.round(c.fahrenheit ? n * 1.8 + 32 : n) + '°' + (c.fahrenheit ? 'F' : 'C')
function toast(t: string) {
  if (!t) return
  $('toast').innerText = t
  $('toast').classList.add('show')
  clearTimeout(message)
  message = window.setTimeout(() => $('toast').classList.remove('show'), 2350)
}
const logo = `<svg viewBox="0 0 42 40" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round"><path d="M10 28C1 18 18 15 11 6M20 28C9 17 30 13 22 2M30 28C22 20 38 16 32 8M3 32Q20 39 38 32"/></svg>`
const toolbar = (key: string, i: IconNode, label: string) =>
  btn(key, icon(i, 23) + '<span>' + label + '</span>', 'tool')
document.title = GAME_TITLE
if ($('loading')) $('loading').textContent = GAME_NAME
hud.innerHTML = `<header>
<div id="brand"><div class="word">${logo}${GAME_NAME}</div><i></i>
${btn('world', '<span id="seasonIcon"></span><span id="season"></span><small>·</small><span id="clock"></span>' + icon(ChevronDown, 14), 'world', 'Time, seasons and weather')}</div>
<div class="stats glass">
${btn('stove', icon(Thermometer, 21) + '<b id="temp"></b>', '', 'Air temperature')}
<i></i>${btn('water', icon(Droplet, 20) + '<b id="humidity"></b>', '', 'Relative humidity')}
<i></i>${btn('timer', icon(Timer, 19) + '<b id="time"></b>', '', 'Session timer')}${btn('pause', icon(Pause, 14), 'pause', 'Pause or resume session')}</div>
<div class="right">${btn('design', icon(LayoutGrid, 17) + '<span>Customize</span>', 'glass customize', 'Customize sauna')}
${circle('devtoggle', Terminal, 'Developer panel · Air Analyzer (F9)')}${circle('mute', Volume2, 'Toggle sauna sound')}${circle('full', Maximize, 'Fullscreen')}${circle('settings', Settings2, 'Settings')}</div>
</header>
<footer><div class="footGroup">
${btn('help', icon(Keyboard, 20) + '<span>Controls</span>', 'side', 'Controls')}${btn('walk', icon(Footprints, 19) + '<span>Explore</span>', 'side', 'Explore on foot')}</div>
<div class="dock glass">${toolbar('stove', Flame, 'Stove')}${toolbar('water', GlassWater, 'Water')}
<button class="main" data-a="primary" id="primary"></button>
${toolbar('aroma', Leaf, 'Aroma')}${toolbar('music', Music2, 'Music')}</div>
<div class="footGroup">${btn('unstuck', icon(LifeBuoy, 19) + '<span>Unstuck</span>', 'side', 'Unstuck (U)')}${btn('seats', icon(Armchair, 21) + '<span id="seat">Seating</span>', 'side', 'Seating')}</div></footer>
<div id="status"></div><div id="condition" hidden class="glass"><div id="bodyRows" class="vRows"></div><div id="condRows"></div><div id="bodyChips" class="vTags"></div><div id="condTags"></div></div><div id="bodyToasts" aria-live="polite"></div>
<section id="stoveInfo" class="glass" hidden aria-label="Stove status">
  <div class="stoveTitle">${icon(Flame, 18)} <span id="stoveName">Wood stove</span> <strong id="fireState"></strong></div>
  <div class="stoveReadings"><div><b id="stoneHeat"></b><small id="reading1Label">Stones</small></div>
  <div><b id="burnTime"></b><small id="burnLabel"></small></div>
  <div><b id="airFlow"></b><small id="reading3Label">Draft</small></div></div>
  <div class="fuelLabel">Birch wood <span id="woodLeft"></span></div>
  <div class="fuelScale">${'<i></i>'.repeat(5)}</div>
  <div id="fireAdvice"></div>
</section>
<section id="bucketInfo" class="glass" hidden aria-label="Bucket infusion"></section>`
const stoveInfo = $('stoveInfo')
const bucketInfo = $('bucketInfo')
const bodyHud = createBodyHud({
  rows: $('bodyRows'),
  chips: $('bodyChips'),
  toasts: $('bodyToasts'),
  sound,
  onceEver: (id) => {
    if (progress.milestones.includes(id)) return false
    progress.milestones.push(id)
    saveProgress()
    return true
  },
})
let tabHeld = false,
  lastHudAt = performance.now() / 1000
const stoveTool = hud.querySelector<HTMLButtonElement>('.tool[data-a=stove]')!
const waterTool = hud.querySelector<HTMLButtonElement>('.tool[data-a=water]')!
let lastBucketInfoSig = ''
function bucketIngredientLabel(id: string) {
  if (id === 'pee') return 'Pee'
  if (id === 'beer') return 'Beer'
  if (id === 'vomit') return 'Vomit'
  return ingredient(id)?.name ?? id
}
function rgbCss(rgb: [number, number, number]) {
  return `rgb(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)})`
}
function bucketOverview() {
  const manual = view.hands.active
  const hovered =
    view.overBucket() ||
    (!manual && waterTool.matches(':hover,:focus-visible') ? 'water' : '')
  const show = !hidden && !current && !!hovered
  bucketInfo.hidden = !show
  if (!show) {
    lastBucketInfoSig = ''
    return false
  }
  const isSnow = hovered === 'snow'
  const pot = s.pot
  const mix: Mix = isSnow ? pot.mix : s.bucketMix
  const vol = Math.round(isSnow ? pot.volume : s.water)
  const cap = isSnow ? pot.capacity : 2000
  const snowMl = isSnow ? Math.round(pot.snow) : 0
  const waterMl = isSnow ? Math.round(pot.water) : vol
  const quickAroma = !isSnow && c.aroma > 0 ? ingredients[c.aroma - 1] : undefined
  const mixList = shares(mix)
  const mixSum = total(mix)
  const sig = [
    hovered,
    vol,
    snowMl,
    waterMl,
    isSnow ? pot.location : '',
    isSnow ? pot.stage : '',
    isSnow ? Math.round(pot.temp) : Math.round(s.concentration * 10),
    isSnow ? 0 : c.dose,
    quickAroma?.id ?? '',
    mixList.map((m) => `${m.id}:${Math.round(m.share * 100)}`).join(','),
  ].join('|')
  if (sig === lastBucketInfoSig) return true
  lastBucketInfoSig = sig

  const prof = profile(mix)
  const recipe = recipeOf(mix)
  const hasPee = (mix.pee || 0) > 1e-4
  const hasVomit = (mix.vomit || 0) > 1e-4
  const isFoul = hasPee || hasVomit || prof.valence < -0.25
  const accentRgb: [number, number, number] =
    mixSum > 1e-4
      ? blend(mix, (i) => i.color, isSnow ? [0.76, 0.89, 1] : [0.42, 0.72, 0.84])
      : quickAroma
        ? quickAroma.color
        : isSnow
          ? [0.76, 0.89, 1]
          : [0.42, 0.72, 0.84]
  const accent = rgbCss(accentRgb)
  bucketInfo.style.setProperty('--mix-accent', accent)
  bucketInfo.classList.toggle('foul', isFoul)
  bucketInfo.classList.toggle('infused', !isFoul && (mixList.length > 0 || !!quickAroma))

  let badge = 'Pure'
  let badgeCls = 'pure'
  if (!vol) {
    badge = 'Empty'
    badgeCls = 'empty'
  } else if (isFoul) {
    badge = isSnow && snowMl > 0 ? 'Yellow snow' : 'Foul mix'
    badgeCls = 'foul'
  } else if (isSnow && pot.stage === 'Boiling') {
    badge = 'Boiling'
    badgeCls = 'warm'
  } else if (mixList.length) {
    badge = recipe ? recipe.name : 'Infused'
    badgeCls = 'infused'
  } else if (quickAroma) {
    badge = quickAroma.name
    badgeCls = 'infused'
  } else {
    badge = isSnow ? pot.stage : 'Pure water'
  }

  const fillPct = Math.min(100, Math.max(0, (vol / cap) * 100))
  let statsHtml = ''
  if (isSnow) {
    const balls = snowMl > 0 ? Math.ceil(pot.snow / ballSize) : 0
    const midVal =
      snowMl > 0 && waterMl > 0
        ? `${snowMl}s · ${waterMl}w`
        : snowMl > 0
          ? `${balls} ball${balls === 1 ? '' : 's'}`
          : vol > 0
            ? temp(pot.temp)
            : '—'
    const midLbl =
      snowMl > 0 && waterMl > 0
        ? 'Snow / melt'
        : snowMl > 0
          ? 'Snowballs'
          : 'Temp'
    const locLbl =
      pot.location === 'stove'
        ? 'Stove'
        : pot.location === 'floor'
          ? 'Floor'
          : 'Porch'
    statsHtml =
      `<div><b>${vol} ml</b><small>of ${cap} ml</small></div>` +
      `<div><b>${midVal}</b><small>${midLbl}</small></div>` +
      `<div><b>${locLbl}</b><small>Place</small></div>`
  } else {
    const strength =
      vol <= 0
        ? '—'
        : mixSum > 1e-4
          ? s.concentration.toFixed(1) + ' /L'
          : quickAroma
            ? 'Panel'
            : 'Pure'
    const ladleAmt = Math.round(Math.min(c.dose, s.water))
    statsHtml =
      `<div><b>${vol} ml</b><small>of ${cap} ml</small></div>` +
      `<div><b>${strength}</b><small>Strength</small></div>` +
      `<div><b>${vol > 0 ? ladleAmt + ' ml' : '—'}</b><small>Ladle</small></div>`
  }

  let mixHtml = ''
  if (mixList.length) {
    const recipeTag = recipe
      ? `<div class="mixRecipe${recipe.clash ? ' clash' : ''}">${icon(Sparkles, 12)}<span>${recipe.name}</span><small>${recipe.clash ? 'Clash' : 'Blend'}</small></div>`
      : ''
    const rows = mixList
      .slice(0, 5)
      .map((item) => {
        const ing = ingredient(item.id)
        const col = ing ? rgbCss(ing.color) : '#d8c8b6'
        const pctShare = Math.max(1, Math.round(item.share * 100))
        const rowCls =
          item.id === 'pee' || item.id === 'vomit' || (ing && ing.valence < -0.25)
            ? ' foul'
            : ''
        return (
          `<div class="mixRow${rowCls}">` +
          `<div class="mixHead"><span class="mixName"><i style="background:${col}"></i>${bucketIngredientLabel(item.id)}</span><b>${pctShare}%</b></div>` +
          `<div class="mixBar"><span style="width:${pctShare}%;background:${col}"></span></div>` +
          `</div>`
        )
      })
      .join('')
    mixHtml = `<div class="mixSection">${recipeTag}<div class="mixList">${rows}</div></div>`
  } else {
    const emptyText = !vol
      ? isSnow
        ? 'Empty · scoop snow beyond the porch'
        : 'Empty · refill at the tap or pour melted snow'
      : isSnow
        ? snowMl > 0
          ? 'Fresh snow · no infusions mixed yet'
          : 'Plain meltwater · no infusions mixed yet'
        : 'Pure water · no infusions mixed yet'
    mixHtml = `<div class="mixEmpty">${emptyText}</div>`
  }

  const panelSplashHtml = quickAroma
    ? `<div class="mixSplash"><i style="background:${rgbCss(quickAroma.color)}"></i><span>+ ${quickAroma.name} auto-splash</span><small>Aroma panel</small></div>`
    : ''

  let advice = ''
  if (isSnow) {
    if (hasPee && snowMl > 0) {
      advice =
        pot.location === 'floor'
          ? 'Pee-infused snow · E to pack yellow snowballs!'
          : 'Pee-infused snow · set on cabin floor to pack yellow snowballs'
    } else if (hasPee && waterMl > 0) {
      advice = 'Pee-infused water · ladle (R), simmer, or pour into bucket'
    } else if (!vol) {
      advice = 'E to pick up · scoop snow outside'
    } else if (pot.location === 'floor' && snowMl > 0) {
      advice = 'E to pack snowball · R to pick up · drip oil to infuse'
    } else if (pot.location === 'stove' && waterMl > 0 && !snowMl) {
      advice = 'Simmering · R to ladle · E to pick up and pour'
    } else if (pot.location === 'stove') {
      advice = 'Melting on stove · drip oil or splash beer to infuse'
    } else {
      advice = 'Bring inside with E · floor for snowballs or stove to melt'
    }
  } else {
    if (hasPee) {
      advice = 'Pee-infused water · steams foul yellow fog on hot stones!'
    } else if (hasVomit) {
      advice = 'Contaminated water · steams sick fumes on hot stones'
    } else if (!vol) {
      advice = 'Use the brass tap or pour melted snow to fill'
    } else if (mixList.length) {
      advice = 'E to scoop · Scroll to adjust ladle size'
    } else {
      advice = 'Drip oils from the shelf into the water, or scoop with E'
    }
  }

  const headIcon = isSnow
    ? snowMl > 0 || !vol
      ? icon(Snowflake, 17)
      : icon(Droplet, 17)
    : icon(GlassWater, 17)
  bucketInfo.innerHTML =
    `<div class="bucketTitle">${headIcon}<span>${isSnow ? 'Snow bucket' : 'Scoop bucket'}</span><strong class="bBadge ${badgeCls}">${badge}</strong></div>` +
    `<div class="bucketReadings">${statsHtml}</div>` +
    `<div class="bucketFillTrack"><i style="width:${fillPct.toFixed(1)}%"></i></div>` +
    mixHtml +
    panelSplashHtml +
    `<div class="bucketAdvice">${advice}</div>`
  return true
}
function stoveOverview(remaining: number, suppress = false) {
  const manual = view.hands.active
  const showTub = view.overTubStove()
  const showSauna =
    !showTub &&
    (view.overStove() || stoveTool.matches(':hover,:focus-visible'))
  stoveInfo.hidden = suppress || hidden || !!current || (!showSauna && !showTub)
  if (stoveInfo.hidden) return
  if (showTub) {
    const tubState = s.tubLit
      ? s.tubFuel < 0.25
        ? 'Dying down'
        : 'Burning'
      : s.tubFuel > 0
        ? 'Ready to light'
        : 'Empty'
    set('stoveName', 'Hot tub stove')
    set('fireState', tubState)
    set('stoneHeat', temp(s.tubWater))
    set('reading1Label', 'Tub water')
    set('burnTime', s.tubFuel ? '~' + time(s.tubFuel * 93) : '—')
    set('burnLabel', s.tubLit ? 'Burn left' : 'Burn time')
    set('airFlow', Math.round(s.tubHeat * 100) + '%')
    set('reading3Label', 'Stove heat')
    const pctFuel = Math.min(100, Math.ceil((s.tubFuel / 3) * 100))
    set('woodLeft', pctFuel + '%')
    const scaled = (s.tubFuel / 3) * 5
    stoveInfo.querySelectorAll('i').forEach((el, i) => {
      el.style.setProperty(
        '--level',
        Math.max(0, Math.min(1, scaled - i)) * 100 + '%',
      )
    })
    const needsMatches =
      c.requireMatches &&
      view.hands.holding !== 'matches' &&
      view.hands.offhand !== 'matches'
    set(
      'fireAdvice',
      manual && !s.tubOpen
        ? 'E · Open the tub stove'
        : manual && s.tubOpen && s.tubLit
          ? 'R · Close the tub stove'
          : s.paused
            ? 'Session paused'
            : !s.tubFuel
              ? view.hands.holding === 'log'
                ? 'Load the tub stove'
                : 'Split or gather birch wood'
              : !s.tubLit
                ? needsMatches
                  ? 'Grab matches from the table or rack'
                  : 'Strike a match to light'
                : s.tubFuel < 0.35
                  ? 'Add a log to keep the tub warm'
                  : s.tubWater >= 35
                    ? 'Warm & ready for a soak'
                    : 'Heating the hot tub water',
    )
    return
  }
  set('stoveName', 'Wood stove')
  set('fireState', s.fireState)
  set('stoneHeat', temp(s.stones))
  set('reading1Label', 'Stones')
  set('burnTime', s.fuel ? '~' + time(remaining) : '—')
  set('burnLabel', s.lit ? 'Burn left' : 'Burn time')
  set('airFlow', Math.round(c.draft * 100) + '%')
  set('reading3Label', 'Draft')
  set('woodLeft', Math.ceil(s.fuel * 20) + '%')
  stoveInfo.querySelectorAll('i').forEach((el, i) => {
    el.style.setProperty(
      '--level',
      Math.max(0, Math.min(1, s.fuel - i)) * 100 + '%',
    )
  })
  const needsMatches =
    manual &&
    c.requireMatches &&
    view.hands.holding !== 'matches' &&
    view.hands.offhand !== 'matches'
  set(
    'fireAdvice',
    manual && !s.hatchOpen
      ? s.lit && view.hands.holding === 'log' && s.fuel <= 4.01
        ? 'E · Quick-add log · R · Open firebox'
        : 'E · Open the firebox door'
      : manual && s.hatchOpen && s.lit
        ? 'R · Close the firebox door'
        : s.paused
          ? 'Session paused'
          : !s.fuel
            ? manual
              ? view.hands.holding === 'log'
                ? 'Load the firebox'
                : 'Wood rack by the entrance'
              : 'Add wood to start'
            : !s.lit
              ? s.woodAge < 1.04
                ? 'Loading firewood…'
                : needsMatches
                  ? 'Grab matches from the log rack'
                  : 'Strike a match to light'
              : s.fuel < 0.25
                ? 'Add a log to keep the fire going'
                : s.stones >= 130
                  ? 'Ready for steam'
                  : s.stones > 100
                    ? 'Warming · Light steam'
                    : 'Heating the stones',
  )
}
const line = (name: string, value: string) =>
  `<div class="line"><span>${name}</span><strong>${value}</strong></div>`
const action = (a: string, name: string, i: IconNode, accent = false) =>
  btn(a, icon(i, 18) + name, accent ? 'wide gold' : 'wide')
const desc = (t: string) => '<p>' + t + '</p>'
const title = (t: string) => '<h3>' + t + '</h3>'
type Key = keyof Config
const range = (
  key: Key,
  label: string,
  from: number,
  to: number,
  step: number,
  unit = '%',
  scale = 100,
) =>
  `<label class="range">${line(label, '<span id="' + key + 'Out">' + format(key, unit, scale) + '</span>')}<input type="range" aria-label="${label}" data-key="${key}" data-unit="${unit}" data-scale="${scale}" min="${from}" max="${to}" step="${step}" value="${c[key]}"></label>`
const format = (key: Key, unit: string, scale: number) =>
  key === 'hour' ? clock(c.hour) : +(Number(c[key]) * scale).toFixed(1) + unit
const sw = (key: Key, label: string) =>
  btn(
    'switch-' + key,
    label + '<span></span>',
    'switch ' + (c[key] ? 'on' : ''),
  )
const choose = (
  key: Key,
  items: string[],
  values = items.map((_, i) => i),
  columns = items.length,
) =>
  `<div class="choices" style="--cols:${columns}">${items.map((text, i) => btn('pick-' + key + '-' + values[i], text, c[key] === values[i] ? 'selected' : '')).join('')}</div>`
const detail = (a: string, name: string, i: IconNode, text: string) =>
  btn(
    a,
    icon(i) +
      '<div>' +
      name +
      '<small>' +
      text +
      '</small></div>' +
      icon(ChevronRight, 16),
    'detail',
  )
function meter(id: string, label: string) {
  return (
    line(label, '<span id="' + id + '"></span>') +
    '<div class="meter"><div id="' +
    id +
    'Bar"></div></div>'
  )
}
function plan() {
  const { w, rear, southLength, door, sx, sz, bx, bz, seats, volume } =
    dimensions(c)
  const sp = speakerSpot(c)
  const at = (x: number, z: number) =>
    `left:${((x + w) / c.width) * 100}%;top:${((2 - z) / c.depth) * 100}%`
  return `<div class="plan" style="aspect-ratio:${c.width / c.depth}">
 <div class="bench west" style="width:${70 / c.width}%"></div>
 ${c.layout ? '<div class="bench north" style="width:' + ((c.width - 2.5) * 100) / c.width + '%;height:' + 70 / c.depth + '%;left:' + 72 / c.width + '%"></div>' : ''}
 ${c.layout === 2 ? '<div class="bench south" style="width:' + (southLength * 100) / c.width + '%;height:' + 70 / c.depth + '%;left:' + 72 / c.width + '%"></div>' : ''}
 <div class="planDoor" style="left:${((door + w) / c.width) * 100}%;width:${100 / c.width}%"></div>
 <div class="furnace ${c.saunaGrate ? 'grated' : ''}" title="${c.saunaGrate ? 'Wood stove with cooking grate' : 'Wood stove'}" style="${at(sx, sz)}">${icon(Flame, 17)}</div>
 <div class="pail" style="${at(bx, bz)}">${icon(Droplet, 12)}</div>
 ${c.speaker ? `<div class="planSpeaker" title="JBL-inspired speaker" style="${at(sp.x, sp.z)}">${icon(Speaker, 11)}</div>` : ''}
 ${seats.map((q, i) => `<button title="${q.height < 0.6 ? 'Lower' : 'Upper'} bench" aria-label="Seat ${i + 1}" class="seat ${q.height < 0.6 ? 'low' : ''} ${i === view.seat ? 'active' : ''}" style="${at(q.x, q.z)}" data-a="sit-${i}">${i + 1}</button>`).join('')}</div>
 <div class="capacity">${icon(Users, 17)} ${seats.length} seats <span>·</span> ${volume.toFixed(1)} m³</div>`
}
const live = (id: string) => '<span id="' + id + '"></span>'
const recipes = [
  { name: 'Menthol Storm', oils: ['eucalyptus', 'menthol', 'menthol'] },
  { name: 'Juniper grove', oils: ['juniper', 'juniper', 'birch'] },
  { name: 'Forest rain', oils: ['pine', 'pine', 'eucalyptus'] },
  { name: 'Midnight sun', oils: ['citrus', 'citrus', 'birch'] },
  { name: 'Dusk', oils: ['lavender', 'lavender', 'pine'] },
]
/** One-line plain-language hint under a control. */
const hint = (t: string) => '<small class="hint">' + t + '</small>'
const swh = (key: Key, label: string, text: string) => sw(key, label) + hint(text)
const rangeh = (
  key: Key,
  label: string,
  from: number,
  to: number,
  text: string,
  step = 0.05,
) => range(key, label, from, to, step) + hint(text)
const openGroups = new Set<string>(['sickness', 'custom'])
let settingsTab = 'all'
let settingsQuery = ''
let designTab = 'all'
let designQuery = ''
const group = (id: string, label: string, ico: IconNode, html: string) =>
  `<details class="group" data-g="${id}"${openGroups.has(id) ? ' open' : ''}><summary>${icon(ico, 17)}<span>${label}</span>${icon(ChevronDown, 15)}</summary><div class="groupBody">${html}</div></details>`
const setItem = (tags: string, html: string) =>
  `<div class="setItem" data-tags="${tags.toLowerCase()}">${html}</div>`
function experienceCards() {
  const active = matchExperience(c)
  const card = (id: ExperienceId, ico: IconNode, cls: string) => {
    const exp = experiences[id]
    return btn(
      'exp-' + id,
      `<div class="expIcon">${icon(ico, 18)}</div><div class="expText"><b>${exp.name}</b><small>${exp.blurb}</small></div>`,
      `expCard ${cls}${active === id ? ' selected' : ''}`,
      exp.blurb,
    )
  }
  return (
    title('Quick experiences') +
    '<div class="expGrid">' +
    card('fun', Flame, 'fun') +
    card('clean', Sparkles, 'clean') +
    card('realistic', Mountain, 'realistic') +
    card('sandbox', Zap, 'sandbox') +
    '</div>'
  )
}
function difficulty(full: boolean) {
  const icons = [Leaf, Flame, Mountain, Skull]
  return (
    title('Difficulty · <span id="diffName">' + difficultyNames[c.difficulty] + '</span>') +
    '<div class="choices presets" style="--cols:4">' +
    [0, 1, 2, 3]
      .map((i) =>
        btn(
          'preset-' + i,
          icon(icons[i], 18) + '<b>' + difficultyNames[i] + '</b>',
          c.difficulty === i ? 'selected' : '',
          difficultyBlurbs[i],
        ),
      )
      .join('') +
    '</div>' +
    desc(
      c.difficulty < 4
        ? difficultyBlurbs[c.difficulty]
        : 'Custom mix. Pick a preset to start from, or fine-tune below.',
    ) +
    (pendingRestart
      ? '<div class="restartNote">' +
        hint('Wood, water and hunger apply to the next session.') +
        action('reset', 'Restart now', RotateCcw, true) +
        '</div>'
      : '') +
    (full
      ? group(
          'custom',
          'Customize',
          Shield,
          title('Resources') +
            choose('woodSupply', ['Endless', 'Stocked pile', 'Split all', 'Stocked · split'], undefined, 2) +
            hint('Stocked: every log burns away; restock from the woodpile outside.') +
            choose('waterSupply', ['Tap water', 'Gather & melt'], undefined, 2) +
            swh('hunger', 'Hunger', 'Cook and eat to stay fed.') +
            swh('requireMatches', 'Require matches', 'Hold matches to light the stoves.') +
            title('Hazards') +
            swh('exposureRisk', 'Cold exposure', 'Long icy swims strain your body.') +
            swh('heatRisk', 'Heat exhaustion', 'Staying far past your limit can make you faint.') +
            swh('fireRisk', 'Cabin fire hazard', 'Open hot fireboxes, overfired stoves and stray lit cigarettes can catch dry cedar. Quick-add (E) is safe for 1 log.') +
            title('Fire intensity') +
            choose('fireIntensity', ['Forgiving', 'Normal', 'Wild']) +
            hint('Forgiving: longer safe window & slow spread. Normal/Wild: faster sparks & unwanted fires from overheating or dropped cigarettes.') +
            swh('airRisk', 'Stale air & coughing', 'Open the vent or door for fresh air.') +
            swh('blackoutRisk', 'Blackouts with stale air', 'Needs stale air to be on.') +
            swh('drownRisk', 'Drowning', 'Diving drunk into a cold shock is dangerous.') +
            swh('fatalRisk', 'Fatal hazards', 'Exposure, fire, heat stroke and more can end a run.'),
        )
      : '')
  )
}
/** Small SVG sparkline of adaptation history. */
function spark() {
  const h = progress.history
  if (h.length < 2) return ''
  const pts = (k: 'h' | 'c') =>
    h
      .map((e, i) => ((i / (h.length - 1)) * 100).toFixed(1) + ',' + (22 - e[k] * 20).toFixed(1))
      .join(' ')
  return `<svg class="spark" viewBox="0 0 100 24" preserveAspectRatio="none"><polyline points="${pts('c')}" class="sc"/><polyline points="${pts('h')}" class="sh"/></svg>`
}
function progressCard() {
  const l = adaptLevels(progress)
  const ring = (v: number, cls: string, label: string) =>
    `<div class="ring ${cls}" style="--v:${(v * 100).toFixed(1)}"><b>${Math.round(v * 100)}%</b><small>${label}</small></div>`
  const armed = performance.now() - resetArmed < 3000
  return (
    title('Body & progress') +
    '<div class="progressCard">' +
    '<div class="rings">' +
    ring(l.heatA, 'heat', 'Heat') +
    ring(l.coldA, 'cold', 'Cold') +
    '<div class="pStats">' +
    line('Rounds', String(progress.rounds)) +
    line('Sauna time', Math.round(progress.saunaMinutes) + ' min') +
    line('Ice dips', String(progress.iceDips)) +
    '</div></div>' +
    spark() +
    (nextMilestone(progress)
      ? '<div class="pNext">Next · ' + nextMilestone(progress) + '</div>'
      : '') +
    '</div>' +
    swh('progression', 'Track rounds & adaptation', 'Each hot-to-cold round slowly makes you hardier.') +
    choose('progressRate', ['Slow', 'Normal', 'Fast'], [0.5, 1, 2]) +
    swh('adaptationFx', 'Adaptation changes the body', 'Off: keep the stats, feel no difference.') +
    swh('detraining', 'Detraining', 'After 10 days away, adaptation slowly fades.') +
    btn(
      'progressreset',
      icon(RotateCcw, 18) +
        (armed
          ? 'Tap again within 3 s to erase ' + progress.rounds + ' rounds'
          : 'Reset adaptation'),
      'wide' + (armed ? ' danger' : ''),
    )
  )
}
function filterSettings() {
  if (current !== 'settings') return
  const q = settingsQuery.trim().toLowerCase()
  const words = q ? q.split(/\s+/).filter(Boolean) : []
  let shown = 0
  for (const cat of panel.querySelectorAll<HTMLElement>('.setCat')) {
    const catId = cat.dataset.cat || ''
    const inTab = words.length > 0 || settingsTab === 'all' || settingsTab === catId
    let catMatches = 0
    for (const item of cat.querySelectorAll<HTMLElement>('.setItem')) {
      const hay = ((item.textContent || '') + ' ' + (item.dataset.tags || '')).toLowerCase()
      const ok = inTab && (!words.length || words.every((w) => hay.includes(w)))
      item.hidden = !ok
      if (ok) {
        catMatches++
        shown++
      }
    }
    for (const grp of cat.querySelectorAll<HTMLDetailsElement>('details.group')) {
      const items = [...grp.querySelectorAll<HTMLElement>('.setItem')]
      if (!items.length) continue
      const any = items.some((i) => !i.hidden)
      grp.hidden = !any
      if (words.length && any) grp.open = true
      else if (!words.length && grp.dataset.g) grp.open = openGroups.has(grp.dataset.g)
    }
    cat.hidden = !inTab || catMatches === 0
  }
  const clearBtn = $('clearSearch')
  if (clearBtn) clearBtn.hidden = !q
  const note = $('setMatchNote')
  if (note) {
    note.hidden = !q
    note.textContent = q ? `${shown} matching section${shown === 1 ? '' : 's'} across all categories` : ''
  }
  const empty = $('setEmpty')
  if (empty) empty.hidden = shown > 0
}
function filterDesign() {
  if (current !== 'design') return
  const q = designQuery.trim().toLowerCase()
  const words = q ? q.split(/\s+/).filter(Boolean) : []
  let shown = 0
  for (const sec of panel.querySelectorAll<HTMLElement>('.cfgSection')) {
    const cat = sec.dataset.cat || ''
    const inTab = words.length > 0 || designTab === 'all' || designTab === cat
    const hay = ((sec.textContent || '') + ' ' + (sec.dataset.tags || '')).toLowerCase()
    const ok = inTab && (!words.length || words.every((w) => hay.includes(w)))
    sec.hidden = !ok
    if (ok) shown++
  }
  const clearBtn = $('clearDesignSearch')
  if (clearBtn) clearBtn.hidden = !q
  const note = $('designMatchNote')
  if (note) {
    note.hidden = !q
    note.textContent = q
      ? `${shown} matching section${shown === 1 ? '' : 's'} across all tabs`
      : ''
  }
  const empty = $('designEmpty')
  if (empty) empty.hidden = shown > 0
}
function contents(kind: string): [string, string] {
  switch (kind) {
    case 'stove':
      return [
        'Wood stove',
        line('Fire', live('lit')) +
          line('Stone temperature', live('stones')) +
          meter('fuel', 'Birch wood') +
          action('wood', 'Add a log', Plus, true) +
          live('ignition') +
          range('draft', 'Chimney draft', 0, 1, 0.01) +
          range('vent', 'Ventilation', 0, 1, 0.01) +
          desc(
            'Open the draft for a hotter, faster burn. Open the vent to release heat and steam.',
          ) +
          title('Session challenge') +
          line('Perfect pours', live('streak')) +
          desc(
            'Pour three successful times with the air between ' +
              temp(65) +
              ' and ' +
              temp(95) +
              ' and stones above ' +
              temp(130) +
              '.',
          ),
      ]
    case 'water':
      return [
        'Water & steam',
        meter('waterlevel', 'Bucket') +
          action('refill', 'Refill bucket', GlassWater) +
          title('Ladle size') +
          choose('dose', scoopSizes.map(ml => ml + ' ml'), scoopSizes) +
          line('Stones', live('stones')) +
          line('Humidity', live('moisture')) +
          action('pour', 'Pour water', Waves, true) +
          desc(
            'The hotter the stones, the faster the water turns to steam. Let them recover between pours.',
          ),
      ]
    case 'aroma':
      return [
        'Aroma',
        desc(
          'Adds a standard splash to every ladle. In Explore, take bottles from the shelf on the log rack and drip them into the bucket to mix your own blend. Each oil tints the water and the rising steam.',
        ) +
          choose(
            'aroma',
            scents.map(
              (t, i) =>
                `<em style="background:${['#c8dbed', '#8dc5b2', '#c9d991', '#ffac54', '#c0abf3', '#6f996c', '#7bdcd9', '#92a8de'][i]}">${icon([Droplet, Wind, Leaf, Sun, Flower2, TreePine, Wind, Leaf][i])}</em>${t}`,
            ),
            undefined,
            2,
          ) +
          title('Blend into the bucket') +
          recipes
            .map((recipe, i) =>
              detail(
                'blend-' + i,
                recipe.name,
                Leaf,
                recipe.oils
                  .map((oil) => oil[0].toUpperCase() + oil.slice(1))
                  .join(' · '),
              ),
            )
            .join('') +
          line('In the bucket', live('blend')) +
          line('In the air', live('infusion')) +
          action('pour', 'Pour water', Waves, true),
      ]
    case 'world':
      return [
        'Outside',
        line(levels[c.level].name, live('outdoor')) +
          choose(
            'season',
            seasons.map(
              (v, i) => icon([Snowflake, Flower2, Sun, Leaf][i], 18) + v,
            ),
            undefined,
            2,
          ) +
          range('hour', 'Time of day', 0, 23.99, 0.01, '', 1) +
          title('Day length') +
          choose('speed', ['Hold', '24 min', '6 min', '2 min'], [0, 1, 4, 12]) +
          sw('annual', 'Change season at midnight') +
          title('Weather') +
          choose(
            'weather',
            ['Seasonal', 'Clear', 'Snow', 'Rain'],
            undefined,
            2,
          ) +
          desc(
            'Seasonal weather follows the landscape. Short winter days give way to long summer evenings.',
          ),
      ]
    case 'settings': {
      const tabs: [string, string][] = [
        ['all', 'All'],
        ['modes', 'Modes'],
        ['sickness', 'Sickness'],
        ['air', 'Air'],
        ['body', 'Body'],
        ['sauna', 'Sauna'],
        ['graphics', 'Visual'],
        ['dev', 'Dev'],
      ]
      const cat = (id: string, html: string) =>
        `<section class="setCat" data-cat="${id}">${html}</section>`
      return [
        'Settings',
        `<div class="setTop">` +
          `<div class="setSearchWrap">${icon(Search, 15)}<input id="settingsSearch" type="search" placeholder="Search settings… (puke, pee, smoke, fire, fps)" aria-label="Search settings" value="${settingsQuery.replace(/"/g, '&quot;')}"><button type="button" id="clearSearch" title="Clear search"${settingsQuery ? '' : ' hidden'}>${icon(X, 14)}</button></div>` +
          `<div class="setTabs">${tabs.map(([id, lbl]) => btn('settab-' + id, lbl, settingsTab === id ? 'selected' : '')).join('')}</div>` +
          `<div id="setMatchNote" class="setMatchNote" hidden></div>` +
          `</div>` +
          cat(
            'modes',
            setItem('peaceful fun relax pure clean realistic survival sandbox chaos absurd fire suffocate die mode preset experience', experienceCards()) +
              setItem('difficulty relaxed normal realistic hardcore preset custom wood water hunger fire air hazard fatal drown', difficulty(true)),
          ) +
          cat(
            'sickness',
            group(
              'sickness',
              'Puking, peeing & immunities',
              Frown,
              setItem(
                'pee peeing bladder urine unzip z gross',
                swh('peeEnabled', 'Bladder & peeing (Z)', 'Drink beer to fill bladder, press Z to unzip. Off hides bladder completely.'),
              ) +
                setItem(
                  'puke vomit manual key k nausea relieve mess dirt gross',
                  swh('manualVomit', 'Manual puke key (K)', 'Press K in Explore to toggle puking. Spawns particles & dirt and relieves nausea.'),
                ) +
                setItem(
                  'fart gas smell cloud green key j cough puke gross',
                  swh('fartEnabled', 'Farting (J)', 'Press J to fart. Adds a subtle green foul haze in the sauna; too many cause coughing & puking.'),
                ) +
                setItem(
                  'sickness nausea cough vomit puke auto bad air mode',
                  title('Sickness & auto-vomit') +
                    choose('sicknessMode', ['Off', 'Cough only', 'Cough + vomit']) +
                    hint('Default: fine in clean air, auto-vomits if cabin air gets very bad.'),
                ) +
                setItem(
                  'sickness sensitivity stomach delicate tough nausea',
                  title('Stomach sensitivity') +
                    choose('sicknessSens', ['Tough', 'Normal', 'Delicate', 'Very']) +
                    hint('How easily foul air, smoke, drink or heat turn your stomach.'),
                ) +
                setItem(
                  'immune cigarette smoke tobacco cough sauna',
                  swh('immuneSmoke', 'Immune to cigarette smoke', 'Smoking indoors never triggers coughing, irritation or nausea.'),
                ) +
                setItem(
                  'immune bad air scents aroma smell foul stale oxygen suffocate',
                  swh('immuneAir', 'Immune to bad air & scents', 'Ignore foul aromas, smoke, and stale-air distress completely.'),
                ) +
                setItem(
                  'vomit stains dirt clean scrub towel ladle fade',
                  swh('vomitCleanup', 'Stains need cleaning', 'Scrub with a towel or rinse with a ladle. Off lets stains fade on their own.'),
                ) +
                setItem(
                  'vomit stomach limit empty refill food beer puke',
                  swh('vomitStomachLimit', 'Stomach limit for puking', 'Puking empties your stomach and stops until it refills over time or with food & beer.'),
                ),
            ),
          ) +
          cat(
            'air',
            group(
              'air',
              'Air, aromas & window',
              Wind,
              setItem(
                'aroma particles sparkles steam tar fx',
                title('Aroma particles') +
                  choose('aromaFx', ['Off', 'Light', 'Full']) +
                  hint('Sparkles, tinted steam bursts and tar wisps.'),
              ) +
                setItem(
                  'realistic fog colour tint haze aroma',
                  swh('aromaRealism', 'Realistic fog colour', 'Oils tint the haze only subtly. Off brings back the old bold tint.'),
                ) +
                setItem(
                  'wood memory timber oil scent linger',
                  swh('woodMemory', 'Let oil scents linger in the timber', 'Timber holds a subtle memory of poured essential oils.'),
                ) +
                setItem(
                  'scorch tar hot stones oils heat response',
                  swh('aromaHeatResponse', 'Oils scorch on hot stones', 'Pour on stones above 170 °C and oils turn into harsh tar.'),
                ) +
                setItem(
                  'window wipe rmb glass fog',
                  swh('rmbWipe', 'Right-click wide window wipe', 'RMB on foggy glass in reach wipes a wide swath. Off keeps zoom on RMB.'),
                ) +
                setItem(
                  'fog regrowth condensation window glass',
                  title('Window fog regrowth') +
                    choose('fogRegrowth', ['Slow', 'Normal', 'Fast']) +
                    hint('How fast wiped glass fogs over again.'),
                ) +
                setItem(
                  'fire spread char burnt wood extinguisher foam hazard',
                  swh('fireSpread', 'Dynamic fire spread & burnt wood', 'Cabin fires spread across floor, benches & walls and char wood until put out with the red extinguisher.'),
                ) +
                setItem(
                  'radar sense scan dirt stains items highlight key t',
                  swh('radarEnabled', 'Radar / Sense mode (T)', 'Press T in Explore to scan and glow dirt stains, active fires & nearby interactive items.'),
                ) +
                setItem(
                  'guide procedure helper exit timing tips ritual breathwork towel recovery',
                  title('Procedure guide & exit helper') +
                    choose('guideLevel', ['Off', 'Subtle', 'Full']) +
                    hint('Subtle shows your next step. Full adds the checklist and tips. Off hides the guide and breathing suggestions.'),
                ) +
                setItem(
                  'breathing minigame qte breathwork calm cold shock key b',
                  swh('breathingGame', 'Breathwork (B)', 'Press B, then hold Space or left mouse. Follow the rings to ease cold shock or nausea.'),
                ),
            ),
          ) +
          cat(
            'body',
            group(
              'body',
              'Body, drink & adaptation',
              Thermometer,
              setItem('body heat smart core skin warmth', swh('bodyModel', 'Smart body heat', 'Core and skin warm and cool separately. Off: the old simple warmth.')) +
                setItem('body speed rate gentle fast', title('Body speed') + choose('bodyRate', ['Gentle', 'Normal', 'Fast'], [0.8, 1, 1.25])) +
                setItem('loyly bite steam pour skin', rangeh('loylyBite', 'Löyly bite', 0, 1.5, 'How hard a fresh pour hits your skin.')) +
                setItem('sweat fatigue dehydration dry', swh('sweatFatigue', 'Sweat fatigue', 'Long sessions dry you out and heat you faster.')) +
                setItem('overheat effects heartbeat red', swh('overheatFx', 'Overheating effects', 'Red edge, heartbeat and slower steps past your limit.')) +
                setItem('afterdrop cold dip cooling', rangeh('afterdrop', 'Afterdrop', 0, 1.5, 'The core keeps cooling for a while after a dip.')) +
                setItem('glow warm rebound cold water', rangeh('glow', 'Glow', 0, 1.5, 'The warm rebound after cold water.')) +
                setItem('cold shock gasp icy water', rangeh('coldShock', 'Cold shock', 0, 1.5, 'The gasp when you jump into cold water.')) +
                setItem('cold strain rate icy water', rangeh('coldRate', 'Cold strain rate', 0.5, 1.5, 'How fast icy water wears you down.')) +
                setItem('wind chill outdoors cooling', swh('windChill', 'Wind chill', 'Wind cools you faster outdoors.')) +
                setItem('wet skin chill evaporating', swh('wetChill', 'Wet skin chill', 'Water on your skin keeps evaporating heat away.')) +
                setItem(
                  'drink drunk alcohol beer strength vision control stumble absorption plunge sober',
                  title('Drink') +
                    rangeh('drunkSeverity', 'Drink strength', 0, 1.5, 'Master scale for every drunk effect.') +
                    rangeh('drunkVision', 'Drunk vision', 0, 1.5, 'Blur, double vision and colour.') +
                    rangeh('drunkControl', 'Drunk control', 0, 1.5, 'Look lag, drift and a wobbly aim.') +
                    rangeh('drunkBody', 'Drunk body', 0, 1.5, 'Flushed skin, weaker shivers, feeling the heat late.') +
                    swh('drunkStumble', 'Stumbles', 'Occasional stumbles, and slips on a wet floor.') +
                    swh('absorptionDelay', 'Delayed absorption', 'A drink hits about 40 s later.') +
                    swh('plungeSobers', 'Cold plunge sobers', 'Off: cold water only clears your head briefly.'),
                ) +
                setItem('progress rounds adaptation heat cold xp detraining reset', progressCard()),
            ),
          ) +
          cat(
            'sauna',
            group(
              'sauna',
              'Sauna, gear & controls',
              Flame,
              setItem('volume sound audio', range('volume', 'Sauna sounds', 0, 1, 0.01)) +
                setItem('look sensitivity mouse aim', range('sensitivity', 'Look sensitivity', 0.3, 1.9, 0.05)) +
                setItem('fahrenheit celsius temperature units', sw('fahrenheit', 'Fahrenheit')) +
                setItem('breathing motion camera bob', sw('motion', 'Breathing motion')) +
                setItem('stove cooking grate ruszt grill steak sausage', sw('saunaGrate', 'Sauna stove cooking grate (ruszt)')) +
                setItem('cigarette pack smoke klubowe marlboro inside sauna', sw('saunaCigarettes', 'Cigarette pack inside sauna')) +
                setItem('beer bottle alcohol inside sauna', sw('saunaBeer', 'Beer inside sauna')) +
                setItem('speaker jbl music bluetooth', sw('speaker', 'JBL-inspired sauna speaker')) +
                setItem('matches light oven stove', sw('requireMatches', 'Require matches in hand to light ovens')) +
                setItem(
                  'ladle loyly steer mouse pour speed',
                  title('Löyly ladle') +
                    sw('ladleSteer', 'Hold left mouse to steer the ladle') +
                    (c.ladleSteer
                      ? range('ladleSens', 'Ladle steering speed', 0.5, 2, 0.05) +
                        range('ladlePourSpeed', 'Manual pour speed', 0.5, 2.5, 0.05)
                      : '') +
                    hint(
                      c.ladleSteer
                        ? 'Click, E or Space pours in one go. Hold LMB near stones to steer; scroll raises/lowers.'
                        : 'Click, E or Space pours in one go. Mouse movement always controls your view.',
                    ),
                ) +
                setItem(
                  'beer brand bottle',
                  title('Beer brand') +
                    choose(
                      'beerBrand',
                      beerBrands.map((b) => b.name),
                    ),
                ) +
                setItem(
                  'cigarette brand pack klubowe',
                  title('Cigarette brand') +
                    choose(
                      'cigaretteBrand',
                      cigaretteBrands.map((b) => b.name),
                    ),
                ) +
                setItem(
                  'matchbox brand matches zapalki gluszec',
                  title('Matchbox') +
                    choose(
                      'matchboxBrand',
                      matchboxBrands.map((b) => b.name),
                    ),
                ) +
                setItem(
                  'chop wood axe difficulty casual skilled master injury cuts blood',
                  title('Wood chopping') +
                    choose('chopDifficulty', ['Casual', 'Skilled', 'Master']) +
                    hint('Casual centres the round and forgives timing. Master brings knots, green oak and a tight power band.') +
                    choose('chopInjury', ['No cuts', 'Cuts', 'Hazardous']) +
                    hint('A bad swing can nick you. Bandage at the outdoor table. Fatal outcomes require fatal risk.') +
                    sw('chopFx', 'Axe hit-stop & camera kick'),
                ),
            ),
          ) +
          cat(
            'graphics',
            group(
              'visual',
              'Visual comfort & HUD',
              EyeOff,
              setItem(
                'visual comfort camera shake sway blur double vision tint vignette',
                hint('Screen effects only. Mechanics stay as set above.') +
                  range('fxShake', 'Camera shake', 0, 1, 0.05) +
                  range('fxSway', 'Sway', 0, 1, 0.05) +
                  range('fxBlur', 'Blur & trails', 0, 1, 0.05) +
                  range('fxDoubleVision', 'Double vision', 0, 1, 0.05) +
                  range('fxTint', 'Colour & vignette', 0, 1, 0.05),
              ) +
                setItem(
                  'hud body status minimal standard detailed hints tab',
                  title('Body status') +
                    choose('hudBody', ['Minimal', 'Standard', 'Detailed']) +
                    hint('Hold Tab in Explore for the full body readout.') +
                    swh('hints', 'Hints', 'Action chips like "Ready to cool" and the warmth tick.'),
                ),
            ) +
              group(
                'perf',
                'Performance & graphics',
                LayoutGrid,
                setItem(
                  'performance quality auto eco balanced high resolution scale steam outside weather fps',
                  sw('autoQuality', 'Auto quality · adapt to frame rate') +
                    (c.autoQuality
                      ? hint(
                          'Currently ' +
                            ['Eco', 'Balanced', 'High'][c.quality] +
                            ' at ' +
                            Math.round(c.renderScale * 100) +
                            '%. Choose a preset to switch to manual settings.',
                        )
                      : '') +
                    choose('quality', ['Eco', 'Balanced', 'High']) +
                    (c.autoQuality
                      ? ''
                      : range('renderScale', 'Resolution scale', 0.5, 1, 0.05) +
                        title('Steam detail') +
                        choose('steamQuality', ['Light', 'Standard', 'Full']) +
                        title('Forest, water & weather') +
                        choose('outsideQuality', ['Light', 'Standard', 'Full'])) +
                    sw('showFPS', 'Show frame rate') +
                    hint('Eco cuts resolution and effects detail. High uses full particles and higher resolution.'),
                ),
              ),
          ) +
          cat(
            'dev',
            group(
              'dev',
              'Developer & session',
              Terminal,
              setItem(
                'dev developer debug panel air analyzer predictions telemetry f9 tools',
                swh(
                  'devPanel',
                  'Developer panel · Air Analyzer (F9)',
                  'Floating debug overlay with live air telemetry, aroma table, predictions & dev tools.',
                ),
              ) +
                setItem(
                  'reset view hide interface new session restart',
                  action('home', 'Reset view', RotateCcw) +
                    action('hide', 'Hide interface', EyeOff) +
                    action('reset', 'New session', Flame) +
                    hint('Tap the scene or press H to bring the interface back. Preferences save automatically.'),
                ),
            ),
          ) +
          `<div id="setEmpty" class="setEmpty" hidden>No settings match that search.</div>`,
      ]
    }
    case 'timer':
      return [
        'Session',
        difficulty(false) +
          progressCard() +
          title('Scenario') +
          choose(
            'scenario',
            scenarios.map((x) => x.name),
          ) +
          desc(
            s.goal?.label ??
              (s.scenario ? 'All goals complete' : 'Explore at your own pace.'),
          ) +
          line('Elapsed', live('elapsed')) +
          line('Perfect pours', live('streak')) +
          action(
            'pause',
            s.paused ? 'Resume session' : 'Pause session',
            s.paused ? Play : Pause,
            true,
          ) +
          action('resetTimer', 'Reset timer', RotateCcw) +
          desc(
            'Pausing freezes heat, water, fuel and weather. Music keeps playing.',
          ),
      ]
    case 'design': {
      const fittingKeys: Key[] = [
        'speaker',
        'saunaGrate',
        'saunaCigarettes',
        'saunaBeer',
        'window',
        'towels',
        'greenery',
        'requireMatches',
      ]
      const activeFittings = fittingKeys.filter((k) => Boolean(c[k])).length
      const fitting = (
        key: Key,
        label: string,
        sub: string,
        i: IconNode,
      ) =>
        btn(
          'switch-' + key,
          `<div class="fitIcon">${icon(i, 17)}</div><div class="fitText"><b>${label}</b><small>${sub}</small></div><div class="fitDot" aria-hidden="true"></div>`,
          'fittingCard ' + (c[key] ? 'on' : ''),
          label + (c[key] ? ' · on' : ' · off'),
        )
      const lampPresets: [string, number][] = [
        ['Amber', 0xff943e],
        ['Rose', 0xff6497],
        ['Glacier', 0x68b4ff],
        ['Forest', 0x61e5b3],
      ]
      const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
      const designTabs: [string, string][] = [
        ['all', 'All'],
        ['gear', 'Gear'],
        ['layout', 'Layout'],
        ['style', 'Style'],
        ['supplies', 'Supplies'],
      ]
      const cfgSection = (
        cat: string,
        tags: string,
        heading: string,
        badge: string,
        body: string,
      ) =>
        `<section class="cfgSection" data-cat="${cat}" data-tags="${tags.toLowerCase()}">` +
        `<div class="cfgHead"><h3>${heading}</h3>${badge ? `<span class="cfgBadge">${badge}</span>` : ''}</div>` +
        body +
        `</section>`
      const activeSpeakerFinish = speakerFinishes[c.speakerColor]?.name.split(' ').pop() ?? ''
      const benchName = ['Straight', 'L-shape', 'U-shape'][c.layout] ?? ''
      const woodName = ['Cedar', 'Aspen', 'Walnut'][c.wood] ?? ''
      return [
        'Sauna configurator',
        '<div class="designPanel">' +
          `<div class="setTop designTop">` +
          `<div class="setSearchWrap">${icon(Search, 15)}<input id="designSearch" type="search" placeholder="Search configurator… (speaker, grate, cedar, light)" aria-label="Search configurator" value="${designQuery.replace(/"/g, '&quot;')}"><button type="button" id="clearDesignSearch" title="Clear search"${designQuery ? '' : ' hidden'}>${icon(X, 14)}</button></div>` +
          `<div class="setTabs" role="tablist">` +
          designTabs
            .map(
              ([id, label]) =>
                `<button type="button" role="tab" data-a="designtab-${id}" class="${designTab === id ? 'selected' : ''}">${label}</button>`,
            )
            .join('') +
          `</div>` +
          `<div id="designMatchNote" class="setMatchNote" hidden></div>` +
          `</div>` +
          cfgSection(
            'gear',
            'fittings gear jbl speaker oven grate ruszt grill cigarettes beer panorama window towels linen birch greenery branches matches',
            'Fittings & gear',
            `${activeFittings} / ${fittingKeys.length} on`,
            '<div class="fittingsGrid">' +
              fitting('speaker', 'JBL Speaker', 'Lower bench', Speaker) +
              fitting('saunaGrate', 'Oven Grate', 'Stove grill', UtensilsCrossed) +
              fitting('saunaCigarettes', 'Cigarettes', 'Rack shelf', Wind) +
              fitting('saunaBeer', 'Beer Inside', 'Indoor rack shelf', Beer) +
              fitting('window', 'Panorama', 'Lakeside glass', Square) +
              fitting('towels', 'Towels', 'Bench & porch linen', LayoutGrid) +
              fitting('greenery', 'Birch', 'Fresh branches', TreePine) +
              fitting('requireMatches', 'Matches', 'Needed for fire', Sparkles) +
              '</div>',
          ) +
          (c.speaker
            ? cfgSection(
                'gear',
                'speaker finish color jbl obsidian teal red sand',
                'Speaker finish',
                activeSpeakerFinish,
                '<div class="choices swatchChoices" style="--cols:4">' +
                  speakerFinishes
                    .map((f, i) =>
                      btn(
                        'pick-speakerColor-' + i,
                        `<span class="swatchDot" style="background:${f.swatch};border-color:${f.accent}"></span><span class="swatchLabel">${f.name.split(' ').pop()}</span>`,
                        'swatchTile' + (c.speakerColor === i ? ' selected' : ''),
                        f.name,
                      ),
                    )
                    .join('') +
                  '</div>',
              )
            : '') +
          cfgSection(
            'layout',
            'location floor plan lake inari pine lodge width depth size room dimensions seats',
            'Location & floor plan',
            `${c.width.toFixed(1)} × ${c.depth.toFixed(1)} m`,
            choose(
              'level',
              levels.map((l) => l.name),
            ) +
              '<div id="floor">' +
              plan() +
              '</div>' +
              chooseSize() +
              '<div class="pairRow">' +
              range('width', 'Width', 3.4, 6.4, 0.1, ' m', 1) +
              range('depth', 'Depth', 3.6, 6, 0.1, ' m', 1) +
              '</div>',
          ) +
          cfgSection(
            'layout',
            'benches layout straight l-shape u-shape seating',
            'Benches',
            benchName,
            choose('layout', ['Straight', 'L-shape', 'U-shape']),
          ) +
          cfgSection(
            'style',
            'timber wood cedar aspen walnut finish walls',
            'Timber finish',
            woodName,
            '<div class="choices woodChoices" style="--cols:3">' +
              ['Cedar', 'Aspen', 'Walnut']
                .map((wName, i) =>
                  btn(
                    'pick-wood-' + i,
                    `<span class="sample s${i}"></span><span class="swatchLabel">${wName}</span>`,
                    'woodTile' + (c.wood === i ? ' selected' : ''),
                  ),
                )
                .join('') +
              '</div>',
          ) +
          cfgSection(
            'style',
            'indoor lights lamp power brightness color amber rose glacier forest custom',
            'Indoor lights',
            `${Math.round(c.lamps * 100)}%`,
            range('lamps', 'Power', 0, 2, 0.01) +
              '<div class="lightRow">' +
              lampPresets
                .map(([name, v]) =>
                  btn(
                    'pick-lampColor-' + v,
                    `<span class="lampSwatch" style="background:${hex(v)}"></span><span class="lampLabel">${name}</span>`,
                    'lampChip' + (c.lampColor === v ? ' selected' : ''),
                    name,
                  ),
                )
                .join('') +
              `<label class="lampCustom" title="Custom light color"><input aria-label="Custom light color" type="color" data-key="lampColor" value="${hex(c.lampColor)}"><span class="lampLabel">Custom</span></label>` +
              '</div>',
          ) +
          cfgSection(
            'supplies',
            'beer brand mocny full loyly lager drinks bottle',
            'Beer brand',
            beerBrands[c.beerBrand]?.name ?? '',
            choose(
              'beerBrand',
              beerBrands.map((b) => b.name),
            ),
          ) +
          cfgSection(
            'supplies',
            'cigarette brand klubowe karelia smoking pack',
            'Cigarette brand',
            cigaretteBrands[c.cigaretteBrand]?.name ?? '',
            choose(
              'cigaretteBrand',
              cigaretteBrands.map((b) => b.name),
            ),
          ) +
          cfgSection(
            'supplies',
            'matchbox matches zapalki gluszec nordic',
            'Matchbox',
            matchboxBrands[c.matchboxBrand]?.name ?? '',
            choose(
              'matchboxBrand',
              matchboxBrands.map((b) => b.name),
            ),
          ) +
          `<div id="designEmpty" class="setEmpty" hidden>No configurator options match that search.</div>` +
          '<div class="designFooter">' +
          action('undo', 'Discard', RotateCcw) +
          action('done', 'Save design', Check, true) +
          '</div>' +
          (c.speaker ? action('music', 'Open Music & YouTube', Music2) : '') +
          '</div>',
      ]
    }
    case 'seats':
      return [
        'Seating',
        plan() +
          desc('Blue seats are on the cooler lower tier. Walk to stand up.') +
          action('nextseat', 'Next seat', Armchair, true) +
          (view.seat >= 0 ? action('stand', 'Stand up', LogIn) : ''),
      ]
    case 'music':
      return [
        'Jukebox',
        '<div class="jukebox">' +
          '<div class="mixHead">' + icon(c.speaker ? Speaker : Headphones, 16) +
          (c.speaker ? 'JBL · Sauna' : 'Headphones') + '<span>' +
          (!video.hidden ? 'YouTube' : sound.track >= 0 ? tracks[sound.track].name : 'Standby') + '</span></div>' +
          range('music', c.distanceVolume && c.speaker ? 'Max volume' : 'Volume', 0, 1, 0.01) +
          (c.speaker ? sw('distanceVolume', 'Fade with distance') : '') +
          '<div class="soundscapes">' + tracks
            .map((t, i) =>
              btn(
                'track-' + i,
                trackArt(i) + `<span>${t.name}</span>`,
                'scTrack' + (sound.track === i ? ' playing' : ''),
                (sound.track === i ? 'Pause ' : 'Play ') + t.name + ' · ' + t.sub,
              ),
            )
            .join('') + '</div>' +
          '<h3 class="ytHead">YouTube</h3>' +
          `<form id="yt"><input placeholder="Song or playlist link" type="url" aria-label="YouTube URL" value="${lastYtUrl.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}" required><button type="button" class="ytSave" data-a="ytsave" title="Save link to favourites" aria-label="Save link to favourites">${icon(Star, 17)}</button><button class="ytStart">${icon(Play, 15)}Play</button></form>` +
          sw('compactPlayer', 'Compact player') +
          (ytHistory.recent.length
            ? '<div class="ytSection"><h3 class="ytHead">Recently played</h3>' +
              btn('ytclear', 'Clear history', 'ytClear') + '</div>' + ytRows('recent')
            : '') +
          (ytHistory.favourites.length
            ? '<h3 class="ytHead">Favourites · ' + ytHistory.favourites.length + '</h3>' + ytRows('favourites')
            : '') +
          (!video.hidden
            ? '<div class="choices" style="--cols:3">' +
              btn(
                'togglecompact',
                c.compactPlayer ? 'Show video' : 'Compact',
                c.compactPlayer ? 'selected' : '',
              ) +
              btn('resetvideo', 'Reset pos') +
              btn('stopvideo', 'Stop') +
              '</div>'
            : '') +
          '</div>' +
          (view.hands.active
            ? action('close', 'Back to Explore', Footprints, true)
            : ''),
      ]
    default:
      return [
        'Controls',
        desc(
          'Press E at the block for the axe. Hold LMB, E or Space and release on gold. Set another round or half on the block and the axe returns automatically. Press Q to gather wood or walk away to put the axe back.',
        ) +
          [
            ['Look around', 'Drag or arrows'],
            ['Zoom in / look closer', 'Hold RMB'],
            ['Walk', 'W A S D'],
            ['Explore / interact', 'E'],
            ['Pass through / open or close door', 'E / Q'],
            ['JBL speaker music (Explore)', 'E on speaker or M'],
            ['Light cigarette / stove', 'Matches or lit stove'],
            ['Smoke inhale / exhale', 'Hold LMB / RMB'],
            ['Drink beer (sip / chug)', 'Tap or hold LMB / E'],
            ['Set beer down / aim placement', 'Tap / hold G'],
            ['Unzip / zip up to pee', 'Z · LMB pee · RMB further'],
            ['Toggle puke (relieves nausea)', 'K'],
            ['Fart (toggleable)', 'J'],
            ['Fight down gag (QTE)', 'Space / LMB / N'],
            ['Radar / Sense mode (dirt & items)', 'T'],
            ['Breathe · hold and release on gold', 'B · Space'],
            ['Fire extinguisher (by cabin door)', 'E grab · Hold LMB spray'],
            ['Developer panel (Air Analyzer)', 'F9'],
            ['Smoke ring / flick ash', 'R or O / F'],
            ['Snap cigarette far', 'Hold Q'],
            ['Toss or return', 'Q'],
            ['Close firebox / spin towel or fan', 'R'],
            ['Dry off with a clean towel', 'Hold H'],
            ['Kneel in Explore', 'C'],
            ['Draw on misted glass', 'Hold & drag'],
            ['Wipe window', 'E or towel'],
            ['Dive / surface in creek', 'E'],
            ['Exit explore', 'X or Esc'],
            ['Light / pour', 'Space'],
            ['Add wood', 'F'],
            ['Refill water', 'R'],
            ['Next seat', 'C'],
            ['Reset view', 'V'],
            ['Unstuck', 'U'],
            ['Hide controls', 'H'],
            ['Pause', 'P'],
            ['Close panel', 'Esc'],
          ]
            .map(([l, r]) => line(l, r))
            .join('') +
          desc(
            'Food is on the outside table: tenderize & season steak with the wooden mallet, or score diagonal cuts on sausage (R takes it straight away). Toss onto either stove grate and flip with E. Pick up a cigarette and light it using matches (on the table or indoor log rack) or a lit stove before smoking.',
          ) +
          desc(
            'E takes you through the cabin door. Q opens or closes it while you aim at it. Scroll over the bucket to choose a scoop size. At the stones, click to pour all or hold LMB to steer (scroll adjusts height and pour speed).',
          ) +
          detail(
            'timer',
            'Scenarios',
            Timer,
            'Free play, Fire & ice or Aufguss',
          ) +
          detail('world', 'Outside', SunMoon, 'Seasons, weather and time') +
          detail(
            'design',
            'Customize',
            LayoutGrid,
            'Room, furniture and lighting',
          ),
      ]
  }
}
function chooseSize() {
  return (
    '<div class="choices" style="--cols:3">' +
    ['Compact', 'Classic', 'Lodge']
      .map((l, i) => btn('size-' + i, l))
      .join('') +
    '</div>'
  )
}
function trackArt(i: number) {
  const hill = ['M0 26 Q20 9 44 24 T106 16', 'M0 34 L32 15 L57 30 L81 18 L106 27', 'M0 12 Q45 38 106 18'][i]
  return `<em class="cover c${i}"><svg viewBox="0 0 106 46" preserveAspectRatio="none" aria-hidden="true">
    <circle cx="${[27, 70, 47][i]}" cy="15" r="8" fill="#fff5c7"/>
    <path d="${hill} V46 H0Z" fill="#251e22" opacity=".32"/>
    <path d="M0 32 Q25 31 52 35 T106 29 V46 H0Z" fill="#172223" opacity=".64"/>
    ${i === 0 ? '<path stroke="#fff5c7" opacity=".75" d="M14 34h25m-19 4h13m-10 4h6"/>' :
      Array.from({length: 10}, (_, j) => `<path fill="#132323" opacity=".72" d="M${j * 11} 39 l6 -${(j * 13 % 15) + (i === 2 ? 11 : 4)} 6 ${(j * 13 % 15) + (i === 2 ? 11 : 4)}Z"/>`).join('')}
  </svg><i>${icon(sound.track === i ? Pause : Play, 13)}</i></em>`
}
function updateSongLabels() {
  for (const el of panel.querySelectorAll<HTMLElement>('.ytLabel')) {
    const name = ytHistory.titles?.[el.dataset.song!]
    if (name) el.textContent = el.title = name
  }
}
function ytRows(list: 'recent' | 'favourites') {
  const tag = list === 'recent' ? 'r' : 'f'
  return (
    '<div class="ytList">' +
    ytHistory[list]
      .map((url, i) => {
        const info = ytInfo(url)
        if (!info) return ''
        const fav = isFavourite(ytHistory, url)
        const thumb =
          info.kind === 'video'
            ? `<img alt="" loading="lazy" src="https://i.ytimg.com/vi/${info.id}/mqdefault.jpg">`
            : icon(ListMusic, 16)
        return (
          '<div class="ytRow">' +
          btn(
            'ytplay-' + tag + '-' + i,
            `<span class="ytThumb">${thumb}</span><span class="ytLabel" data-song="${ytKey(url)}">${ytLabel(url)}</span>${icon(Play, 14)}`,
            'ytPlay',
            'Play ' + ytLabel(url),
          ) +
          (list === 'recent'
            ? btn(
                'ytfav-' + tag + '-' + i,
                icon(Star, 15),
                'ytIcon' + (fav ? ' faved' : ''),
                fav ? 'Remove from favourites' : 'Save to favourites',
              )
            : btn('ytname-f-' + i, icon(Pencil, 14), 'ytIcon', 'Name this favourite')) +
          btn(
            'ytdel-' + tag + '-' + i,
            icon(X, 15),
            'ytIcon',
            list === 'recent' ? 'Delete from history' : 'Remove favourite',
          ) +
          '</div>'
        )
      })
      .join('') +
    '</div>'
  )
}
function renderPanel(keep = false) {
  const scroll = keep ? panel.scrollTop : 0
  panel.hidden = !current
  document.body.classList.toggle('editing', !!current)
  if (!current) {
    panel.innerHTML = ''
    return
  }
  const [name, html] = contents(current)
  panel.innerHTML =
    `<div class="panelHead"><h2>${name}</h2>${btn('close', icon(X, 21), '', 'Close')}</div>` +
    html
  panel.scrollTop = scroll
  if (current === 'music') updateSongLabels()
  if (current === 'settings') {
    const inp = panel.querySelector<HTMLInputElement>('#settingsSearch')
    if (inp) {
      inp.oninput = () => {
        settingsQuery = inp.value
        filterSettings()
      }
    }
    const clr = panel.querySelector<HTMLButtonElement>('#clearSearch')
    if (clr) {
      clr.onclick = () => {
        settingsQuery = ''
        if (inp) {
          inp.value = ''
          inp.focus()
        }
        filterSettings()
      }
    }
    filterSettings()
  }
  if (current === 'design') {
    const inp = panel.querySelector<HTMLInputElement>('#designSearch')
    if (inp) {
      inp.oninput = () => {
        designQuery = inp.value
        filterDesign()
      }
    }
    const clr = panel.querySelector<HTMLButtonElement>('#clearDesignSearch')
    if (clr) {
      clr.onclick = () => {
        designQuery = ''
        if (inp) {
          inp.value = ''
          inp.focus()
        }
        filterDesign()
      }
    }
    filterDesign()
  }
  refresh()
}
function open(kind = '') {
  const wasOpen = !!current
  if (current === 'design' && kind !== 'design') save()
  if (kind === 'design' && current !== 'design') previous = { ...c }
  current = kind
  if (!kind) exploreModal = false
  document.body.classList.toggle('explorePanel', view.hands.active && !!kind)
  for (const el of hud.querySelectorAll('button[data-a]'))
    el.classList.toggle('active', el.getAttribute('data-a') === kind)
  renderPanel()
  if (!kind && wasOpen && view.hands.active) lockExplorePointer()
}
function set(id: string, val: string) {
  const el = $(id)
  if (el && el.textContent !== val) el.textContent = val
}
function refresh() {
  const { weather, outdoor } = sky(c)
  set('season', seasons[c.season])
  set('clock', clock(c.hour))
  set('temp', temp(s.bathing ? s.tubWater : s.outdoors ? outdoor : s.air))
  const vital = (
    cls: string,
    ico: IconNode,
    label: string,
    pctVal: number,
    extra = '',
  ) =>
    `<div class="vRow ${cls}${extra ? ' ' + extra : ''}">${icon(ico, 13)}<span class="vName">${label}</span><div class="vBar"><i style="width:${Math.max(0, Math.min(100, Math.round(pctVal)))}%"></i></div><b class="vPct">${Math.round(pctVal)}%</b></div>`
  const vRows: string[] = []
  const badges: string[] = []
  const meta: string[] = []

  // Warmth, cold, hydration and alcohol live in the persistent body HUD.
  const bodyShown = bodyHud.render(
    s,
    c,
    view.hands.active,
    tabHeld,
    (n: number) => (c.fahrenheit ? (n * 1.8 + 32).toFixed(1) + '°F' : n.toFixed(1) + '°'),
    performance.now() / 1000 - lastHudAt,
  )
  lastHudAt = performance.now() / 1000
  if (view.hands.active) {
    if (c.peeEnabled && (s.bladder > 0.03 || view.peeState().unzipped)) {
      const bPct = s.bladder * 100
      vRows.push(
        vital(
          'vBladder',
          Droplet,
          s.bladder >= 0.9 ? 'Bursting' : 'Bladder',
          bPct,
          s.bladder >= 0.85 ? 'vUrgent' : '',
        ),
      )
    }
    if (s.blood < 0.995 || s.bleed > 0) {
      vRows.push(
        vital(
          'vBlood',
          HeartPulse,
          s.faint > 0 ? 'Fainting' : 'Blood',
          s.blood * 100,
          s.blood < 0.45 ? 'vDanger' : s.bleed > 0 ? 'vUrgent' : '',
        ),
      )
      if (s.bleed > 0)
        badges.push(
          `<span class="vTag vWarn">${s.bandage > 0.15 ? 'Bandaged · keep out of the heat' : s.bandage > 0 ? 'Bandage soaked · re-wrap' : 'Bleeding · bandage at the table'}</span>`,
        )
    }
    if (view.hands.chop.combo > 1 && s.outdoors)
      badges.push(`<span class="vTag">Rhythm x${view.hands.chop.combo}</span>`)
  }
  const sk = view.sickState()
  if (c.sicknessMode > 0 && view.hands.active && (sk.nausea > 0.08 || sk.gag > 0)) {
    vRows.push(
      vital(
        'vSick',
        Frown,
        sk.gag > 0 ? 'Gagging' : sk.nausea >= 0.6 ? 'Heaving' : 'Nauseous',
        sk.nausea * 100,
        sk.gag > 0 || sk.nausea >= 0.85 ? 'vDanger' : '',
      ),
    )
    // Cause and what to do, in a few words.
    const chip: Record<string, string> = {
      smell: 'Foul air · open the door',
      smoke: 'Smoky · open the vent',
      drink: 'Tipsy · step outside',
      heat: 'Overheated · cool off',
      food: 'Bad food · rest outside',
    }
    if (sk.gag > 0)
      badges.push(
        `<span class="vTag vWarn">Gagging · ${c.sicknessMode >= 2 ? 'Space / LMB or door' : 'step out'}</span>`,
      )
    else if (sk.nausea >= 0.3 && chip[sk.cause])
      badges.push(`<span class="vTag vWarn">${chip[sk.cause]}</span>`)
  }
  if (c.sicknessMode > 0 && view.hands.active && sk.irritation > 0.4)
    badges.push(`<span class="vTag vWarn">Coughing · fresh air helps</span>`)
  if (c.airRisk && !s.outdoors) {
    vRows.push(
      vital(
        'vAir',
        Wind,
        'Fresh air',
        s.oxygen * 100,
        s.oxygen < 0.45 ? 'vDanger' : '',
      ),
    )
  }
  if (rules(c).hunger) {
    const { fullness, poison } = s.appetite
    vRows.push(
      vital(
        'vFood',
        UtensilsCrossed,
        fullness < 0.18 ? 'Hungry' : 'Fullness',
        fullness * 100,
        fullness < 0.18 ? 'vDanger' : '',
      ),
    )
    if (poison) badges.push(`<span class="vTag vWarn">Food poisoning · ${Math.ceil(poison)}s</span>`)
  }
  if (c.fatalRisk && s.injury > 0)
    vRows.push(vital('vDanger', Flame, 'Danger', s.injury * 100, 'vDanger'))
  const res: string[] = []
  if (rules(c).finiteWood) res.push('Rack ' + s.rack)
  if (rules(c).gatherWater)
    res.push(
      'Reserve ' +
        Math.floor(s.melted) +
        ' ml' +
        (s.snow > 0 ? ' · Snow ' + Math.ceil(s.snow) + ' ml' : ''),
    )
  if (res.length) meta.push(res.join(' · '))
  const round = bodyHud.meta(s, c, progress)
  if (round && view.hands.active) meta.unshift(round)
  if (tabHeld && view.hands.active && c.bodyModel) meta.push(...bodyHud.drivers(s))
  if (
    !s.outdoors &&
    (s.aromas.steak ||
      s.aromas.sausage ||
      s.aromas.char ||
      s.aromas.smoke ||
      s.aromas.pee ||
      s.aromas.beer) &&
    s.scent > 0.04
  ) {
    const aromaCls = s.aromas.pee
      ? 'vPeeTag'
      : s.aromas.beer
        ? 'vBeerTag'
        : s.aromas.smoke
          ? 'vSmokeTag'
          : ''
    badges.push(
      `<span class="vTag ${aromaCls}">${icon(Leaf, 12)}Aroma · ${describe(s.aromas)}</span>`,
    )
  }
  if (s.fire > 0.15) {
    badges.push(
      `<span class="vTag vWarn">${s.fire > 0.68 ? 'Fire spreading · close stove' : 'Sparks · close stove'}</span>`,
    )
  } else if (c.fireRisk && s.fireboxHazard && s.fireboxFlare > 0.5) {
    badges.push(
      `<span class="vTag vWarn">${c.draft > 0.5 && s.stones >= 260 ? 'Embers rising · close hatch or air intake' : 'Embers rising · close firebox'}</span>`,
    )
  } else if (c.fireRisk && c.fireIntensity >= 1 && s.stoveOverheat > 0.35) {
    badges.push(
      `<span class="vTag vWarn">Stove overheating · lower intake or splash stones</span>`,
    )
  }
  if (s.distress > 0.34) {
    badges.push(`<span class="vTag vWarn">Open the vent or go outside</span>`)
  }
  if (s.scenario) {
    meta.push(s.goal?.label ?? '✓ Scenario complete')
  }
  if (s.outdoors) {
    meta.push(
      (s.diving ? 'Diving' : s.swimming ? 'Creek' : levels[c.level].name) +
        ' · Tub ' +
        temp(s.tubWater) +
        (s.tubLit ? ' ♨' : ''),
    )
  }
  if (view.hands.active) {
    if (s.hat) meta.push('Hat on')
    if (view.hands.logs) meta.push('Wood ' + view.hands.logs + '/4')
  }
  if (c.showFPS) meta.push(Math.round(view.fps) + ' FPS')

  const rowsHtml = vRows.length ? `<div class="vRows">${vRows.join('')}</div>` : ''
  const tagsHtml =
    (badges.length ? `<div class="vTags">${badges.join('')}</div>` : '') +
    (meta.length
      ? `<div class="vMeta">${(tabHeld ? meta.map((m) => '<div>' + m + '</div>') : [meta.join(' · ')]).join('')}</div>`
      : '')
  const condHtml = rowsHtml + '\u0000' + tagsHtml
  $('condition').hidden = !rowsHtml && !tagsHtml && !bodyShown
  if (condHtml !== lastConditionHtml) {
    lastConditionHtml = condHtml
    $('condRows').innerHTML = rowsHtml
    $('condTags').innerHTML = tagsHtml
  }
  set('humidity', Math.round(s.humidity) + '%')
  set('time', time(s.timer))
  if (c.season !== lastSeason) {
    lastSeason = c.season
    $('seasonIcon').innerHTML = icon(
      [Snowflake, Flower2, Sun, Leaf][c.season],
      18,
    )
    if (current === 'world') renderPanel(true)
  }
  const primary = s.lit ? 'pour' : s.fuel > 0 ? 'light' : 'wood'
  if (oldLight !== primary) {
    oldLight = primary
    $('primary').innerHTML =
      icon(primary === 'pour' ? Waves : primary === 'wood' ? Plus : Flame, 23) +
      '<span>' +
      { light: 'Light stove', pour: 'Pour water', wood: 'Add wood' }[primary] +
      '</span><kbd>Space</kbd>'
  }
  $<HTMLButtonElement>('primary').disabled =
    s.paused || (!s.lit && s.woodAge < 1.04)
  set('seat', view.seat < 0 ? 'Seating' : 'Seat ' + (view.seat + 1))
  const remaining = s.burnSeconds(c.draft)
  const showingBucket = bucketOverview()
  stoveOverview(remaining, showingBucket)
  set(
    'status',
    s.paused
      ? 'Paused'
      : s.lit && remaining < 23
        ? view.hands.active
          ? 'Low firewood · Check the rack by the door'
          : 'Low firewood · F to add a log'
        : s.fireState === 'Fire out'
          ? 'Fire out · Add wood'
          : s.water === 0 && !s.loaded
            ? view.hands.active
              ? 'Empty bucket · Use the brass tap'
              : 'Empty bucket · R to refill'
            : '',
  )
  devPanel.render()
  if (!current) return
  set('elapsed', time(s.timer))
  set('lit', s.fireState)
  set('stones', temp(s.stones))
  set('moisture', Math.round(s.humidity) + '%')
  set('streak', s.streak >= 3 ? '✓ ' + s.streak + ' pours' : s.streak + ' / 3')
  set(
    'infusion',
    s.scent > 0.04
      ? (describe(s.aromas) || scents[s.scentId]) +
          ' · ' +
          Math.ceil(s.scent * 100) +
          '%'
      : 'Unscented',
  )
  set(
    'blend',
    describe(s.bucketMix, true)
      ? describe(s.bucketMix, true) +
          ' · ' +
          s.concentration.toFixed(1) +
          ' drops/L'
      : 'Plain water',
  )
  set('fuel', Math.ceil(s.fuel * 20) + '%')
  set('waterlevel', (s.water / 1000).toFixed(2) + ' / 2 L')
  if ($('fuelBar')) $('fuelBar').style.width = s.fuel * 20 + '%'
  if ($('waterlevelBar')) $('waterlevelBar').style.width = s.water * 0.05 + '%'
  const ready = !s.lit && s.fuel > 0 && s.woodAge >= 1.04
  if ($('ignition') && $('ignition').childElementCount !== Number(ready))
    $('ignition').innerHTML = ready ? action('light', 'Light stove', Flame) : ''
  set('outdoor', temp(outdoor) + ' · ' + ['', 'Clear', 'Snow', 'Rain'][weather])
  if (current === 'world') {
    set('hourOut', clock(c.hour))
    const slider = panel.querySelector<HTMLInputElement>('[data-key=hour]')!
    if (document.activeElement !== slider) slider.value = String(c.hour)
  }
}
function act(key: Action) {
  const result = s.act(key, c)
  if (
    ['Kindling lit', 'Birch log added', 'Filling bucket'].includes(result) ||
    (key === 'pour' && result && s.pourAge === 0)
  )
    sound.cue(key, s)
  if (key === 'pause') {
    hud.querySelector('[data-a=pause]')!.innerHTML = icon(
      s.paused ? Play : Pause,
      14,
    )
    if (current === 'timer') renderPanel()
  }
  if (key === 'pour' && s.pourAge === 0) open()
  if (key === 'pour' && s.pourAge === 0 && s.streak === 3)
    toast('Three perfect pours completed')
  else toast(result)
  refresh()
}
const buildKeys = [
  'width',
  'depth',
  'layout',
  'towels',
  'greenery',
  'window',
  'saunaGrate',
  'saunaCigarettes',
  'saunaBeer',
  'beerBrand',
]
function change(key: Key, value: string | boolean) {
  Object.assign(c, {
    [key]: typeof value === 'boolean' ? value : Number(value),
  })
  launch.overridden.delete(key)
  if (key === 'saunaGrate' && !c.saunaGrate) s.grill[0] = null
  if (key === 'peeEnabled' && !c.peeEnabled) {
    view.setUnzipped(false)
    s.bladder = 0
  }
  if (key === 'manualVomit' && !c.manualVomit) {
    view.setManualVomit(false)
  }
  if (key === 'fartEnabled' && !c.fartEnabled) {
    delete s.aromas.fart
  }
  if (key === 'devPanel') {
    devPanel.sync()
    hud.querySelector('[data-a=devtoggle]')?.classList.toggle('active', c.devPanel)
  }
  if (key === 'speaker' || key === 'speakerColor') view.syncSpeaker()
  if (key === 'cigaretteBrand') view.syncCigaretteBrand()
  if (key === 'matchboxBrand') view.syncMatchboxBrand()
  if (key === 'compactPlayer') syncVideoLayout()
  if (key === 'level') {
    Object.assign(c, levels[c.level].room)
    for (const k of ['width', 'depth', 'layout', 'wood'] as const)
      launch.overridden.delete(k)
    view.rebuild()
  }
  if (key === 'scenario') {
    s.scenario = c.scenario
    s.progress = 0
  }
  if (buildKeys.includes(key)) view.rebuild()
  if (key === 'quality') {
    c.autoQuality = false
    Object.assign(c, graphicsPreset(c.quality))
  }
  if (key === 'autoQuality' && c.autoQuality) Object.assign(c, graphicsPreset(1))
  if (key === 'quality' || key === 'renderScale' || key === 'autoQuality') view.resize()
  // Any manual edit of a preset key turns the header to Custom (or back).
  if ((presetKeys as readonly string[]).includes(key)) {
    launch.overridden.delete('difficulty')
    launch.overridden.delete('realistic')
    c.difficulty = matchPreset(c)
    set('diffName', difficultyNames[c.difficulty])
  }
  if ((sessionKeys as readonly string[]).includes(key)) pendingRestart = true
  c.realistic = c.woodSupply === 2 && c.waterSupply === 1
  if (key === 'progression' || key === 'adaptationFx') syncAdapt()
  if (current !== 'design') save()
}
function clampVideoPosition() {
  if (video.hidden || !videoPos) return
  const rect = video.getBoundingClientRect()
  const maxX = Math.max(8, innerWidth - rect.width - 8)
  const maxY = Math.max(8, innerHeight - rect.height - 8)
  videoPos.x = Math.min(maxX, Math.max(8, videoPos.x))
  videoPos.y = Math.min(maxY, Math.max(8, videoPos.y))
  video.style.left = videoPos.x + 'px'
  video.style.top = videoPos.y + 'px'
  video.style.bottom = 'auto'
  video.style.right = 'auto'
}
function resetVideoPosition() {
  videoPos = null
  video.style.left = ''
  video.style.top = ''
  video.style.bottom = ''
  video.style.right = ''
}
function syncVideoLayout() {
  video.classList.toggle('compact', c.compactPlayer)
  const toggleBtn = video.querySelector<HTMLButtonElement>(
    '[data-a=togglecompact]',
  )
  if (toggleBtn) {
    toggleBtn.innerHTML = icon(c.compactPlayer ? Maximize2 : Minimize2, 15)
    const tip = c.compactPlayer
      ? 'Expand video player'
      : 'Compact audio-only mode (hide video)'
    toggleBtn.title = tip
    toggleBtn.setAttribute('aria-label', tip)
  }
  const titleEl = video.querySelector('.videoTitle')
  if (titleEl) {
    titleEl.textContent = pendingYt
      ? pendingYt.kind === 'playlist'
        ? 'Playlist · Click to play'
        : 'Music · Click to play'
      : c.compactPlayer
        ? 'YouTube · Audio'
        : 'YouTube'
  }
  requestAnimationFrame(clampVideoPosition)
}
function ytIframeHtml(src: string) {
  const url = new URL(src)
  url.searchParams.set('enablejsapi', '1')
  url.searchParams.set('origin', location.origin)
  return `<iframe title="YouTube music player" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" src="${url}"></iframe>`
}
function connectJukebox() {
  const raw = lastYtUrl
  ytHistory = remember(ytHistory, raw)
  saveYt()
  jukebox.attach(video.querySelector('iframe')!, (name) => {
    if (ytInfo(raw)?.kind !== 'video' || ytHistory.titles?.[ytKey(raw)]) return
    ytHistory = withTitles(ytHistory, { ...ytHistory.titles, [ytKey(raw)]: name })
    saveYt()
    if (current === 'music') updateSongLabels()
  }, () => toast('Use the YouTube player for volume'))
}
function detachPendingYtListeners() {
  document.removeEventListener('pointerdown', onPendingYtPointer, true)
  document.removeEventListener('keydown', onPendingYtKey, true)
}
function cancelPendingYouTube() {
  pendingYt = null
  video.classList.remove('pending')
  detachPendingYtListeners()
}
function activatePendingYouTube() {
  const yt = pendingYt
  if (!yt) return false
  cancelPendingYouTube()
  sound.play(-1)
  video.hidden = false
  const stage = video.querySelector('.videoStage')
  if (stage) {
    video.querySelector('[data-a=startvideo]')?.remove()
    stage.innerHTML = ytIframeHtml(yt.embedUrl)
    connectJukebox()
    syncVideoLayout()
  } else {
    openYouTubePlayer(yt.embedUrl)
  }
  if (current === 'music') renderPanel(true)
  return true
}
function onPendingYtPointer(e: PointerEvent) {
  if (!pendingYt) return
  const target = e.target as Element | null
  if (target?.closest('[data-a=stopvideo]')) {
    // Wait for the click handler to close #video so the button doesn't shift under the pointer.
    pendingYt = null
    detachPendingYtListeners()
    return
  }
  // Let player bar buttons handle their own click without shifting layout mid-click.
  if (target?.closest('#video button')) return
  activatePendingYouTube()
}
function onPendingYtKey(e: KeyboardEvent) {
  if (!pendingYt) return
  if (
    e.key === 'Escape' ||
    e.key === 'Shift' ||
    e.key === 'Control' ||
    e.key === 'Alt' ||
    e.key === 'Meta'
  )
    return
  activatePendingYouTube()
}
function openPendingYouTube(yt: YouTubeLaunch) {
  pendingYt = yt
  video.hidden = false
  video.classList.add('pending')
  video.innerHTML =
    `<div class="videoBar" title="Drag to move player">` +
    `<span class="videoDrag">${icon(GripHorizontal, 16)}<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span><strong class="videoTitle">Music · Click to play</strong></span>` +
    `<span class="videoActions">` +
    btn('startvideo', icon(Play, 14), '', 'Start background music') +
    btn('togglecompact', icon(Minimize2, 15), '', 'Compact audio-only mode') +
    btn('music', icon(Music2, 15), '', 'Music & speaker settings') +
    btn('stopvideo', icon(X, 15), '', 'Close player') +
    `</span></div>` +
    `<div class="videoStage">${btn('startvideo', icon(Play, 15) + 'Start background music', 'videoStartBtn', 'Start background music')}</div>`
  syncVideoLayout()
  document.addEventListener('pointerdown', onPendingYtPointer, true)
  document.addEventListener('keydown', onPendingYtKey, true)
}
function openYouTubePlayer(src: string) {
  jukebox.stop()
  cancelPendingYouTube()
  sound.play(-1)
  video.hidden = false
  video.innerHTML =
    `<div class="videoBar" title="Drag to move player">` +
    `<span class="videoDrag">${icon(GripHorizontal, 16)}<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span><strong class="videoTitle">YouTube</strong></span>` +
    `<span class="videoActions">` +
    btn('togglecompact', icon(Minimize2, 15), '', 'Compact audio-only mode') +
    btn('music', icon(Music2, 15), '', 'Music & speaker settings') +
    btn('stopvideo', icon(X, 15), '', 'Close player') +
    `</span></div>` +
    `<div class="videoStage">${ytIframeHtml(src)}</div>`
  connectJukebox()
  syncVideoLayout()
}
let videoDrag:
  | { id: number; dx: number; dy: number }
  | null = null
video.addEventListener('pointerdown', (e) => {
  const target = e.target as Element
  if (target.closest('button')) return
  if (!target.closest('.videoBar')) return
  const rect = video.getBoundingClientRect()
  videoPos = { x: rect.left, y: rect.top }
  videoDrag = { id: e.pointerId, dx: e.clientX - rect.left, dy: e.clientY - rect.top }
  video.classList.add('dragging')
  video.setPointerCapture(e.pointerId)
  clampVideoPosition()
  e.preventDefault()
})
video.addEventListener('pointermove', (e) => {
  if (!videoDrag || e.pointerId !== videoDrag.id) return
  videoPos = { x: e.clientX - videoDrag.dx, y: e.clientY - videoDrag.dy }
  clampVideoPosition()
})
const endVideoDrag = (e: PointerEvent) => {
  if (!videoDrag || e.pointerId !== videoDrag.id) return
  videoDrag = null
  video.classList.remove('dragging')
}
video.addEventListener('pointerup', endVideoDrag)
video.addEventListener('pointercancel', endVideoDrag)
window.addEventListener('resize', clampVideoPosition)
panel.oninput = (e) => {
  const el = e.target as HTMLInputElement,
    key = el.dataset.key as Key
  if (!key) return
  if (key === 'lampColor') {
    change(key, String(parseInt(el.value.slice(1), 16)))
    panel
      .querySelectorAll('[data-a^=pick-lampColor]')
      .forEach((button) => button.classList.remove('selected'))
    return
  }
  change(key, el.value)
  set(key + 'Out', format(key, el.dataset.unit || '', Number(el.dataset.scale)))
  if ($('floor')) $('floor').innerHTML = plan()
}
function playYouTube(raw: string) {
  const src = youtubeSource(raw)
  if (!src) {
    toast('Enter a YouTube video or playlist link')
    return
  }
  lastYtUrl = raw
  openYouTubePlayer(src)
  open()
  toast(
    c.compactPlayer
      ? 'YouTube playing in compact audio mode'
      : 'YouTube playing · Drag bar to move',
  )
}
// Remember which settings groups are open across re-renders.
panel.addEventListener(
  'toggle',
  (e) => {
    const d = e.target as HTMLDetailsElement
    if (!d.dataset?.g) return
    if (d.open) openGroups.add(d.dataset.g)
    else openGroups.delete(d.dataset.g)
  },
  true,
)
panel.onsubmit = (e) => {
  e.preventDefault()
  playYouTube(panel.querySelector<HTMLInputElement>('input[type=url]')!.value)
}
function handle(a: string) {
  const [op, key, n] = a.split('-')
  if (op === 'blend') {
    if (s.paused || !s.water)
      return toast(
        s.paused ? 'Resume the session first' : 'Fill the bucket first',
      )
    const recipe = recipes[Number(key)]
    recipe.oils.forEach((id, i) => {
      s.dose(id)
      sound.tone(748 + i * 186, 0.15, 0.043, 0.15 * i, false, 0.01, 456)
    })
    toast(recipe.name + ' · 3 drops')
    refresh()
    return
  }
  if (op === 'devtoggle') {
    change('devPanel', !c.devPanel)
    hud.querySelector('[data-a=devtoggle]')?.classList.toggle('active', c.devPanel)
    if (current === 'settings') renderPanel(true)
    toast(c.devPanel ? 'DEV panel · Air Analyzer on (F9)' : 'DEV panel closed')
    return
  }
  if (op === 'settab') {
    settingsTab = key || 'all'
    for (const b of panel.querySelectorAll<HTMLButtonElement>('.setTabs button')) {
      b.classList.toggle('selected', b.dataset.a === 'settab-' + settingsTab)
    }
    if (settingsTab !== 'all' && openGroups.size >= 0) {
      // Auto-open groups inside the selected tab so the player sees options immediately.
      for (const grp of panel.querySelectorAll<HTMLDetailsElement>(
        `.setCat[data-cat="${settingsTab}"] details.group`,
      )) {
        if (grp.dataset.g) openGroups.add(grp.dataset.g)
      }
    }
    filterSettings()
    return
  }
  if (op === 'designtab') {
    designTab = key || 'all'
    for (const b of panel.querySelectorAll<HTMLButtonElement>('.setTabs button')) {
      b.classList.toggle('selected', b.dataset.a === 'designtab-' + designTab)
    }
    filterDesign()
    return
  }
  if (op === 'exp') {
    const id = key as ExperienceId
    if (!(id in experiences)) return
    const { needsNewSession, rebuild, preset } = applyExperience(c, id)
    for (const k of Object.keys(preset.patch) as Key[]) launch.overridden.delete(k)
    launch.overridden.delete('difficulty')
    launch.overridden.delete('realistic')
    if (!c.peeEnabled) {
      view.setUnzipped(false)
      s.bladder = 0
    }
    if (!c.manualVomit) view.setManualVomit(false)
    if (!c.fartEnabled) delete s.aromas.fart
    if (!c.saunaGrate) s.grill[0] = null
    if (rebuild) view.rebuild()
    if (needsNewSession) pendingRestart = true
    save()
    renderPanel(true)
    toast(preset.name + ' · ' + preset.blurb)
    return
  }
  if (op === 'preset') {
    const p = Number(key) as 0 | 1 | 2 | 3
    if (!(p >= 0 && p <= 3)) return
    const wasPeaceful = c.peaceful
    const { needsNewSession } = applyPreset(c, p)
    if (wasPeaceful) view.rebuild()
    for (const k of presetKeys) launch.overridden.delete(k)
    launch.overridden.delete('difficulty')
    launch.overridden.delete('realistic')
    if (needsNewSession) pendingRestart = true
    save()
    renderPanel(true)
    toast(difficultyNames[p] + ' · ' + difficultyBlurbs[p].split('.')[0])
    return
  }
  if (op === 'progressreset') {
    if (performance.now() - resetArmed > 3000) {
      resetArmed = performance.now()
      renderPanel(true)
      setTimeout(() => current && renderPanel(true), 3050)
      return
    }
    resetArmed = 0
    progress = emptyProgress()
    saveProgress(true)
    syncAdapt()
    renderPanel(true)
    toast('Adaptation reset')
    return
  }
  if (op === 'unstuck') {
    view.keys.clear()
    view.stick.x = view.stick.z = 0
    view.home()
    open()
    refresh()
    toast('Back on clear floor')
    return
  }
  if (op === 'stand') {
    view.sit(-1)
    open()
    return
  }
  if (op === 'walk') return explore(true)
  if (op === 'primary') return act(oldLight as Action)
  if (['light', 'pour', 'refill', 'wood', 'pause', 'resetTimer'].includes(op))
    return act(op as Action)
  if (op === 'pick' || op === 'switch') {
    change(key as Key, op === 'pick' ? n : !c[key as Key])
    renderPanel(true)
    return
  }
  if (op === 'startvideo') {
    activatePendingYouTube()
    return
  }
  if (op === 'togglecompact') {
    c.compactPlayer = !c.compactPlayer
    launch.overridden.delete('compactPlayer')
    save()
    if (pendingYt) activatePendingYouTube()
    else syncVideoLayout()
    if (current === 'music') renderPanel(true)
    toast(c.compactPlayer ? 'Compact audio-only mode' : 'Video player expanded')
    return
  }
  if (op === 'resetvideo') {
    resetVideoPosition()
    toast('Player position reset')
    return
  }
  if (op === 'ytclear') {
    ytHistory.recent = []
    if (video.hidden) lastYtUrl = ''
    saveYt()
    renderPanel(true)
    return
  }
  if (op === 'ytname') {
    const raw = ytHistory.favourites[+n]
    if (!raw) return
    const label = panel.querySelector<HTMLElement>(`[data-a="ytplay-f-${n}"] .ytLabel`)!
    const edit = document.createElement('input')
    edit.className = 'ytEdit'
    edit.maxLength = 100
    edit.value = ytHistory.titles?.[ytKey(raw)] ?? ''
    edit.placeholder = 'Name this favourite'
    edit.setAttribute('aria-label', 'Favourite name')
    label.closest('button')!.replaceWith(edit)
    edit.focus()
    edit.select()
    edit.onkeydown = (e) => {
      e.stopPropagation()
      if (e.key === 'Escape') { edit.onblur = null; renderPanel(true) }
      if (e.key === 'Enter') edit.blur()
    }
    edit.onblur = () => {
      ytHistory = withTitles(ytHistory, { ...ytHistory.titles, [ytKey(raw)]: edit.value })
      saveYt()
      if (current === 'music') renderPanel(true)
    }
    return
  }
  if (op === 'ytsave') {
    const url = panel.querySelector<HTMLInputElement>('#yt input')!.value.trim()
    if (!ytInfo(url)) return toast('Paste a YouTube video or playlist link first')
    if (isFavourite(ytHistory, url)) return toast('Already in favourites')
    ytHistory = toggleFavourite(ytHistory, url)
    saveYt()
    renderPanel(true)
    return
  }
  if (op === 'ytplay' || op === 'ytfav' || op === 'ytdel') {
    const list = key === 'f' ? 'favourites' : 'recent'
    const url = ytHistory[list][+n]
    if (!url) return
    if (op === 'ytplay') return playYouTube(url)
    if (op === 'ytfav') {
      ytHistory = toggleFavourite(ytHistory, url)
      toast(isFavourite(ytHistory, url) ? 'Saved to favourites' : 'Removed from favourites')
    } else {
      ytHistory = forget(ytHistory, list, +n)
      toast(list === 'recent' ? 'Removed from history' : 'Favourite removed')
    }
    saveYt()
    renderPanel(true)
    return
  }
  if (op === 'track' || op === 'stopvideo') {
    jukebox.stop()
    cancelPendingYouTube()
    video.hidden = true
    video.innerHTML = ''
    if (op === 'track') {
      sound.play(sound.track === +key ? -1 : +key)
      renderPanel(true)
    } else if (current === 'music') {
      renderPanel(true)
    }
    return
  }
  if (op === 'size') {
    const [width, depth, layout] = [
      [3.4, 3.6, 0],
      [4.4, 4, 1],
      [6.4, 6, 2],
    ][+key]
    Object.assign(c, { width, depth, layout })
    view.rebuild()
    renderPanel(true)
    return
  }
  if (op === 'sit' || op === 'nextseat') {
    view.sit(op === 'sit' ? +key : view.seat + 1)
    open()
    return
  }
  if (op === 'home') {
    view.home()
    open()
    return
  }
  if (op === 'mute') {
    sound.muted = !sound.muted
    hud.querySelector('[data-a=mute]')!.innerHTML = icon(
      sound.muted ? VolumeX : Volume2,
    )
    toast(sound.muted ? 'Sauna audio muted' : 'Sound on')
    return
  }
  if (op === 'full') {
    void (
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen?.()
    )?.catch(() => toast('Fullscreen unavailable'))
    return
  }
  if (op === 'hide') {
    hidden = !hidden
    hud.hidden = hidden
    open()
    return
  }
  if (op === 'reset') {
    pendingRestart = false
    dayBonus = progress.lastPlayedDay !== localDay()
    lastSweat = 0
    s.start(c)
    view.reset()
    $('result').hidden = true
    view.keys.clear()
    hud.querySelector('[data-a=pause]')!.innerHTML = icon(Pause, 14)
    view.home()
    open()
    toast('New session')
    return
  }
  if (op === 'undo') {
    Object.assign(c, previous)
    view.syncSpeaker()
    view.rebuild()
    open()
    toast('Edits discarded')
    return
  }
  if (op === 'done') {
    open()
    toast('Design saved')
    return
  }
  open(op === 'close' || op === current ? '' : op)
}
document.addEventListener(
  'fullscreenchange',
  () =>
    (hud.querySelector('[data-a=full]')!.innerHTML = icon(
      document.fullscreenElement ? Minimize : Maximize,
    )),
)
document.addEventListener('pointerdown', () => sound.start())
document.addEventListener('click', (e) => {
  const target = (e.target as Element).closest<HTMLButtonElement>('[data-a]')
  if (target) {
    sound.start()
    handle(target.dataset.a!)
    target.blur()
  }
})
let smokeKeyDown = false,
  smokeKeyAt = 0,
  gagSpaceConsumed = false,
  beerKeyDown = false,
  beerKeyAt = 0,
  beerOffKeyDown = false,
  beerOffKeyAt = 0,
  spillKeyDown = false,
  doorHoldDown = false,
  doorHoldConsumed = false,
  doorHoldStart = 0,
  doorHoldTimer = 0
const DOOR_HOLD_MS = 360
function cancelDoorHold() {
  clearTimeout(doorHoldTimer)
  doorHoldDown = false
  doorHoldConsumed = false
  if ($('doorHoldHud')) $('doorHoldHud').hidden = true
}
function startDoorHold() {
  cancelDoorHold()
  doorHoldDown = true
  doorHoldConsumed = false
  doorHoldStart = performance.now()
  doorHoldTimer = window.setTimeout(() => {
    if (!doorHoldDown) return
    doorHoldConsumed = true
    doorHoldDown = false
    if ($('doorHoldHud')) $('doorHoldHud').hidden = true
    view.hands.openDoor()
  }, DOOR_HOLD_MS)
}
function releaseDoorHold() {
  if (!doorHoldDown) return
  const consumed = doorHoldConsumed
  cancelDoorHold()
  if (!consumed) view.hands.quickDoor()
}
function openMusicInExplore() {
  if (view.hands.active) {
    view.setUnzipped(false)
    exploreModal = true
    view.keys.clear()
    view.stick.x = view.stick.z = 0
    if (document.pointerLockElement) document.exitPointerLock()
  }
  open('music')
}
function quickToggleMusic() {
  if (pendingYt) {
    activatePendingYouTube()
    toast('YouTube playing')
    return
  }
  if (!video.hidden) {
    handle('stopvideo')
    toast('YouTube stopped')
    return
  }
  if (sound.track >= 0) {
    sound.play(-1)
    toast('Music paused')
  } else {
    sound.play(0)
    toast('Playing · ' + tracks[0].name)
  }
  if (current === 'music') renderPanel(true)
}
document.addEventListener('keydown', (e) => {
  if (s.death) {
    if (e.code === 'Enter') handle('reset')
    return
  }
  if (e.code === 'Tab' && view.hands.active && !current) {
    e.preventDefault()
    tabHeld = true
    return
  }
  if (e.code === 'Escape') {
    if (view.breathState().active) {
      view.stopBreathing()
      toast('Breathing paused')
      return
    }
    if (view.hands.placingBeer) return view.hands.cancelPlacement()
    if (current) {
      open()
      return
    }
    if (view.hands.active) {
      explore(false)
      return
    }
    if (hidden) handle('hide')
    else open()
    return
  }
  if (
    e.target instanceof HTMLInputElement ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey
  )
    return
  if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
  if (e.code === 'F9' && !e.repeat) {
    e.preventDefault()
    change('devPanel', !c.devPanel)
    if (current === 'settings') renderPanel(true)
    toast(c.devPanel ? 'DEV panel · Air Analyzer on (F9)' : 'DEV panel closed')
    return
  }
  if (e.code === 'KeyU' && !e.repeat) return handle('unstuck')
  if (view.hands.active && current) {
    if (e.code === 'KeyM' && !e.repeat) {
      e.preventDefault()
      open()
    }
    return
  }
  view.keys.add(e.code)
  if (e.repeat) return
  if (view.hands.active) {
    if (e.code === 'Space' && view.sickState().qte.active) {
      e.preventDefault()
      sound.start()
      gagSpaceConsumed = true
      view.fightGag()
      return
    }
    if (view.breathState().active && (e.code === 'Space' || e.code === 'KeyB')) {
      e.preventDefault()
      sound.start()
      if (e.code === 'KeyB') {
        view.stopBreathing()
        toast('Breathing session ended')
      } else {
        view.breathDown()
      }
      return
    }
    if (
      [
        'KeyE',
        'Space',
        'KeyQ',
        'KeyR',
        'KeyH',
        'KeyO',
        'KeyF',
        'KeyG',
        'KeyC',
        'KeyZ',
        'KeyK',
        'KeyJ',
        'KeyB',
        'KeyT',
        'KeyN',
        'KeyP',
        'KeyV',
        'KeyX',
        'KeyM',
      ].includes(e.code)
    ) {
      e.preventDefault()
      sound.start()
      if (e.code === 'KeyM') {
        openMusicInExplore()
        return
      }
      if (e.code === 'KeyE' || e.code === 'Space') {
        if (view.hands.aimingClosedDoor()) {
          view.hands.quickDoor()
        } else if (
          view.hands.holding === 'cigarette' &&
          !view.hands.aimingWorld()
        ) {
          smokeKeyDown = true
          smokeKeyAt = performance.now()
          view.hands.smokeInhale(true)
        } else if (
          view.hands.holding === 'beer' &&
          !view.hands.aimingWorld()
        ) {
          beerKeyDown = true
          beerKeyAt = performance.now()
          view.hands.beerDrink(true, 'right')
        } else view.hands.use(e.code)
      }
      if (e.code === 'KeyC') view.kneel()
      if (e.code === 'KeyH') view.hands.holdDry(true)
      if (e.code === 'KeyR') {
        if (view.hands.altLabel() === 'Spill beer') {
          spillKeyDown = true
          view.hands.beerSpill(true)
        } else if (!view.hands.holdAir('spin', true)) view.hands.alternate()
      }
      if (e.code === 'KeyO') view.hands.smokeRing()
      if (e.code === 'KeyG') view.hands.beginPlacement()
      if (e.code === 'KeyF') {
        if (view.hands.offhand === 'beer') {
          beerOffKeyDown = true
          beerOffKeyAt = performance.now()
          view.hands.beerDrink(true, 'left')
        } else if (view.hands.offhand) view.hands.useOffhand()
        else view.hands.smokeFlickAsh()
      }
      if (e.code === 'KeyQ') {
        if (view.peeState().unzipped) {
          view.setUnzipped(false)
          toast('Zipped up')
        } else if (!view.hands.toggleAimedDoor()) view.hands.startThrow()
      }
      if (e.code === 'KeyZ' && c.peeEnabled) {
        const res = view.toggleUnzip()
        if (res === 'unzipped')
          toast('Unzipped · LMB pee · RMB push further · Z zip up')
        else if (res === 'zipped') toast('Zipped up')
        else if (res === 'empty') toast('Bladder empty · Drink a beer first')
        else if (res === 'blocked' && s.diving) toast('Surface first to unzip')
      }
      if (e.code === 'KeyK') toggleManualPuke()
      if (e.code === 'KeyJ') triggerFart()
      if (e.code === 'KeyN') view.fightGag()
      if (e.code === 'KeyT') {
        if (!c.radarEnabled) {
          toast('Radar mode is disabled in Settings')
        } else {
          const on = view.toggleRadar()
          toast(on ? 'Radar / Sense ON · scanning dirt & items (T)' : 'Radar / Sense off')
        }
      }
      if (e.code === 'KeyB') {
        if (!c.breathingGame) {
          toast('Breathing minigame is disabled in Settings')
        } else if (view.breathState().active) {
          view.stopBreathing()
        } else {
          view.startBreathing()
        }
      }
      if (e.code === 'KeyP') act('pause')
      if (e.code === 'KeyV') view.home()
      if (e.code === 'KeyX') explore(false)
    }
    return
  }
  if (e.code === 'KeyE') {
    explore(true)
    return
  }
  if (e.code === 'KeyJ' && c.fartEnabled) {
    triggerFart()
    return
  }
  const action: Record<string, string> = {
    Space: 'primary',
    KeyP: 'pause',
    KeyF: 'wood',
    KeyR: 'refill',
    KeyC: 'nextseat',
    KeyV: 'home',
    KeyH: 'hide',
  }
  if (action[e.code]) {
    e.preventDefault()
    sound.start()
    handle(action[e.code])
  }
})
document.addEventListener('keyup', (e) => {
  view.keys.delete(e.code)
  if (e.code === 'KeyH') view.hands.holdDry(false)
  if (e.code === 'KeyR') view.hands.holdAir('spin', false)
  if (e.code === 'Space' && gagSpaceConsumed) {
    gagSpaceConsumed = false
    return
  }
  if (e.code === 'Space' && view.breathState().active) {
    view.breathUp()
    return
  }
  if (e.code === 'KeyG') view.hands.finishPlacement()
  if (e.code === 'KeyE' || e.code === 'Space') view.hands.chop.keyUp(e.code)
  if (e.code === 'Tab') tabHeld = false
  if ((e.code === 'KeyE' || e.code === 'Space') && smokeKeyDown) {
    smokeKeyDown = false
    view.hands.smokeInhale(false)
    if (performance.now() - smokeKeyAt < 170) view.hands.use()
  }
  if ((e.code === 'KeyE' || e.code === 'Space') && beerKeyDown) {
    beerKeyDown = false
    view.hands.beerDrink(false, 'right')
    if (performance.now() - beerKeyAt < 180) view.hands.beerQuickDrink('right')
  }
  if (e.code === 'KeyF' && beerOffKeyDown) {
    beerOffKeyDown = false
    view.hands.beerDrink(false, 'left')
    if (performance.now() - beerOffKeyAt < 180) view.hands.beerQuickDrink('left')
  }
  if (e.code === 'KeyQ') view.hands.releaseThrow()
  if (e.code === 'KeyR' && spillKeyDown) {
    spillKeyDown = false
    view.hands.beerSpill(false)
  }
})
/** Per-frame body bookkeeping: events → sounds, toasts, XP and stats. */
let impactAt = -10
function bodyFrame(dt: number) {
  bodyHud.tick(dt, s, c)
  if (!s.paused && c.progression && c.bodyModel) {
    const sweat = s.body.sweatL
    if (sweat > lastSweat) progress.totalSweatL += sweat - lastSweat
    lastSweat = sweat
    if (!s.outdoors && s.air >= 50) progress.saunaMinutes += dt / 60
    saveProgress()
  }
  for (const ev of s.events.splice(0)) {
    if (ev.kind === 'shock') impactAt = s.time
    if (ev.kind === 'wave') bodyHud.wave(ev.value, c)
    else if (ev.kind === 'slip') bodyHud.toast('Slipped on the wet floor', 'warn')
    else if (ev.kind === 'scorch' && c.guideLevel > 0) {
      const msg =
        c.guideLevel >= 2
          ? `Oil scorched into tar (${Math.round(ev.temp)}°C) · Cool stones with plain water, lower draft, or use snow`
          : `Oil scorched into tar (${Math.round(ev.temp)}°C) · Cool stones below 220°C`
      toast(msg)
    }
    else if (ev.kind === 'iceDip' && c.progression) {
      progress.iceDips++
      for (const m of claimMilestones(progress)) bodyHud.toast(m, 'gold')
      saveProgress()
    } else if (ev.kind === 'round' && c.progression) {
      const before = adaptLevels(progress)
      const xp = applyRound(progress, ev.round, ev.index, dayBonus, c.progressRate, localDay())
      const after = adaptLevels(progress)
      syncAdapt()
      bodyHud.toast(
        'Round ' + (ev.index + 1) + ' complete · +' + xp.heat.toFixed(1) + ' heat · +' + xp.cold.toFixed(1) + ' cold',
      )
      const up = (a: number, b: number) => Math.floor(b * 10) > Math.floor(a * 10)
      if (up(before.heatA, after.heatA))
        bodyHud.toast('Heat tolerance ' + Math.floor(after.heatA * 10) * 10 + '%', 'gold')
      if (up(before.coldA, after.coldA))
        bodyHud.toast('Cold tolerance ' + Math.floor(after.coldA * 10) * 10 + '%', 'gold')
      for (const m of claimMilestones(progress)) bodyHud.toast(m, 'gold')
      saveProgress(true)
      if (current === 'timer' || current === 'settings') renderPanel(true)
    }
  }
}
let acc = 0,
  peeStoneToastCd = 0,
  peeBucketToastCd = 0,
  peeAromaCoughCd = 3,
  pukeStartNausea = 0,
  pendingLaunchToast = ''
const devPanel = createDevPanel({
  c,
  s,
  view,
  temp,
  toast,
  onClose: () => {
    change('devPanel', false)
    if (current === 'settings') renderPanel(true)
  },
  onToggleKey: (key) => {
    change(key, !c[key])
    if (current === 'settings') renderPanel(true)
    toast(key + ': ' + (c[key] ? 'ON' : 'OFF'))
  },
})
devPanel.sync()
hud.querySelector('[data-a=devtoggle]')?.classList.toggle('active', c.devPanel)
function triggerFart() {
  if (!c.fartEnabled) {
    toast('Farting is disabled · Enable in Settings → Sickness')
    return
  }
  sound.start()
  const res = view.fart()
  if (res.status === 'ok') {
    if (res.indoors) {
      if (res.concentration >= 1.1) toast('Whew… cabin air is turning green! Crack the door')
      else if (res.concentration >= 0.65) toast('Pffrt… getting pretty ripe in here')
    }
  } else if (res.status === 'blocked' && s.diving) {
    toast('Bubbles underwater… surface first')
  }
}
function toggleManualPuke() {
  if (!c.manualVomit) {
    toast('Manual puking is disabled · Enable in Settings → Sickness')
    return
  }
  const before = view.sickState().nausea
  const res = view.toggleManualVomit()
  if (res === 'started') {
    pukeStartNausea = before
    toast(before > 0.15 ? 'Puking… relieving nausea · K to stop' : 'Puking… · Press K to stop')
  } else if (res === 'stopped') {
    const after = view.sickState().nausea
    toast(
      pukeStartNausea - after > 0.15
        ? 'Whew… stomach feels much better'
        : 'Stopped puking',
    )
  } else if (res === 'empty') {
    toast('Stomach empty · wait or eat/drink to refill')
  } else if (res === 'blocked') {
    toast(s.diving ? 'Surface first to puke' : 'Cannot puke right now')
  }
}
refresh()
view.run(
  (dt) => {
    if (pendingLaunchToast && !$('loading')) {
      const msg = pendingLaunchToast
      pendingLaunchToast = ''
      if (view.hands.active) toast(msg)
    }
    if (c.autoQuality && !current && !s.paused && !$('loading')) {
      const tier = graphics.sample(dt, c.quality, c.renderScale)
      if (tier !== undefined) {
        Object.assign(c, graphicsPreset(tier))
        view.resize()
      }
    }
    if (view.hands.active) {
      set('hint', view.hands.prompt() || '…')
      $('kneel').hidden = s.swimming
      set(
        'stance',
        s.bathing
          ? 'Step out'
          : view.seat >= 0 || s.kneeling
            ? 'Stand'
            : 'Kneel',
      )
      $('dryBtn').hidden = view.hands.holding !== 'towel' || s.swimming || s.bathing || !s.wetSkin
      if (!$('dryBtn').hidden) {
        $('dryBtn').classList.toggle('drying', view.hands.drying)
        set('dryLabel', view.hands.towelSoil > 0 ? 'Rinse towel first' :
          (view.hands.drying ? 'Drying' : 'Hold to dry') + ' · ' + Math.ceil(100 * s.wetSkin) + '% wet')
      }
      const scrub = view.hands.scrubProgress
      const scrubHud = $('scrubHud')
      scrubHud.hidden = scrub <= 0
      if (scrub > 0) {
        scrubHud.classList.toggle('clean', scrub >= 1)
        scrubHud.style.setProperty('--clean', (scrub * 100).toFixed(1) + '%')
        scrubHud.children[0].textContent = scrub >= 1 ? '✓ Spot clean' : 'Scrub · ' + Math.floor(scrub * 100) + '%'
      }
      const alt = view.hands.altLabel()
      // R is busy with rings / spilling in the tub, so offer a dedicated way out.
      $('exitTubBtn').hidden = !(
        s.bathing &&
        (view.hands.holding === 'cigarette' || alt === 'Spill beer')
      )
      $('alternate').hidden = !alt
      set('altText', alt.startsWith('Spin ') ? alt + ' · hold' : alt)
      const prep = view.hands.prep
      const gauge = view.hands.chop.gauge()
      $('swing').hidden = !gauge.show && !prep
      $('swing').classList.toggle('cutting', !!prep)
      $('swing').classList.toggle('chop', gauge.show && !prep)
      $('swing').classList.toggle('band', gauge.show && gauge.inBand)
      if (prep) {
        $('swing').style.setProperty('--force', 100 * prep.aim + '%')
        $('swing').style.setProperty(
          '--mark',
          100 * Math.min(0.75, prep.mark) + '%',
        )
      }
      if (gauge.show && !prep) {
        // Scale 0..1.2 so the overswing zone is visible past the band.
        $('swing').style.setProperty('--force', (100 * Math.min(1.2, gauge.charge)) / 1.2 + '%')
        $('swing').style.setProperty('--lo', (100 * gauge.lo) / 1.2 + '%')
        $('swing').style.setProperty('--hi', (100 * gauge.hi) / 1.2 + '%')
      }
      const showDoorHold = doorHoldDown && !doorHoldConsumed
      $('doorHoldHud').hidden = !showDoorHold
      if (showDoorHold) {
        const pctHold = Math.min(
          100,
          Math.round(((performance.now() - doorHoldStart) / DOOR_HOLD_MS) * 100),
        )
        $('doorHoldFill').style.width = pctHold + '%'
      }
      $('walkDrop').hidden = !view.hands.holding && !prep && !view.hands.atDoor
      const st = view.hands.smokeState()
      const showSmokeBar =
        st.active &&
        (st.inhaling || st.lung > 0.02 || st.coughing > 0 || st.throwCharge >= 0)
      $('smokeHud').hidden = !showSmokeBar
      if (showSmokeBar) {
        const charging = st.throwCharge >= 0
        const level = charging ? st.throwCharge : st.lung
        $('smokeHud').classList.toggle('charging', charging)
        $('smokeHud').classList.toggle('warn', !charging && st.holdDanger > 0.2)
        $('smokeHud').classList.toggle(
          'cough',
          !charging && (st.coughing > 0 || st.holdDanger > 0.72),
        )
        $('smokeFill').style.width = Math.round(level * 100) + '%'
        set(
          'smokeHint',
          charging
            ? 'Release Q to snap · ' + Math.round(st.throwCharge * 100) + '%'
            : st.coughing > 0
              ? '*Cough!*'
              : st.holdDanger > 0.45
                ? 'Exhale! · RMB or R / O'
                : st.inhaling
                  ? 'Inhaling…'
                  : 'RMB exhale · R / O ring',
        )
      }
      const bs = view.hands.beerState()
      const showBeerBar = bs.active
      $('beerHud').hidden = !showBeerBar
      if (showBeerBar) {
        const pctBeer = Math.round(bs.level * 100)
        $('beerHud').classList.toggle('drinking', bs.drinking)
        $('beerHud').classList.toggle('empty', bs.level <= 0.004)
        $('beerHud').classList.toggle('stacked', showSmokeBar)
        $('beerFill').style.width = pctBeer + '%'
        const drinkKey =
          bs.side === 'left'
            ? view.hands.holding === 'cigarette'
              ? 'Hold F'
              : 'Hold RMB / F'
            : 'Hold LMB / E'
        $('beerHud').classList.toggle('spilling', bs.spilling)
        const second =
          bs.leftLevel >= 0 ? ' · 2nd ' + Math.round(bs.leftLevel * 100) + '%' : ''
        set(
          'beerHint',
          (!bs.opened
            ? beerBrands[c.beerBrand].name + ' · Tap to pop cap'
            : bs.level <= 0.004
              ? 'Empty · G set down · Q throw'
              : bs.spilling
                ? 'Spilling beer… · ' + pctBeer + '%'
                : bs.drinking
                  ? 'Drinking… · ' + pctBeer + '%'
                  : beerBrands[c.beerBrand].name +
                    ' · ' +
                    pctBeer +
                    '% · ' +
                    drinkKey +
                    (bs.side === 'right' ? ' · Hold R spill' : '')) + second,
        )
      }
      const ps = view.peeState()
      const pctBladder = Math.round(s.bladder * 100)
      const showPeeBar =
        c.peeEnabled && (ps.unzipped || ps.active || s.bladder >= 0.78)
      $('peeHud').hidden = !showPeeBar
      if (showPeeBar) {
        const stackLevel = Number(showSmokeBar) + Number(showBeerBar)
        $('peeHud').classList.toggle('peeing', ps.active)
        $('peeHud').classList.toggle('boost', ps.active && ps.boost)
        $('peeHud').classList.toggle(
          'bursting',
          !ps.active && !ps.unzipped && s.bladder >= 0.9,
        )
        $('peeHud').classList.toggle(
          'sizzle',
          ps.active && ps.surface === 'stones' && ps.stoneHeat > 0.1,
        )
        $('peeHud').classList.toggle('stacked1', stackLevel === 1)
        $('peeHud').classList.toggle('stacked2', stackLevel >= 2)
        $('peeFill').style.width = pctBladder + '%'
        set(
          'peeHint',
          ps.active
            ? ps.surface === 'stones' && ps.stoneHeat > 0.1
              ? (ps.boost ? 'POWER SIZZLE!!' : 'SIZZLING ON STONES!') +
                ' · Steamed pee fog!'
              : ps.surface === 'bucket'
                ? 'Peeing in the sauna bucket… · ' + pctBladder + '%'
                : ps.surface === 'snowPot'
                  ? 'Peeing in the snow bucket… · ' + pctBladder + '%'
                  : ps.surface === 'snow'
                  ? (ps.boost ? 'POWER STREAM!! · ' : 'Painting snow · ') +
                    pctBladder +
                    (ps.boost ? '%' : '% · RMB further')
                  : ps.surface === 'water'
                    ? (ps.boost ? 'POWER SPLASH!! · ' : 'Splashing water · ') +
                      pctBladder +
                      '%'
                    : (ps.boost ? 'POWER STREAM!! · ' : 'Peeing… · ') +
                      pctBladder +
                      (ps.boost ? '%' : '% · RMB further')
            : ps.unzipped
              ? 'Unzipped · LMB pee · RMB further · Z zip up'
              : 'Bladder ' + pctBladder + '% · Press Z to unzip',
        )
      }
      const pm = view.hands.pourMode
      const holdingWater =
        view.hands.holding === 'water' && s.loaded > 0 && c.ladleSteer
      const pourActive = holdingWater && pm.active
      const pourReady = holdingWater && !pm.active && c.hints && pm.canSteer()
      const showPourHud = pourActive || pourReady
      $('pourHud').hidden = !showPourHud
      if (showPourHud) {
        const cap = Math.max(1, c.dose)
        const waterPct = clamp(s.loaded / cap) * 100
        const hr = pm.heightRatio
        const heightTag = hr < 0.28 ? 'Low' : hr > 0.72 ? 'High' : 'Mid'
        $('pourHud').classList.toggle('pouring', pourActive)
        $('pourHud').classList.toggle('ready', !pourActive)
        $('pourWaterFill').style.width = waterPct.toFixed(1) + '%'
        $('pourHeightFill').style.width = (12 + hr * 88).toFixed(1) + '%'
        set('pourWater', Math.round(s.loaded) + ' ml')
        set('pourRate', heightTag + ' · ' + Math.round(pm.speedScale * 100) + '%')
        set(
          'pourHint',
          pourActive
            ? 'Move to steer · Scroll height & speed · Release to stop'
            : 'Hold LMB steer · Scroll height & speed · Click pour all',
        )
      }
      $('peeBtn').hidden =
        !c.peeEnabled || s.diving || (!ps.unzipped && !ps.active && s.bladder < 0.08)
      $('peeBtn').classList.toggle(
        'urgent',
        ps.unzipped || (!ps.active && s.bladder >= 0.85),
      )
      set(
        'peeBtnLabel',
        ps.unzipped
          ? 'Zip up · ' + pctBladder + '%'
          : s.bladder >= 0.85
            ? 'Unzip! · ' + pctBladder + '%'
            : 'Unzip · ' + pctBladder + '%',
      )
      peeStoneToastCd = Math.max(0, peeStoneToastCd - dt)
      peeBucketToastCd = Math.max(0, peeBucketToastCd - dt)
      peeAromaCoughCd = Math.max(0, peeAromaCoughCd - dt)
      if (ps.hitStonesNow && ps.stoneHeat > 0.12 && peeStoneToastCd <= 0) {
        peeStoneToastCd = 6.5
        toast('Ssshhh!! Steamed pee fog fills the sauna!')
      } else if (ps.hitBucketNow && peeBucketToastCd <= 0) {
        peeBucketToastCd = 6.5
        toast('You peed in the sauna bucket…')
      } else if (ps.hitSnowPotNow && peeBucketToastCd <= 0) {
        peeBucketToastCd = 6.5
        toast(
          s.pot.snow > 0
            ? 'You peed on the snow bucket… yellow snowballs await'
            : 'You peed in the snow bucket…',
        )
      } else if (ps.relieved) {
        toast('Ahh… sweet relief')
      }
      const sk = view.sickState()
      const showVomitBar = sk.manualVomiting
      $('vomitHud').hidden = !showVomitBar
      if (showVomitBar) {
        const stackLevel =
          Number(showSmokeBar) + Number(showBeerBar) + Number(showPeeBar)
        $('vomitHud').classList.toggle('stacked1', stackLevel === 1)
        $('vomitHud').classList.toggle('stacked2', stackLevel >= 2)
        const nPct = Math.round(sk.nausea * 100)
        const sPct = Math.round(sk.stomachFill * 100)
        $('vomitFill').style.width = (c.vomitStomachLimit ? sPct : nPct) + '%'
        set(
          'vomitHint',
          c.vomitStomachLimit
            ? `Puking… · Stomach ${sPct}% · Nausea ${nPct}% · K to stop`
            : nPct > 4
              ? `Puking… · Relieving nausea ${nPct}% · K to stop`
              : 'Puking… · Stomach cleared · Press K to stop',
        )
      }
      // Optional Hold-It-Down Anti-Puke QTE Bar (escalates with streak & drunkness)
      const qte = sk.qte
      const gHud = $('gagHud')
      gHud.hidden = !qte.visible
      if (qte.visible) {
        gHud.classList.toggle('inZone', qte.inZone)
        gHud.classList.toggle('saved', !qte.active && qte.result === 'saved')
        gHud.classList.toggle('missed', !qte.active && qte.result === 'missed')
        gHud.classList.toggle('drunk', qte.impair > 0.15)
        $('gagZone').style.left = (qte.lo * 100).toFixed(2) + '%'
        $('gagZone').style.width = ((qte.hi - qte.lo) * 100).toFixed(2) + '%'
        $('gagCursor').style.left = (qte.cursor * 100).toFixed(2) + '%'
        $('gagTimerFill').style.transform = `scaleX(${qte.remaining.toFixed(4)})`
        set(
          'gagTitle',
          !qte.active && qte.result === 'saved'
            ? 'Swallowed it down!'
            : !qte.active && qte.result === 'missed'
              ? 'Missed… losing it!'
              : qte.inZone
                ? 'NOW!'
                : 'Hold it down',
        )
        const badges: string[] = []
        if (qte.streak > 0) badges.push(`<span class="gBadge streak">×${qte.streak + 1} Harder</span>`)
        if (qte.impair > 0.15) badges.push(`<span class="gBadge drunk">Drunk</span>`)
        const badgeHtml = badges.join('')
        if ($('gagBadges').innerHTML !== badgeHtml) $('gagBadges').innerHTML = badgeHtml
        set(
          'gagSub',
          !qte.active
            ? qte.result === 'saved'
              ? 'Next wave will be tighter · get fresh air'
              : 'Stepping outside or opening the door cancels it'
            : 'Space or LMB in the glow · E for door · ignore to puke',
        )
      }
      // Fire extinguisher gauge HUD when held
      const holdingExt = view.hands.holding === 'extinguisher'
      $('extHud').hidden = !holdingExt
      if (holdingExt) {
        const ep = Math.round(s.extinguisherCharge * 100)
        $('extFill').style.width = ep + '%'
        $('extHud').classList.toggle('spraying', view.hands.extinguishing)
        $('extHud').classList.toggle('low', ep <= 20)
        set(
          'extHint',
          ep > 0
            ? `Fire Extinguisher · ${ep}% · Hold LMB to spray · Q return`
            : 'Extinguisher EMPTY · Hang on bracket by door to refill',
        )
      }
      // Radar / Sense button & 2D projected pins
      $('radarBtn').hidden = !c.radarEnabled
      $('radarBtn').classList.toggle('on', view.radarOn)
      const radarEl = $('radarLayer')
      if (view.radarOn && c.radarEnabled) {
        radarEl.hidden = false
        const pins = view.radarTargets()
        const stainPins = pins.filter((p) => p.kind === 'stain').length
        const firePins = pins.filter((p) => p.kind === 'fire').length
        let html =
          `<div class="radarBanner glass">${
            firePins
              ? `<b class="rFire">🔥 ${firePins} active fire${firePins > 1 ? 's' : ''}</b> · `
              : ''
          }${
            stainPins
              ? `<b class="rStain">✦ ${stainPins} stain hotspot${stainPins > 1 ? 's' : ''}</b>`
              : '<span>✦ Cabin spotless</span>'
          } <small>· T to toggle</small></div>`
        for (const p of pins) {
          const op = Math.max(0.32, Math.min(1, 1.15 - p.dist / 10)).toFixed(2)
          html += `<div class="radarPin k-${p.kind}${p.urgent ? ' urgent' : ''}" style="left:${p.x.toFixed(1)}%;top:${p.y.toFixed(1)}%;opacity:${op}"><i></i><span>${p.label}</span><small>${p.dist.toFixed(1)}m</small></div>`
        }
        radarEl.innerHTML = html
      } else {
        radarEl.hidden = true
      }
      // Breathing QTE minigame button & animated SVG ring HUD
      const br = view.breathState()
      $('breathBtn').hidden = !c.breathingGame || s.diving
      $('breathBtn').classList.toggle('on', br.active)
      set('breathBtn', br.active ? 'Stop · B' : 'Breathe · B')
      $('breathBtn').classList.toggle(
        'urgent',
        c.guideLevel > 0 && !br.active && (s.body.shock > 0.35 || sk.nausea >= 0.4 || s.bodyHeat > 0.78),
      )
      const bHud = $('breathHud')
      bHud.hidden = !br.active
      if (br.active) {
        bHud.dataset.phase = br.phase
        bHud.dataset.grade = br.gradeAge < 1.05 ? br.lastGrade : ''
        bHud.classList.toggle('onCue', br.inZone && !br.bonusCaught)
        const rPx = 25 + br.ring * 39
        const twist = c.motion ? br.ring * 32 : 0
        $('breathBloom').setAttribute('transform', `translate(72 72) rotate(${twist}) scale(${rPx / 54})`)
        set('breathScore', br.score + ' pts')
        const step = br.phase === 'inhale' ? 0 : br.phase === 'hold' ? 1 : 2
        const fraction = br.phase === 'done' ? 1 : (step + br.progress) / 3
        const bars = bHud.querySelectorAll<HTMLElement>('.breathSteps i')
        bars.forEach((bar, i) => bar.style.setProperty('--fill', 100 * clamp(br.round - 1 - i + fraction) + '%'))
        $('breathRing').setAttribute('r', rPx.toFixed(1))
        const [sLo, sHi] = br.sweet
        const sR = 25 + ((sLo + sHi) * 0.5) * 39
        const sW = (sHi - sLo) * 39
        const sweetEl = $('breathSweet')
        sweetEl.setAttribute('r', sR.toFixed(1))
        sweetEl.setAttribute('stroke-width', sW.toFixed(1))
        sweetEl.style.opacity = br.phase === 'inhale' || (br.phase === 'exhale' && !br.bonusCaught) ? '1' : '0'
        // Orbiting QTE spark & golden target arc during HOLD phase
        const sparkEl = $('breathSpark')
        const gateEl = $('breathGate')
        const trail = $('breathTrail')
        trail.style.opacity = br.phase === 'hold' ? '1' : '0'
        if (br.phase === 'hold') {
          gateEl.setAttribute('stroke-dasharray', (sHi - sLo) + ' 1')
          gateEl.setAttribute('stroke-dashoffset', String(-sLo))
          trail.setAttribute('stroke-dasharray', br.progress + ' 1')
          const ang = -Math.PI / 2 + br.progress * Math.PI * 2
          sparkEl.setAttribute('cx', (72 + Math.cos(ang) * 58).toFixed(1))
          sparkEl.setAttribute('cy', (72 + Math.sin(ang) * 58).toFixed(1))
          sparkEl.style.opacity = '1'
          gateEl.style.opacity = '0.95'
        } else {
          sparkEl.style.opacity = '0'
          gateEl.style.opacity = '0'
        }
        set('breathPhaseLabel', br.phase === 'done' ? 'FLOW' : br.phase.toUpperCase())
        set('breathRound', `${br.round}/${br.totalRounds}${br.streak > 1 ? ' · ×' + br.streak : ''}`)
        set('breathPrompt', br.prompt)
        set('breathCoach', br.coach)
        const gEl = $('breathGrade')
        gEl.hidden = br.gradeAge > 1.05 || !br.lastGradeText
        if (!gEl.hidden) set('breathGrade', br.lastGradeText)
      }
      $('pukeBtn').hidden =
        !c.manualVomit || s.diving || (!sk.manualVomiting && sk.nausea < 0.25 && sk.gag <= 0)
      $('pukeBtn').classList.toggle('urgent', sk.manualVomiting || sk.gag > 0 || sk.nausea >= 0.65)
      $('fartBtn').hidden = !c.fartEnabled || s.diving
      $('fartBtn').classList.toggle('urgent', !s.outdoors && (s.aromas.fart || 0) >= 0.85)
      set(
        'pukeBtnLabel',
        sk.manualVomiting
          ? 'Stop puking'
          : sk.nausea >= 0.25
            ? 'Puke (relief) · ' + Math.round(sk.nausea * 100) + '%'
            : 'Puke',
      )
      // Legacy pee/fart-aroma cough: only when the sickness system is switched off.
      if (
        c.sicknessMode === 0 &&
        !c.immuneAir &&
        !s.outdoors &&
        !s.paused &&
        ((s.aromas.pee || 0) > 0.58 || (s.aromas.fart || 0) > 0.65) &&
        peeAromaCoughCd <= 0
      ) {
        peeAromaCoughCd = 9
        sound.cigCough(false)
      }
      $('exhaleBtn').hidden = !st.active || st.lung < 0.08
      $('exhaleBtn').classList.toggle('urgent', st.holdDanger > 0.4)
      const offLabel = view.hands.offhandLabel()
      const canPlaceBeer = view.hands.hasBeer()
      $('putBeerBtn').hidden = !canPlaceBeer
      set(
        'putBeerLabel',
        view.hands.placingPreview
          ? view.hands.placingValid
            ? 'Release to place'
            : 'Blocked · Esc cancels'
          : s.bathing
            ? 'Set on rim · Hold to aim'
            : view.seat >= 0
              ? 'Set beside · Hold to aim'
              : 'Set at feet · Hold to aim',
      )
      $('ashBtn').hidden = !offLabel && !(st.active && st.ashReady)
      set(
        'ashKey',
        offLabel && view.hands.holding !== 'cigarette' ? 'RMB / F' : 'F',
      )
      set('ashLabel', offLabel || 'Flick ash')
      const heldItem = view.hands.holding
      set('throwLabel',
        view.hands.atDoor ? (s.doorOpen ? 'Close door' : 'Open door')
        : prep ? 'Cancel'
        : heldItem === 'pot' ? (s.outdoors ? 'Return to porch' : 'Set on floor')
        : heldItem.startsWith('oil:') ? 'Put bottle back'
        : dropLabels[heldItem] ?? 'Put back',
      )
    }
    const sm = view.hands.smokeState()
    if (s.death && $('result').hidden) {
      if (view.hands.active) explore(false)
      open()
      set('cause', s.death + ' · ' + time(s.timer))
      $('result').hidden = false
    }
    bodyFrame(dt)
    const dark = s.incapacitated ? 1 : 0
    const coughStress =
      sm.coughing > 0
        ? 0.24 + 0.16 * sm.coughPulse
        : sm.holdDanger * 0.24 * (0.75 + 0.25 * Math.sin(s.time * 9))
    if (s.patched) {
      s.patched = false
      toast('A neighbour found you and patched you up')
    }
    // Blood loss: red rim pulsing with a quickening heartbeat.
    const hr = 1.1 + 1.2 * (1 - s.blood)
    const bloodVeil =
      (s.bleed > 0 ? 0.12 : 0) +
      clamp((0.85 - s.blood) / 0.6) * 0.55 * (1 + 0.35 * Math.sin(2 * Math.PI * hr * s.time))
    const stress = Math.max(
      clamp((0.55 - s.blood) / 0.5) * 0.5,
      s.distress * (0.78 + 0.12 * Math.sin(s.time * 4)),
      s.appetite.poison ? 0.12 + 0.07 * Math.sin(s.time * 3) : 0,
      coughStress,
    )
    // One impairment pipeline (IDEAS.md A4): post-process on top of the frame,
    // or the original CSS filter + veil path at Eco quality.
    const ch = c.bodyModel || s.impair > 0 || s.cold > 0
      ? impairmentChannels(
          {
            impair: s.impair,
            t: s.time,
            heatOver: s.heatOver,
            skin: c.bodyModel ? s.body.skin : 25 - s.cold * 18,
            wet: s.wetSkin,
            glow: c.bodyModel ? s.body.glow * c.glow : 0,
            impactAge: s.time >= impactAt ? s.time - impactAt : undefined,
            shock: s.body.shock * (c.bodyModel ? 1 : 0),
            flash: bodyHud.flash,
          },
          c,
        )
      : soberChannels()
    const usePost = view.screenFx.apply(c.quality > 0 && !dark ? ch : null, view.turn, c.quality === 2)
    const css = cssScreen(ch)
    const cssOn = !usePost && (ch.blur > 0.04 || ch.vignette > 0.01 || Math.abs(ch.saturation - 1) > 0.01)
    $('room').style.filter = dark
      ? 'brightness(0)'
      : stress > 0.02
        ? 'blur(' +
          (stress * 3 + (usePost ? 0 : ch.blur * 0.6)) +
          'px) saturate(' +
          (1 - stress * 0.8) +
          ') brightness(' +
          (1 - stress * 0.59) +
          ')'
        : s.diving
          ? 'saturate(1.34) blur(.72px)'
          : cssOn
            ? css.filter
            : ''
    $('frost').style.opacity = String(usePost || dark ? 0 : ch.thermal.frost)
    $('veil').style.opacity = String(
      Math.max(
        stress,
        s.diving ? 0.47 : 0,
        s.fire * 0.48 * Number(!s.outdoors),
        usePost ? 0 : css.veil,
        bloodVeil,
      ),
    )
    $('veil').style.setProperty(
      '--rim',
      s.diving
        ? '#064f6f'
        : bloodVeil > 0.05 && bloodVeil >= stress
          ? '#7a0a0a'
          : s.fire > 0.2
          ? '#a82e05'
          : view.sickState().gag > 0
            ? '#1f3d12'
            : view.sickState().nausea > 0.3 && c.sicknessMode > 0 && stress <= 0.02
              ? '#25331a'
              : coughStress > 0.12
            ? '#4c160b'
            : !usePost && css.veil > 0.01 && stress <= 0.02
              ? css.rim
              : '#050306',
    )
    for (const msg of view.takeToasts()) toast(msg)
    const distance = c.speaker && c.distanceVolume ? view.speakerDistance() : undefined
    const gain = jukebox.update(dt, sound.muted ? 0 : c.music, distance)
    sound.update(c, s, dt, gain)
    acc += dt
    if (acc > 0.13) {
      acc = 0
      refresh()
      const loading = !!$('loading')
      // Non-invasive cabin scent whisper strip (works in both seated & Explore!)
      const scents = view.smellHints()
      const sStrip = $('scentStrip')
      if (scents.length && !loading && !hidden && !s.death) {
        sStrip.hidden = false
        sStrip.innerHTML =
          '<span class="scentLead">Air</span>' +
          scents
            .map((a) => {
              const rgb = `rgb(${Math.round(a.color[0] * 255)},${Math.round(a.color[1] * 255)},${Math.round(a.color[2] * 255)})`
              const cls = a.valence < -0.15 ? 'foul' : a.valence > 0.15 ? 'fresh' : ''
              return `<span class="scentChip ${cls}"><i style="background:${rgb}"></i>${a.name}<small>${a.strength}</small></span>`
            })
            .join('')
      } else {
        sStrip.hidden = true
      }
      // Procedure Guide & Exit Timing Advisor (respects toggleable c.guideLevel 0/1/2)
      const gHud = $('guideHud')
      const gd = view.guideState()
      if (gd.level > 0 && !loading && !hidden && !s.death && !current && (!view.breathState().active || gd.urgent)) {
        gHud.hidden = false
        gHud.className = `glass lvl-${gd.level} exit-${gd.exit.level}${gd.urgent ? ' urgent' : ''}`
        let gHtml =
          `<div class="guideTop">` +
          `<span class="exitPill e-${gd.exit.level}">${gd.exit.badge}</span>` +
          `<button type="button" class="guideCycle" title="Cycle helper level (Subtle / Full / Off)">${gd.level === 2 ? 'Full' : 'Subtle'}</button>` +
          `</div>` +
          `<div class="guideHead">${gd.key ? `<kbd>${gd.key}</kbd>` : ''}<b>${gd.headline}</b></div>` +
          `<div class="guideSub">${gd.subtext}</div>`
        if (gd.level === 2 && gd.steps.length) {
          gHtml +=
            '<ul class="guideList">' +
            gd.steps
              .slice(0, 6)
              .map(
                (st) =>
                  `<li class="${st.done ? 'done' : st.active ? 'active' : ''}${st.urgent ? ' urgent' : ''}"><i>${st.done ? '✓' : st.active ? '▸' : '·'}</i><span>${st.title}</span>${st.key && !st.done ? `<kbd>${st.key}</kbd>` : ''}</li>`,
              )
              .join('') +
            '</ul>' +
            `<div class="guideTip">${gd.tip}</div>`
        }
        gHud.innerHTML = gHtml
      } else {
        gHud.hidden = true
      }
    }
  },
  (target) => {
    if (hidden) return handle('hide')
    if (current) return open()
    if (target) open(target === 'bucket' ? 'water' : target)
  },
)

const walkUI = document.createElement('div')
walkUI.innerHTML = `<div class="aim"></div><div class="walkguide glass"><span>WASD · Move</span><span id="look">Drag · Look</span><button id="radarBtn" title="Toggle Radar / Sense mode (T)">Radar · T</button><button id="breathBtn" title="Breathwork (B)">Breathe · B</button><button id="walkMusic" title="Music & YouTube (M)">${icon(Music2, 15)}Music · M</button>${btn('unstuck', icon(LifeBuoy, 15) + 'Unstuck · U', '', 'Unstuck (U)')}<button id="kneel"><b id="stance">Kneel</b> · C</button><button id="leave">Exit ${icon(X, 15)}</button></div>
<div id="scrubHud" hidden><span></span><i></i></div>
<div id="radarLayer" hidden></div>
<div id="swing" hidden><i></i></div>
<div id="doorHoldHud" hidden><div class="smokeTrack"><div id="doorHoldFill"></div></div><span>Hold E · Keep door open</span></div>
<div id="smokeHud" hidden><div class="smokeTrack"><div id="smokeFill"></div></div><span id="smokeHint"></span></div>
<div id="beerHud" hidden><div class="beerTrack"><div id="beerFill"></div></div><span id="beerHint"></span></div>
<div id="peeHud" hidden><div class="peeTrack"><div id="peeFill"></div></div><span id="peeHint"></span></div>
<div id="vomitHud" hidden><div class="vomitTrack"><div id="vomitFill"></div></div><span id="vomitHint"></span></div>
<div id="gagHud" class="glass" hidden>
  <div class="gagHead">
    <div class="gagTitleWrap"><kbd>Space / LMB</kbd><strong id="gagTitle">Hold it down</strong></div>
    <div id="gagBadges"></div>
  </div>
  <div class="gagTrack">
    <div id="gagZone"><i></i></div>
    <div id="gagCursor"></div>
  </div>
  <div class="gagTimerTrack"><div id="gagTimerFill"></div></div>
  <span id="gagSub">Space or LMB in the glow · E for door · ignore to puke</span>
</div>
<div id="extHud" hidden><div class="extTrack"><div id="extFill"></div></div><span id="extHint"></span></div>
<div id="breathHud" class="glass" hidden>
  <div class="breathVisual">
    <svg viewBox="0 0 144 144" aria-hidden="true">
      <circle class="bTrack" cx="72" cy="72" r="58"/>
      <g id="breathBloom">${Array.from({ length: 10 }, (_, i) =>
        `<ellipse cx="0" cy="-23" rx="14" ry="31" transform="rotate(${i * 36})"/>`).join('')}</g>
      <circle id="breathSweet" class="bSweet" cx="72" cy="72"/>
      <circle id="breathRing" class="bRing" cx="72" cy="72"/>
      <g transform="rotate(-90 72 72)">
        <circle id="breathTrail" cx="72" cy="72" r="58" pathLength="1"/>
        <circle id="breathGate" class="bGate" cx="72" cy="72" r="58" pathLength="1"/>
      </g>
      <circle id="breathSpark" class="bSpark" r="5"/>
    </svg>
    <div class="breathCenter"><b id="breathPhaseLabel"></b><small id="breathRound"></small></div>
    <div id="breathGrade" hidden></div>
  </div>
  <div class="breathText">
    <div class="breathStats"><span id="breathCoach"></span><b id="breathScore"></b></div>
    <strong id="breathPrompt"></strong>
    <div class="breathSteps"><i></i><i></i><i></i></div>
    <small>Space / click &nbsp; · &nbsp; B to exit</small>
  </div>
</div>
<div id="pourHud" class="glass" hidden><div class="pourMeters"><div class="pourMeter"><div class="pourLabel"><span>Ladle</span><b id="pourWater"></b></div><div class="pourTrack"><div id="pourWaterFill"></div></div></div><div class="pourMeter"><div class="pourLabel"><span>Height · Speed</span><b id="pourRate"></b></div><div class="pourTrack"><div id="pourHeightFill"></div></div></div></div><span id="pourHint"></span></div>
<div class="walkButtons"><button id="use" class="glass"><kbd>E</kbd><b id="hint">Look at an object</b></button>
<button id="exhaleBtn" class="glass" hidden><kbd>RMB</kbd><span>Exhale</span></button>
<button id="dryBtn" class="glass" hidden><kbd>H</kbd><span id="dryLabel"></span></button>
<button id="alternate" class="glass" hidden><kbd>R</kbd><span id="altText"></span></button>
<button id="exitTubBtn" class="glass" hidden><kbd>C</kbd><span>Step out of tub</span></button>
<button id="ashBtn" class="glass" hidden><kbd id="ashKey">F</kbd><span id="ashLabel">Flick ash</span></button>
<button id="putBeerBtn" class="glass" hidden><kbd>G</kbd><span id="putBeerLabel">Set beer down</span></button>
<button id="peeBtn" class="glass" hidden><kbd>Z</kbd><span id="peeBtnLabel">Pee</span></button>
<button id="pukeBtn" class="glass" hidden><kbd>K</kbd><span id="pukeBtnLabel">Puke</span></button>
<button id="fartBtn" class="glass" hidden><kbd>J</kbd><span id="fartBtnLabel">Fart</span></button>
<button id="walkDrop" class="glass" hidden><kbd>Q</kbd><span id="throwLabel">Toss log</span></button></div>
<div id="joystick"><div></div></div>`
walkUI.hidden = true
document.body.appendChild(walkUI)
document.body.insertAdjacentHTML(
  'beforeend',
  '<div id="scentStrip" class="glass" hidden></div><aside id="guideHud" class="glass" hidden></aside><div id="veil"></div><div id="frost"></div><div id="result" hidden><section class="glass"><h2>You died</h2><p id="cause"></p><button class="wide gold" data-a="reset">New session</button></section></div>',
)
view.hands.wire(toast, view.sit, () => view.seat, {
  open: openMusicInExplore,
  toggle: quickToggleMusic,
  playing: () => !video.hidden && !pendingYt,
})
let locked = false
function hasFinePointer() {
  return (
    matchMedia('(any-pointer:fine)').matches ||
    matchMedia('(pointer:fine)').matches
  )
}
function lockExplorePointer() {
  if (!hasFinePointer()) return
  try {
    Promise.resolve($('room').requestPointerLock()).catch(() =>
      set('look', 'Click · Look'),
    )
  } catch {
    set('look', 'Click · Look')
  }
}
function exploreHint() {
  const r = rules(c)
  if (r.gatherWater && r.mustSplit)
    return 'Turn around · gather water on the porch and split wood outside'
  if (r.mustSplit) return 'Turn around · split wood outside to stock the rack'
  if (r.gatherWater) return 'Turn around · gather water on the porch'
  return 'E to interact · At the door, E passes through and Q opens or closes'
}
function explore(on: boolean, interactive = true) {
  cancelDoorHold()
  view.setUnzipped(false)
  view.setManualVomit(false)
  exploreModal = false
  open()
  hidden = false
  hud.hidden = false
  document.body.classList.toggle('explore', on)
  document.body.classList.remove('explorePanel')
  view.hands.setMode(on)
  walkUI.hidden = !on
  view.stick.x = 0
  view.stick.z = 0
  view.keys.clear()
  if (on) {
    set('look', hasFinePointer() ? 'Click · Look' : 'Drag · Look')
    if (interactive) {
      sound.start()
      lockExplorePointer()
      toast(exploreHint())
    } else if ($('loading')) {
      pendingLaunchToast = exploreHint()
    } else {
      toast(exploreHint())
    }
  } else {
    view.stopBreathing()
    if (view.radarOn) view.toggleRadar(false)
    pendingLaunchToast = ''
    if (document.pointerLockElement) document.exitPointerLock()
  }
}
$('walkMusic').onclick = () => openMusicInExplore()
$('radarBtn').onclick = () => {
  if (!c.radarEnabled) return
  sound.start()
  const on = view.toggleRadar()
  toast(on ? 'Radar / Sense ON · scanning dirt & items (T)' : 'Radar / Sense off')
}
$('breathBtn').onclick = () => {
  $('breathBtn').blur()
  if (!c.breathingGame) return
  sound.start()
  if (view.breathState().active) view.stopBreathing()
  else view.startBreathing()
}
$('breathHud').onpointerdown = (e) => {
  $('breathHud').setPointerCapture(e.pointerId)
  e.stopPropagation()
  sound.start()
  view.breathDown()
}
$('breathHud').onpointerup = $('breathHud').onpointercancel = (e) => {
  e.stopPropagation()
  view.breathUp()
}
$('gagHud').onpointerdown = (e) => {
  e.stopPropagation()
  sound.start()
  view.fightGag()
}
$('guideHud').addEventListener('click', (e) => {
  const el = e.target as HTMLElement
  if (!el.closest('.guideCycle')) return
  const next = c.guideLevel === 1 ? 2 : c.guideLevel === 2 ? 0 : 1
  change('guideLevel', String(next))
  toast('Procedure guide: ' + ['Off', 'Subtle', 'Full'][next])
})
$('kneel').onclick = () => view.kneel()
$('dryBtn').onpointerdown = (e) => {
  $('dryBtn').setPointerCapture(e.pointerId)
  sound.start()
  view.hands.holdDry(true)
}
$('dryBtn').onpointerup = $('dryBtn').onpointercancel = () => view.hands.holdDry(false)
let spinButton = false, waveButton = false
$('alternate').onpointerdown = (e) => {
  spinButton = view.hands.holdAir('spin', true)
  if (spinButton) {
    sound.start()
    $('alternate').setPointerCapture(e.pointerId)
    return
  }
  if (view.hands.altLabel() !== 'Spill beer') return
  sound.start()
  spillKeyDown = true
  view.hands.beerSpill(true)
}
$('alternate').onpointerup = $('alternate').onpointercancel = () => {
  if (spinButton) view.hands.holdAir('spin', false)
  if (!spillKeyDown) return
  spillKeyDown = false
  view.hands.beerSpill(false)
}
$('alternate').onclick = (e) => {
  if (spinButton && e.detail) return
  if (view.hands.altLabel() !== 'Spill beer') view.hands.alternate()
}
$('exitTubBtn').onclick = () => view.hands.leaveTub()
$('use').onpointerdown = (e) => {
  waveButton = view.hands.holdAir('wave', true)
  if (waveButton) {
    sound.start()
    $('use').setPointerCapture(e.pointerId)
    return
  }
  if (view.hands.aimingClosedDoor()) {
    sound.start()
    startDoorHold()
    return
  }
  if (view.hands.holding === 'cigarette' && !view.hands.aimingWorld()) {
    sound.start()
    view.hands.smokeInhale(true)
    return
  }
  if (view.hands.holding === 'beer' && !view.hands.aimingWorld()) {
    sound.start()
    beerKeyDown = true
    beerKeyAt = performance.now()
    view.hands.beerDrink(true, 'right')
  }
}
$('use').onpointerup = $('use').onpointercancel = () => {
  if (waveButton) view.hands.holdAir('wave', false)
  if (doorHoldDown) {
    releaseDoorHold()
    return
  }
  if (beerKeyDown) {
    beerKeyDown = false
    view.hands.beerDrink(false, 'right')
    if (performance.now() - beerKeyAt < 180) view.hands.beerQuickDrink('right')
    return
  }
  view.hands.smokeInhale(false)
}
$('use').onclick = (e) => {
  if (waveButton && e.detail) return
  if (doorHoldConsumed) {
    doorHoldConsumed = false
    return
  }
  if (view.hands.aimingClosedDoor()) return
  if (
    (view.hands.holding !== 'cigarette' && view.hands.holding !== 'beer') ||
    view.hands.aimingWorld()
  ) {
    view.hands.use()
  }
}
$('exhaleBtn').onpointerdown = () => {
  sound.start()
  view.hands.smokeExhale(true)
}
$('exhaleBtn').onpointerup = $('exhaleBtn').onpointercancel = () => {
  view.hands.smokeExhale(false)
}
$('ashBtn').onpointerdown = () => {
  if (view.hands.offhand === 'beer') {
    sound.start()
    beerOffKeyDown = true
    beerOffKeyAt = performance.now()
    view.hands.beerDrink(true, 'left')
  }
}
$('ashBtn').onpointerup = $('ashBtn').onpointercancel = () => {
  if (beerOffKeyDown) {
    beerOffKeyDown = false
    view.hands.beerDrink(false, 'left')
    if (performance.now() - beerOffKeyAt < 180) view.hands.beerQuickDrink('left')
  }
}
$('ashBtn').onclick = () => {
  if (view.hands.offhand === 'beer') return
  if (view.hands.offhand) view.hands.useOffhand()
  else view.hands.smokeFlickAsh()
}
$('putBeerBtn').onpointerdown = (e) => {
  if (!view.hands.hasBeer()) return
  sound.start()
  $('putBeerBtn').setPointerCapture(e.pointerId)
  view.hands.beginPlacement()
}
$('putBeerBtn').onpointerup = () => view.hands.finishPlacement()
$('putBeerBtn').onpointercancel = () => view.hands.cancelPlacement()
$('putBeerBtn').onclick = (e) => {
  if (!e.detail) view.hands.putBeerDown()
}
$('peeBtn').onclick = () => {
  if (!c.peeEnabled) return
  sound.start()
  const res = view.toggleUnzip()
  if (res === 'unzipped')
    toast('Unzipped · LMB pee · RMB push further · Z zip up')
  else if (res === 'zipped') toast('Zipped up')
  else if (res === 'empty') toast('Bladder empty · Drink a beer first')
  else if (res === 'blocked' && s.diving) toast('Surface first to unzip')
}
$('pukeBtn').onclick = () => {
  sound.start()
  toggleManualPuke()
}
$('fartBtn').onclick = () => {
  sound.start()
  triggerFart()
}
$('walkDrop').onclick = () => {
  if (!view.hands.toggleAimedDoor()) view.hands.toss()
}
$('leave').onclick = () => explore(false)
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) {
    locked = true
    set('look', 'Mouse · Look')
  } else if (locked) {
    locked = false
    set('look', hasFinePointer() ? 'Click · Look' : 'Drag · Look')
    if (!exploreModal) explore(false)
  }
})
document.addEventListener('pointerlockerror', () => {
  if (view.hands.active) set('look', 'Click · Look')
})
const joy = $('joystick')
function control(e: PointerEvent) {
  const r = joy.getBoundingClientRect()
  const x = e.clientX - r.left - r.width / 2,
    z = r.top + r.height / 2 - e.clientY,
    l = Math.max(32, Math.hypot(x, z))
  view.stick.x = x / l
  view.stick.z = z / l
  ;(joy.firstElementChild as HTMLElement).style.transform =
    `translate(${(32 * x) / l}px,${(-32 * z) / l}px)`
}
joy.onpointerdown = (e) => {
  joy.setPointerCapture(e.pointerId)
  control(e)
}
joy.onpointermove = (e) => {
  if (joy.hasPointerCapture(e.pointerId)) control(e)
}
joy.onlostpointercapture = () => {
  view.stick.x = view.stick.z = 0
  ;(joy.firstElementChild as HTMLElement).style.transform = 'none'
}
if (launch.explore) explore(true, false)
if (launch.youtube) openPendingYouTube(launch.youtube)
