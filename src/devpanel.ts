// Floating DEV panel: live Air Analyzer (detailed air telemetry, aroma table,
// sickness rates & predictions) plus an extensible Dev Tools tab.
import {
  createElement,
  Terminal,
  Wind,
  Wrench,
  X,
  Minimize2,
  Maximize2,
  Copy,
  Sparkles,
  Flame,
  Droplet,
  ShieldCheck,
  Trash2,
  Frown,
  type IconNode,
} from 'lucide'
import { formatEta, type AirSnapshot } from './airanalyzer'
import type { Config, Sauna } from './model'

const ico = (i: IconNode, size = 14) =>
  createElement(i, { width: size, height: size, 'stroke-width': 1.8 }).outerHTML

export type DevPanelView = {
  fps: number
  airReport(): AirSnapshot
  toggleManualVomit(): string
  fart(): { status: string; indoors: boolean; concentration: number }
  devTools: {
    addNausea(delta: number): void
    clearNausea(): void
    polluteAir(): void
    ventilate(): void
    clearStains(): void
    fillBladder(): void
    fillStomach(): void
    igniteCabinFire(): void
    clearFire(): void
  }
}

export function createDevPanel(opts: {
  c: Config
  s: Sauna
  view: DevPanelView
  temp: (n: number) => string
  toast: (msg: string) => void
  onClose: () => void
  onToggleKey: (
    key:
      | 'immuneSmoke'
      | 'immuneAir'
      | 'manualVomit'
      | 'peeEnabled'
      | 'fartEnabled'
      | 'vomitStomachLimit'
      | 'fireSpread'
      | 'radarEnabled',
  ) => void
}) {
  const root = document.createElement('aside')
  root.id = 'devPanel'
  root.className = 'glass'
  root.hidden = true

  let tab: 'air' | 'tools' = 'air'
  let minimized = false
  let drag: { id: number; dx: number; dy: number } | null = null
  let pos: { x: number; y: number } | null = null
  let lastSnapshot: AirSnapshot | null = null
  let lastHtml = ''

  root.innerHTML =
    `<div class="devBar" title="Drag to move · F9 to toggle">` +
    `<span class="devTitle">${ico(Terminal, 14)}<b>DEV</b><small id="devMeta"></small></span>` +
    `<span class="devBarBtns">` +
    `<button type="button" data-dev="min" title="Minimize">${ico(Minimize2, 13)}</button>` +
    `<button type="button" data-dev="close" title="Close (F9)">${ico(X, 13)}</button>` +
    `</span></div>` +
    `<div class="devTabs">` +
    `<button type="button" data-dev="tab-air" class="active">${ico(Wind, 13)}Air Analyzer</button>` +
    `<button type="button" data-dev="tab-tools">${ico(Wrench, 13)}Dev Tools</button>` +
    `</div>` +
    `<div class="devBody" id="devBody"></div>`

  document.body.appendChild(root)

  const body = root.querySelector<HTMLElement>('#devBody')!
  const meta = root.querySelector<HTMLElement>('#devMeta')!
  const minBtn = root.querySelector<HTMLButtonElement>('[data-dev=min]')!

  function clampPos() {
    if (root.hidden || !pos) return
    const r = root.getBoundingClientRect()
    const maxX = Math.max(8, innerWidth - r.width - 8)
    const maxY = Math.max(8, innerHeight - r.height - 8)
    pos.x = Math.min(maxX, Math.max(8, pos.x))
    pos.y = Math.min(maxY, Math.max(8, pos.y))
    root.style.left = pos.x + 'px'
    root.style.top = pos.y + 'px'
    root.style.right = 'auto'
  }

  root.addEventListener('pointerdown', (e) => {
    const t = e.target as Element
    if (t.closest('button') || !t.closest('.devBar')) return
    const r = root.getBoundingClientRect()
    pos = { x: r.left, y: r.top }
    drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top }
    root.classList.add('dragging')
    root.setPointerCapture(e.pointerId)
    clampPos()
    e.preventDefault()
  })
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return
    pos = { x: e.clientX - drag.dx, y: e.clientY - drag.dy }
    clampPos()
  })
  const endDrag = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return
    drag = null
    root.classList.remove('dragging')
  }
  root.addEventListener('pointerup', endDrag)
  root.addEventListener('pointercancel', endDrag)
  window.addEventListener('resize', clampPos)

  function syncTabs() {
    root.classList.toggle('minimized', minimized)
    minBtn.innerHTML = ico(minimized ? Maximize2 : Minimize2, 13)
    for (const el of root.querySelectorAll<HTMLButtonElement>('.devTabs button')) {
      el.classList.toggle('active', el.dataset.dev === 'tab-' + tab)
    }
  }

  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-dev]')
    if (!b) return
    const act = b.dataset.dev!
    if (act === 'close') {
      opts.onClose()
      return
    }
    if (act === 'min') {
      minimized = !minimized
      syncTabs()
      clampPos()
      return
    }
    if (act === 'tab-air' || act === 'tab-tools') {
      tab = act === 'tab-air' ? 'air' : 'tools'
      minimized = false
      lastHtml = ''
      syncTabs()
      render(true)
      return
    }
    if (act === 'pollute') {
      opts.view.devTools.polluteAir()
      opts.toast('DEV · Injected smoke + pee aroma')
    } else if (act === 'ventilate') {
      opts.view.devTools.ventilate()
      opts.toast('DEV · Cabin ventilated & cleared')
    } else if (act === 'nausea-up') {
      opts.view.devTools.addNausea(0.4)
      opts.toast('DEV · Nausea +40%')
    } else if (act === 'nausea-clear') {
      opts.view.devTools.clearNausea()
      opts.toast('DEV · Nausea cleared')
    } else if (act === 'stains-clear') {
      opts.view.devTools.clearStains()
      opts.toast('DEV · All stains cleared')
    } else if (act === 'bladder-fill') {
      opts.view.devTools.fillBladder()
      opts.toast(opts.c.peeEnabled ? 'DEV · Bladder 100%' : 'Peeing is disabled in Settings')
    } else if (act === 'stomach-fill') {
      opts.view.devTools.fillStomach()
      opts.toast('DEV · Stomach 100%')
    } else if (act === 'fire-ignite') {
      opts.view.devTools.igniteCabinFire()
      opts.toast('DEV · Cabin fire ignited! Grab Fire Extinguisher by door')
    } else if (act === 'fire-clear') {
      opts.view.devTools.clearFire()
      opts.toast('DEV · Fire & char cleared')
    } else if (act === 'puke-toggle') {
      const r = opts.view.toggleManualVomit()
      opts.toast(
        r === 'started'
          ? 'Puking… · Press K to stop'
          : r === 'stopped'
            ? 'Stopped puking'
            : r === 'empty'
              ? 'Stomach empty · wait or eat/drink to refill'
              : r === 'disabled'
                ? 'Manual puking is disabled in Settings'
                : 'Cannot puke right now',
      )
    } else if (act === 'fart-do') {
      const r = opts.view.fart()
      opts.toast(
        r.status === 'ok'
          ? r.indoors
            ? 'Pffrt… green haze in cabin'
            : 'Pffrt… carried off by the breeze'
          : r.status === 'disabled'
            ? 'Farting is disabled in Settings'
            : 'Cannot fart right now',
      )
    } else if (act === 'tog-smoke') {
      opts.onToggleKey('immuneSmoke')
    } else if (act === 'tog-air') {
      opts.onToggleKey('immuneAir')
    } else if (act === 'tog-puke') {
      opts.onToggleKey('manualVomit')
    } else if (act === 'tog-pee') {
      opts.onToggleKey('peeEnabled')
    } else if (act === 'tog-fart') {
      opts.onToggleKey('fartEnabled')
    } else if (act === 'tog-stomach') {
      opts.onToggleKey('vomitStomachLimit')
    } else if (act === 'tog-fire') {
      opts.onToggleKey('fireSpread')
    } else if (act === 'tog-radar') {
      opts.onToggleKey('radarEnabled')
    } else if (act === 'copy') {
      const snap = lastSnapshot ?? opts.view.airReport()
      const payload = JSON.stringify(snap, null, 2)
      navigator.clipboard
        ?.writeText(payload)
        .then(() => opts.toast('Air Analyzer JSON copied'))
        .catch(() => opts.toast('Clipboard unavailable'))
    }
    lastHtml = ''
    render(true)
  })

  const pct = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100) + '%'
  const signedRate = (r: number) =>
    (r >= 0 ? '+' : '') + (r * 100).toFixed(1) + '%/s'

  function renderAir(snap: AirSnapshot): string {
    const cl = snap.climate
    const sk = snap.sickness
    const immBadges: string[] = []
    if (sk.immuneAir) immBadges.push('<span class="devPill info">Air Immune</span>')
    if (sk.immuneSmoke) immBadges.push('<span class="devPill info">Smoke Immune</span>')
    if (sk.mode === 0) immBadges.push('<span class="devPill muted">Sickness Off</span>')
    else if (sk.mode === 1) immBadges.push('<span class="devPill muted">Cough Only</span>')
    else immBadges.push('<span class="devPill warn">Auto-Vomit Ready</span>')
    if (opts.c.manualVomit) immBadges.push('<span class="devPill">K Puke</span>')
    if (opts.c.fartEnabled) immBadges.push('<span class="devPill">J Fart</span>')

    const srcPairs: [string, number][] = [
      ['Smell', sk.sources.smell],
      ['Smoke', sk.sources.smoke],
      ['Drink', sk.sources.drink],
      ['Heat', sk.sources.heat],
      ['Food', sk.sources.food],
    ]
    const srcHtml = srcPairs
      .filter(([, v]) => v > 0.001)
      .sort((a, b) => b[1] - a[1])
      .map(
        ([name, v]) =>
          `<span class="devPill warn">${name} +${(v * sk.sens * 100).toFixed(1)}%/s</span>`,
      )
      .join('')

    const predHtml = snap.predictions
      .map(
        (p) =>
          `<div class="devPred tone-${p.tone}">` +
          `<span class="devPredLbl">${p.label}</span>` +
          `<b>${p.value}</b>` +
          `<small>${p.detail}</small>` +
          `</div>`,
      )
      .join('')

    const aromaHtml = snap.aromas.length
      ? `<table class="devTable"><thead><tr><th>Substance</th><th>Amt</th><th>@Head</th><th>t½</th></tr></thead><tbody>` +
        snap.aromas
          .map((a) => {
            const tags: string[] = []
            if (a.ignored) tags.push('<em class="t-info">IMMUNE</em>')
            if (a.overdose > 0) tags.push('<em class="t-danger">OVER</em>')
            if (a.valence < -0.3) tags.push('<em class="t-warn">FOUL</em>')
            if (a.aerosol) tags.push('<em class="t-muted">AERO</em>')
            return (
              `<tr>` +
              `<td><b>${a.name}</b> ${tags.join(' ')}</td>` +
              `<td>${a.amount.toFixed(2)}</td>` +
              `<td>${a.exposure.toFixed(2)}</td>` +
              `<td>${formatEta(a.halfLifeSec)}</td>` +
              `</tr>`
            )
          })
          .join('') +
        `</tbody></table>`
      : `<div class="devEmpty">Clean cabin air · no suspended aromas or fumes</div>`

    return (
      `<div class="devHero tone-${snap.tone}">` +
      `<div class="devScore"><b>${snap.quality}</b><small>AQI</small></div>` +
      `<div class="devHeroMain">` +
      `<div class="devHeroTop"><strong>${snap.grade}</strong><span>${snap.outdoors ? 'Outdoors' : 'Cabin'} · head ${snap.headY.toFixed(2)}m</span></div>` +
      `<div class="devBarTrack"><i style="width:${snap.quality}%"></i></div>` +
      `<div class="devHeroSub">Valence ${snap.aromaProfile.valence >= 0 ? '+' : ''}${snap.aromaProfile.valence.toFixed(2)} · Fog tint ${pct(snap.fog.tintAmt)} · Aerosol ${pct(snap.fog.absorbAmt)}</div>` +
      `</div></div>` +
      `<div class="devSec">Predictions</div>` +
      `<div class="devPredGrid">${predHtml}</div>` +
      `<div class="devSec">Cabin Telemetry</div>` +
      `<div class="devGrid">` +
      `<div><span>Air / Wall</span><b>${opts.temp(cl.air)} / ${opts.temp(cl.wall)}</b></div>` +
      `<div><span>Stones</span><b>${opts.temp(cl.stones)}</b><small>${Math.round(cl.stoneMin)}–${Math.round(cl.stoneMax)}°</small></div>` +
      `<div><span>Humidity</span><b>${Math.round(cl.humidity)}%</b><small>${cl.vapour.toFixed(1)} g/m³</small></div>` +
      `<div><span>Oxygen</span><b>${pct(cl.oxygen)}</b><small>eq ${pct(cl.oxygenEq)} · ${signedRate(cl.oxygenRate)}</small></div>` +
      `<div><span>Smoke / Fire</span><b>${pct(cl.smoke)} / ${pct(cl.fire)}</b><small>stain ${cl.indoorStain.toFixed(2)}</small></div>` +
      `<div><span>Vent / Draft</span><b>${pct(cl.vent)} / ${pct(cl.draft)}</b><small>${cl.doorOpen ? 'Door OPEN' : 'Door shut'} · k=${cl.decayRate.toFixed(2)}</small></div>` +
      `</div>` +
      `<div class="devSec">Body Response & Immunities</div>` +
      `<div class="devMeters">` +
      `<div class="devMRow"><span>Nausea</span><div class="devMTrack"><i class="m-nausea" style="width:${pct(sk.nausea)}"></i></div><b>${pct(sk.nausea)}</b><small>${signedRate(sk.netNauseaRate)}</small></div>` +
      `<div class="devMRow"><span>Irritation</span><div class="devMTrack"><i class="m-irr" style="width:${pct(sk.irritation)}"></i></div><b>${pct(sk.irritation)}</b><small>${signedRate(sk.netIrrRate)}</small></div>` +
      `</div>` +
      `<div class="devPills">${immBadges.join('')}${srcHtml}</div>` +
      `<div class="devSec">Aromas & Gases <small>Bucket: ${snap.bucketDesc}</small></div>` +
      aromaHtml
    )
  }

  function renderTools(): string {
    const c = opts.c
    const tog = (act: string, label: string, on: boolean) =>
      `<button type="button" data-dev="${act}" class="devToolBtn ${on ? 'on' : ''}"><span>${label}</span><b>${on ? 'ON' : 'OFF'}</b></button>`
    return (
      `<div class="devSec">Air & Sickness Testing</div>` +
      `<div class="devToolGrid">` +
      `<button type="button" data-dev="pollute" class="devToolBtn">${ico(Flame, 13)}<span>Pollute air</span></button>` +
      `<button type="button" data-dev="ventilate" class="devToolBtn">${ico(Wind, 13)}<span>Ventilate</span></button>` +
      `<button type="button" data-dev="nausea-up" class="devToolBtn">${ico(Frown, 13)}<span>Nausea +40%</span></button>` +
      `<button type="button" data-dev="nausea-clear" class="devToolBtn">${ico(Sparkles, 13)}<span>Clear nausea</span></button>` +
      `<button type="button" data-dev="stains-clear" class="devToolBtn">${ico(Trash2, 13)}<span>Clear stains</span></button>` +
      `<button type="button" data-dev="puke-toggle" class="devToolBtn">${ico(Frown, 13)}<span>Toggle puke (K)</span></button>` +
      `<button type="button" data-dev="fart-do" class="devToolBtn">${ico(Wind, 13)}<span>Fart (J)</span></button>` +
      `<button type="button" data-dev="stomach-fill" class="devToolBtn">${ico(Droplet, 13)}<span>Fill stomach</span></button>` +
      `<button type="button" data-dev="bladder-fill" class="devToolBtn">${ico(Droplet, 13)}<span>Fill bladder</span></button>` +
      `<button type="button" data-dev="fire-ignite" class="devToolBtn">${ico(Flame, 13)}<span>Ignite cabin fire</span></button>` +
      `<button type="button" data-dev="fire-clear" class="devToolBtn">${ico(Sparkles, 13)}<span>Clear fire & char</span></button>` +
      `<button type="button" data-dev="copy" class="devToolBtn">${ico(Copy, 13)}<span>Copy JSON</span></button>` +
      `</div>` +
      `<div class="devSec">Quick Immunity & Feature Switches</div>` +
      `<div class="devToolGrid">` +
      tog('tog-smoke', 'Smoke immune', c.immuneSmoke) +
      tog('tog-air', 'Bad air immune', c.immuneAir) +
      tog('tog-puke', 'Manual puke (K)', c.manualVomit) +
      tog('tog-stomach', 'Stomach limit', c.vomitStomachLimit) +
      tog('tog-pee', 'Peeing (Z)', c.peeEnabled) +
      tog('tog-fart', 'Farting (J)', c.fartEnabled) +
      tog('tog-fire', 'Fire spread', c.fireSpread) +
      tog('tog-radar', 'Radar mode (T)', c.radarEnabled) +
      `</div>` +
      `<div class="devFoot">${ico(ShieldCheck, 13)}<span>Press <kbd>F9</kbd> anytime to toggle DEV panel. More debug tools coming soon.</span></div>`
    )
  }

  function render(force = false) {
    const show = opts.c.devPanel
    root.hidden = !show
    if (!show) return
    const snap = opts.view.airReport()
    lastSnapshot = snap
    meta.textContent = `${Math.round(opts.view.fps)} FPS · ${snap.grade} ${snap.quality}`
    if (minimized) return
    const html = tab === 'air' ? renderAir(snap) : renderTools()
    if (force || html !== lastHtml) {
      lastHtml = html
      body.innerHTML = html
    }
  }

  syncTabs()

  return {
    render,
    sync() {
      root.hidden = !opts.c.devPanel
      if (opts.c.devPanel) render(true)
    },
  }
}
