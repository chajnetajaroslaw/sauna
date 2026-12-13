import '@fontsource-variable/manrope'
import '@fontsource-variable/newsreader'
import './style.css'
import {
  createElement,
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
  AudioLines,
  LayoutGrid,
  GlassWater,
  ChevronRight,
  SunMoon,
  LogIn,
  Footprints,
  LifeBuoy,
  type IconNode,
} from 'lucide'
import {
  defaults,
  readConfig,
  dimensions,
  sky,
  Sauna,
  seasons,
  scents,
  type Config,
  type Action,
} from './model'
import { createView } from './view'
import { describe } from './infusions'
import { Sound, tracks, youtubeSource } from './audio'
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
const store = 'loyly-design-v1'
let data
try {
  data = JSON.parse(localStorage.getItem(store) || '{}')
} catch {}
const c = readConfig(data),
  s = new Sauna(),
  sound = new Sound()
const save = () => {
  try {
    localStorage.setItem(store, JSON.stringify(c))
  } catch {}
}
const view = createView($<HTMLCanvasElement>('room'), c, s, sound)
const hud = $('hud'),
  panel = $('panel'),
  video = $('video')
let current = '',
  message = 0,
  hidden = false,
  oldLight = '',
  lastSeason = -1,
  previous = { ...c }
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
hud.innerHTML = `<header>
<div id="brand"><div class="word">${logo}Löyly</div><i></i>
${btn('world', '<span id="seasonIcon"></span><span id="season"></span><small>·</small><span id="clock"></span>' + icon(ChevronDown, 14), 'world', 'Time, seasons and weather')}</div>
<div class="stats glass">
${btn('stove', icon(Thermometer, 21) + '<b id="temp"></b>', '', 'Air temperature')}
<i></i>${btn('water', icon(Droplet, 20) + '<b id="humidity"></b>', '', 'Relative humidity')}
<i></i>${btn('timer', icon(Timer, 19) + '<b id="time"></b>', '', 'Session timer')}${btn('pause', icon(Pause, 14), 'pause', 'Pause or resume session')}</div>
<div class="right">${btn('design', icon(LayoutGrid, 17) + '<span>Customize</span>', 'glass customize', 'Customize sauna')}
${circle('mute', Volume2, 'Toggle sauna sound')}${circle('full', Maximize, 'Fullscreen')}${circle('settings', Settings2, 'Settings')}</div>
</header>
<footer><div class="footGroup">
${btn('help', icon(Keyboard, 20) + '<span>Controls</span>', 'side', 'Controls')}${btn('walk', icon(Footprints, 19) + '<span>Explore</span>', 'side', 'Explore on foot')}</div>
<div class="dock glass">${toolbar('stove', Flame, 'Stove')}${toolbar('water', GlassWater, 'Water')}
<button class="main" data-a="primary" id="primary"></button>
${toolbar('aroma', Leaf, 'Aroma')}${toolbar('music', Music2, 'Music')}</div>
<div class="footGroup">${btn('unstuck', icon(LifeBuoy, 19) + '<span>Unstuck</span>', 'side', 'Unstuck (U)')}${btn('seats', icon(Armchair, 21) + '<span id="seat">Seating</span>', 'side', 'Seating')}</div></footer>
<div id="status"></div>
<section id="stoveInfo" class="glass" hidden aria-label="Stove status">
  <div class="stoveTitle">${icon(Flame, 18)} Wood stove <strong id="fireState"></strong></div>
  <div class="stoveReadings"><div><b id="stoneHeat"></b><small>Stones</small></div>
  <div><b id="burnTime"></b><small id="burnLabel"></small></div>
  <div><b id="airFlow"></b><small>Draft</small></div></div>
  <div class="fuelLabel">Birch wood <span id="woodLeft"></span></div>
  <div class="fuelScale">${'<i></i>'.repeat(5)}</div>
  <div id="fireAdvice"></div>
</section>`
const stoveInfo = $('stoveInfo')
const stoveTool = hud.querySelector<HTMLButtonElement>('.tool[data-a=stove]')!
function stoveOverview(remaining: number) {
  const manual = view.hands.active
  stoveInfo.hidden =
    hidden ||
    !!current ||
    (!view.overStove() && !stoveTool.matches(':hover,:focus-visible'))
  if (stoveInfo.hidden) return
  set('fireState', s.fireState)
  set('stoneHeat', temp(s.stones))
  set('burnTime', s.fuel ? '~' + time(remaining) : '—')
  set('burnLabel', s.lit ? 'Burn left' : 'Burn time')
  set('airFlow', Math.round(c.draft * 100) + '%')
  set('woodLeft', Math.ceil(s.fuel * 20) + '%')
  stoveInfo.querySelectorAll('i').forEach((el, i) => {
    el.style.setProperty(
      '--level',
      Math.max(0, Math.min(1, s.fuel - i)) * 100 + '%',
    )
  })
  set(
    'fireAdvice',
    s.paused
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
  const { w, rear, sx, sz, bx, bz, seats, volume } = dimensions(c)
  const at = (x: number, z: number) =>
    `left:${((x + w) / c.width) * 100}%;top:${((2 - z) / c.depth) * 100}%`
  return `<div class="plan" style="aspect-ratio:${c.width / c.depth}">
 <div class="bench west" style="width:${70 / c.width}%"></div>
 ${c.layout ? '<div class="bench north" style="width:' + ((c.width - 2.5) * 100) / c.width + '%;height:' + 70 / c.depth + '%;left:' + 72 / c.width + '%"></div>' : ''}
 ${c.layout === 2 ? '<div class="bench south" style="width:' + ((c.width - 2.12) * 100) / c.width + '%;height:' + 70 / c.depth + '%;left:' + 72 / c.width + '%"></div>' : ''}
 <div class="furnace" style="${at(sx, sz)}">${icon(Flame, 17)}</div>
 <div class="pail" style="${at(bx, bz)}">${icon(Droplet, 12)}</div>
 ${seats.map((q, i) => `<button title="Sit here" aria-label="Seat ${i + 1}" class="seat ${i === view.seat ? 'active' : ''}" style="${at(q.x, q.z)}" data-a="sit-${i}">${i + 1}</button>`).join('')}</div>
 <div class="capacity">${icon(Users, 17)} ${seats.length} seats <span>·</span> ${volume.toFixed(1)} m³</div>`
}
const live = (id: string) => '<span id="' + id + '"></span>'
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
            'Pour three times with the air between ' +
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
          choose('dose', ['100 ml', '200 ml', '350 ml'], [100, 200, 350]) +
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
                `<em style="background:${['#c8dbed', '#8dc5b2', '#c9d991', '#ffac54', '#c0abf3', '#6f996c'][i]}">${icon([Droplet, Wind, Leaf, Sun, Flower2, TreePine][i])}</em>${t}`,
            ),
            undefined,
            2,
          ) +
          line('In the bucket', live('blend')) +
          line('In the air', live('infusion')) +
          action('pour', 'Pour water', Waves, true),
      ]
    case 'world':
      return [
        'Outside',
        line('Lake Inari', live('outdoor')) +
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
    case 'settings':
      return [
        'Settings',
        range('volume', 'Sauna sounds', 0, 1, 0.01) +
          range('sensitivity', 'Look sensitivity', 0.3, 1.9, 0.05) +
          sw('fahrenheit', 'Fahrenheit') +
          sw('motion', 'Breathing motion') +
          title('Render quality') +
          choose('quality', ['Eco', 'Balanced', 'High']) +
          action('home', 'Reset view', RotateCcw) +
          action('hide', 'Hide interface', EyeOff) +
          action('reset', 'New session', Flame) +
          desc(
            'Tap the scene or press H to bring the interface back. Your room and preferences are saved on this device.',
          ),
      ]
    case 'timer':
      return [
        'Session',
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
    case 'design':
      return [
        'Customize sauna',
        '<div id="floor">' +
          plan() +
          '</div>' +
          chooseSize() +
          range('width', 'Width', 3.4, 6.4, 0.1, ' m', 1) +
          range('depth', 'Depth', 3.6, 6, 0.1, ' m', 1) +
          title('Benches') +
          choose('layout', ['Straight', 'L-shape', 'U-shape']) +
          title('Timber') +
          choose(
            'wood',
            ['Cedar', 'Aspen', 'Walnut'].map(
              (w, i) => `<span class="sample s${i}"></span>${w}`,
            ),
          ) +
          range('lamps', 'Warm lighting', 0, 1, 0.01) +
          sw('window', 'Panorama window') +
          sw('towels', 'Towels') +
          sw('greenery', 'Birch branches') +
          action('done', 'Save design', Check, true) +
          action('undo', 'Discard edits', RotateCcw),
      ]
    case 'seats':
      return [
        'Seating',
        plan() +
          desc(
            'Choose a numbered seat to sit down. Drag to turn your head, or walk to stand up.',
          ) +
          action('nextseat', 'Next seat', Armchair, true) +
          (view.seat >= 0 ? action('stand', 'Stand up', LogIn) : ''),
      ]
    case 'music':
      return [
        'Music',
        title('Original soundscapes') +
          tracks
            .map((t, i) =>
              btn(
                'track-' + i,
                `<em class="cover c${i}">${icon(sound.track === i ? AudioLines : Headphones, 20)}</em><div>${t.name}<small>${t.sub}</small></div>${icon(sound.track === i ? Pause : Play, 17)}`,
                'detail ' + (sound.track === i ? 'playing' : ''),
              ),
            )
            .join('') +
          range('music', 'Track volume', 0, 1, 0.01) +
          title('YouTube') +
          `<form id="yt"><input placeholder="Paste video or playlist link" type="url" aria-label="YouTube URL" required><button>Play</button></form>` +
          desc(
            'Use the embedded player for volume and playback. Some videos restrict embedding.',
          ),
      ]
    default:
      return [
        'Controls',
        desc(
          'Add a birch log, then light the stove. Add more wood as it burns down. Once the stones are hot, pour water for a wave of steam.',
        ) +
          [
            ['Look around', 'Drag or arrows'],
            ['Walk', 'W A S D'],
            ['Explore / interact', 'E'],
            ['Toss or return', 'Q'],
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
  refresh()
}
function open(kind = '') {
  if (current === 'design' && kind !== 'design') save()
  if (kind === 'design' && current !== 'design') previous = { ...c }
  current = kind
  for (const el of hud.querySelectorAll('button[data-a]'))
    el.classList.toggle('active', el.getAttribute('data-a') === kind)
  renderPanel()
}
function set(id: string, val: string) {
  const el = $(id)
  if (el && el.textContent !== val) el.textContent = val
}
function refresh() {
  const { weather, outdoor } = sky(c)
  set('season', seasons[c.season])
  set('clock', clock(c.hour))
  set('temp', temp(s.air))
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
  stoveOverview(remaining)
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
  if (!current) return
  set('elapsed', time(s.timer))
  set('lit', s.fireState)
  set('stones', temp(s.stones))
  set('moisture', Math.round(s.humidity) + '%')
  set('streak', s.streak >= 3 ? '✓ ' + s.streak + ' pours' : s.streak + ' / 3')
  set(
    'infusion',
    s.scent > 0.04 && s.scentId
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
const buildKeys = ['width', 'depth', 'layout', 'towels', 'greenery', 'window']
function change(key: Key, value: string | boolean) {
  Object.assign(c, {
    [key]: typeof value === 'boolean' ? value : Number(value),
  })
  if (buildKeys.includes(key)) view.rebuild()
  if (key === 'quality') view.resize()
  if (current !== 'design') save()
}
panel.oninput = (e) => {
  const el = e.target as HTMLInputElement,
    key = el.dataset.key as Key
  if (!key) return
  change(key, el.value)
  set(key + 'Out', format(key, el.dataset.unit || '', Number(el.dataset.scale)))
  if ($('floor')) $('floor').innerHTML = plan()
}
panel.onsubmit = (e) => {
  e.preventDefault()
  const src = youtubeSource(
    panel.querySelector<HTMLInputElement>('input[type=url]')!.value,
  )
  if (!src) {
    toast('Enter a YouTube video or playlist link')
    return
  }
  sound.play(-1)
  video.hidden = false
  video.innerHTML = `<div>YouTube ${btn('stopvideo', icon(X, 16), '', 'Close player')}</div><iframe title="YouTube music player" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" src="${src}"></iframe>`
  open()
}
function handle(a: string) {
  const [op, key, n] = a.split('-')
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
  if (op === 'track' || op === 'stopvideo') {
    video.hidden = true
    video.innerHTML = ''
    if (op === 'track') {
      sound.play(sound.track === +key ? -1 : +key)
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
    view.hands.reset()
    Object.assign(s, new Sauna())
    hud.querySelector('[data-a=pause]')!.innerHTML = icon(Pause, 14)
    view.home()
    open()
    toast('New session')
    return
  }
  if (op === 'undo') {
    Object.assign(c, previous)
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
document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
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
  if (e.code === 'KeyU' && !e.repeat) return handle('unstuck')
  view.keys.add(e.code)
  if (e.repeat) return
  if (view.hands.active) {
    if (['KeyE', 'Space', 'KeyQ', 'KeyP', 'KeyV', 'KeyX'].includes(e.code)) {
      e.preventDefault()
      sound.start()
      if (e.code === 'KeyE' || e.code === 'Space') view.hands.use()
      if (e.code === 'KeyQ') view.hands.toss()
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
document.addEventListener('keyup', (e) => view.keys.delete(e.code))
let acc = 0
refresh()
view.run(
  (dt) => {
    if (view.hands.active) {
      set('hint', view.hands.prompt())
      $('walkDrop').hidden = !view.hands.holding
      set(
        'throwLabel',
        view.hands.holding === 'log'
          ? 'Toss log'
          : view.hands.holding === 'water'
            ? 'Return water'
            : 'Put bottle back',
      )
    }
    sound.update(c, s, dt)
    acc += dt
    if (acc > 0.13) {
      acc = 0
      refresh()
    }
  },
  (target) => {
    if (hidden) return handle('hide')
    if (current) return open()
    if (target) open(target === 'bucket' ? 'water' : target)
  },
)

const walkUI = document.createElement('div')
walkUI.innerHTML = `<div class="aim"></div><div class="walkguide glass"><span>WASD · Move</span><span id="look">Drag · Look</span>${btn('unstuck', icon(LifeBuoy, 15) + 'Unstuck · U', '', 'Unstuck (U)')}<button id="leave">Exit ${icon(X, 15)}</button></div>
<div class="walkButtons"><button id="use" class="glass"><kbd>E</kbd><b id="hint">Look at an object</b></button>
<button id="walkDrop" class="glass" hidden><kbd>Q</kbd><span id="throwLabel">Toss log</span></button></div>
<div id="joystick"><div></div></div>`
walkUI.hidden = true
document.body.appendChild(walkUI)
view.hands.wire(toast, view.sit, () => view.seat)
let locked = false
function explore(on: boolean) {
  open()
  hidden = false
  hud.hidden = false
  document.body.classList.toggle('explore', on)
  view.hands.setMode(on)
  walkUI.hidden = !on
  view.stick.x = 0
  view.stick.z = 0
  view.keys.clear()
  if (on) {
    sound.start()
    if (matchMedia('(pointer:fine)').matches) {
      try {
        const req = $('room').requestPointerLock()
        req?.catch(() => set('look', 'Drag · Look'))
      } catch {}
    }
    toast('Walk up to the stove, then aim and interact')
  } else if (document.pointerLockElement) document.exitPointerLock()
}
$('use').onclick = () => view.hands.use()
$('walkDrop').onclick = () => view.hands.toss()
$('leave').onclick = () => explore(false)
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) {
    locked = true
    set('look', 'Mouse · Look')
  } else if (locked) {
    locked = false
    set('look', 'Drag · Look')
    explore(false)
  }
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
