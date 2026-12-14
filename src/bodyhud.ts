// Body status HUD (IDEAS.md 0b, A8.2): persistent, keyed rows that fade in
// and out, trend arrows, cause→action chips and a small corner toast stack.
// It extends the vitals panel in main.ts and shares its vRow/vBar look.
import {
  createElement,
  Thermometer,
  Snowflake,
  Droplets,
  Sparkles,
  Flame,
  Waves,
  Sun,
  CloudFog,
  ShieldAlert,
  Trophy,
  HeartPulse,
  type IconNode,
} from 'lucide'
import { warmthAt } from './body'
import { clamp, type Config, type Sauna } from './model'
import { levels, type ProgressSave } from './progress'
import type { Sound } from './audio'

const icon = (i: IconNode, size = 13) =>
  createElement(i, { width: size, height: size, 'stroke-width': 1.75 }).outerHTML

type RowSpec = {
  cls: string
  ico: IconNode
  label: string
  pct: number
  extra?: string
  trend?: string
  tick?: number
  sub?: string
  title?: string
}
type Row = {
  el: HTMLDivElement
  name: HTMLSpanElement
  fill: HTMLElement
  tick: HTMLElement
  pct: HTMLElement
  trend: HTMLElement
  sub: HTMLDivElement
  ico: IconNode | null
  cls: string
  gone: number
  removing: number
}
type ChipKind = 'danger' | 'warn' | 'cool' | 'good' | 'info'
type ChipDef = {
  id: string
  kind: ChipKind
  ico: IconNode
  title: string
  action: string
  danger?: boolean
}
type Chip = { el: HTMLSpanElement; until: number; removing: number }

/** Trend arrow from a %/s rate: ±0.4 single, ±1.5 double (A8.2). */
export const trendArrow = (rate: number) =>
  rate >= 1.5 ? '↑↑' : rate >= 0.4 ? '↑' : rate <= -1.5 ? '↓↓' : rate <= -0.4 ? '↓' : ''

export function createBodyHud(opts: {
  rows: HTMLElement
  chips: HTMLElement
  toasts: HTMLElement
  sound: Sound
  /** Marks a once-ever tip id; returns true the first time only. */
  onceEver: (id: string) => boolean
}) {
  const rows = new Map<string, Row>()
  const chips = new Map<string, Chip>()
  let now = 0
  // 2 s EMAs of derivatives.
  let wPrev = -1,
    wRate = 0,
    cPrev = -1,
    coreRate = 0,
    aPrev = -1,
    aRate = 0,
    sPrev = -1,
    strainRate = 0
  let condFor = 0,
    beat = 0,
    flash = 0,
    lastPhase = ''
  const flags = new Set<string>()
  const chipSeen = new Map<string, number>()

  function makeRow(key: string): Row {
    const el = document.createElement('div')
    el.className = 'vRow vIn'
    el.dataset.k = key
    el.innerHTML =
      '<span class="vIco"></span><span class="vName"></span><div class="vBar"><i></i><s class="vTick" hidden></s></div><b class="vPct"></b><span class="vTrend"></span><div class="vSub" hidden></div>'
    const q = <T extends HTMLElement>(sel: string) => el.querySelector(sel) as T
    const row: Row = {
      el,
      name: q('.vName'),
      fill: q('.vBar i'),
      tick: q('.vTick'),
      pct: q('.vPct'),
      trend: q('.vTrend'),
      sub: q('.vSub'),
      ico: null,
      cls: '',
      gone: 0,
      removing: 0,
    }
    // Insert in canonical order so rows never jump around.
    const order = ['warmth', 'cold', 'hydration', 'alcohol']
    const after = [...rows.entries()]
      .filter(([k]) => order.indexOf(k) > order.indexOf(key))
      .map(([, r]) => r.el)
      .find((e) => e.parentElement === opts.rows)
    opts.rows.insertBefore(el, after ?? null)
    requestAnimationFrame(() => el.classList.remove('vIn'))
    rows.set(key, row)
    return row
  }
  const text = (el: HTMLElement, t: string) => {
    if (el.textContent !== t) el.textContent = t
  }
  function paintRow(key: string, r: RowSpec) {
    const row = rows.get(key) ?? makeRow(key)
    row.gone = 0
    if (row.removing) {
      row.removing = 0
      row.el.classList.remove('vOut')
    }
    const cls = 'vRow ' + r.cls + (r.extra ? ' ' + r.extra : '')
    if (row.cls !== cls) {
      row.cls = cls
      row.el.className = cls
    }
    if (row.ico !== r.ico) {
      row.ico = r.ico
      ;(row.el.firstElementChild as HTMLElement).innerHTML = icon(r.ico)
    }
    text(row.name, r.label)
    const pct = Math.max(0, Math.min(100, Math.round(r.pct)))
    const w = pct + '%'
    if (row.fill.style.width !== w) row.fill.style.width = w
    text(row.pct, pct + '%')
    text(row.trend, r.trend ?? '')
    row.trend.className = 'vTrend' + (r.trend?.startsWith('↓') ? ' down' : '')
    row.tick.hidden = r.tick === undefined
    if (r.tick !== undefined) row.tick.style.left = clamp(r.tick, 0, 100) + '%'
    row.sub.hidden = !r.sub
    if (r.sub) text(row.sub, r.sub)
    if (r.title !== undefined && row.el.title !== r.title) row.el.title = r.title
  }
  function sweepRows(wanted: Set<string>, dt: number) {
    for (const [key, row] of rows) {
      if (wanted.has(key)) continue
      row.gone += dt
      // Linger 3 s after the condition clears, then fade out.
      if (row.gone > 3 && !row.removing) {
        row.removing = now
        row.el.classList.add('vOut')
      }
      if (row.removing && now - row.removing > 0.5) {
        row.el.remove()
        rows.delete(key)
      }
    }
  }
  function paintChips(list: ChipDef[], max: number) {
    const show = list.slice(0, max)
    const ids = new Set(show.map((d) => d.id))
    for (const [id, chip] of chips) {
      if (ids.has(id)) continue
      if (!chip.removing) {
        chip.removing = now
        chip.el.classList.add('vOut')
      } else if (now - chip.removing > 0.35) {
        chip.el.remove()
        chips.delete(id)
      }
    }
    for (const d of show) {
      let chip = chips.get(d.id)
      if (!chip) {
        const el = document.createElement('span')
        el.className = 'vTag vChip vIn k-' + d.kind
        el.innerHTML = `${icon(d.ico, 12)}<b>${d.title}</b><span>${d.action}</span>`
        opts.chips.appendChild(el)
        requestAnimationFrame(() => el.classList.remove('vIn'))
        chip = { el, until: 0, removing: 0 }
        chips.set(d.id, chip)
      } else if (chip.removing) {
        chip.removing = 0
        chip.el.classList.remove('vOut')
      }
      // Keep DOM order equal to priority.
      if (opts.chips.lastElementChild !== chip.el) opts.chips.appendChild(chip.el)
    }
  }

  // Corner toast stack: at most two, 2.6 s each, never near the crosshair.
  function toast(t: string, kind: 'info' | 'gold' | 'warn' = 'info') {
    if (!t) return
    const el = document.createElement('div')
    el.className = 'bodyToast vIn t-' + kind
    el.innerHTML =
      (kind === 'gold' ? icon(Trophy, 14) : kind === 'warn' ? icon(ShieldAlert, 14) : icon(Sparkles, 14)) +
      '<span></span>'
    el.lastElementChild!.textContent = t
    opts.toasts.appendChild(el)
    requestAnimationFrame(() => el.classList.remove('vIn'))
    while (opts.toasts.children.length > 2) opts.toasts.firstElementChild!.remove()
    setTimeout(() => {
      el.classList.add('vOut')
      setTimeout(() => el.remove(), 450)
    }, 2600)
    if (kind === 'gold')
      [0, 1, 2].forEach((i) =>
        opts.sound.tone(660 * [1, 1.26, 1.5][i], 0.32, 0.05, 0.12 * i, false, 0.01),
      )
  }
  const once = (id: string) => {
    if (flags.has(id)) return false
    flags.add(id)
    return true
  }

  return {
    toast,
    /** Felt löyly wave arriving: whoosh + warm flash. */
    wave(amount: number, c: Config) {
      flash = 1
      opts.sound.burst(620, 1.1, Math.min(0.2, 0.05 + amount * 0.004), 0, 0.18)
      if (c.hints && opts.onceEver('tip-loyly'))
        toast('Löyly · feel the wave of humid heat as the steam reaches you')
    },
    /** 0..1 warm flash for the screen tint. */
    get flash() {
      return flash
    },
    /** Per-frame: EMAs, timers, audio cues and one-shot warnings. */
    tick(dt: number, s: Sauna, c: Config) {
      now += dt
      flash = Math.max(0, flash - dt / 0.4)
      const k = 1 - Math.exp(-Math.max(dt, 1e-4) / 2)
      const rate = (prev: number, v: number) => (prev < 0 || dt <= 0 ? 0 : ((v - prev) / dt) * 100)
      if (!s.paused && dt > 0) {
        wRate += (rate(wPrev, s.bodyHeat) - wRate) * k
        coreRate += (rate(cPrev, s.body.core) / 100 - coreRate) * k
        aRate += (rate(aPrev, s.alcohol) - aRate) * k
        strainRate += (rate(sPrev, s.body.strain) - strainRate) * k
      }
      wPrev = s.bodyHeat
      cPrev = s.body.core
      aPrev = s.alcohol
      sPrev = s.body.strain
      condFor = s.body.cond > 80 ? condFor + dt : 0
      if (!c.bodyModel || s.paused) return
      // Warnings reset with each new round.
      const phase = s.tracker.phase
      if (phase === 'Heating' && lastPhase === 'Idle')
        for (const f of ['heat', 'cold', 'glow']) flags.delete(f)
      lastPhase = phase
      const limit = s.heatLimit
      const b = s.body
      if (b.core >= limit + 0.5 && c.overheatFx && once('heat'))
        toast('Overheating · leave the sauna', 'warn')
      if (c.exposureRisk && b.strain >= 0.5 && once('cold'))
        toast('Get dry and warm · towel or sauna', 'warn')
      if (s.impair > 0.5 && b.core > limit && once('drunkhot'))
        toast('Careful: drunk + hot', 'warn')
      if (b.glow > 0.4 && once('glow')) {
        opts.sound.burst(520, 1.2, 0.07, 0, 0.3)
        if (c.hints && opts.onceEver('tip-glow'))
          toast('Glow: the warm rebound after a cold dip')
      }
      if (
        c.hints &&
        s.outdoors &&
        coreRate < -0.002 &&
        b.dTs > 0.05 &&
        b.coldDose > 0.1 &&
        opts.onceEver('tip-afterdrop')
      )
        toast('Afterdrop: your core keeps cooling for a while')
      // Heartbeat when over the limit.
      const over = s.heatOver
      if (over > 0) {
        beat -= dt
        if (beat <= 0) {
          beat = 60 / (88 + 50 * over)
          const v = 0.05 + 0.07 * over
          opts.sound.tone(64, 0.12, v, 0, false, 0.006, 46)
          opts.sound.tone(58, 0.11, v * 0.7, 0.17, false, 0.006, 42)
        }
      } else beat = 0
    },
    /** Rebuild rows and chips (called at the HUD refresh cadence). */
    render(
      s: Sauna,
      c: Config,
      active: boolean,
      detail: boolean,
      fahrenheit: (n: number) => string,
      dt: number,
    ) {
      const wanted = new Set<string>()
      const list: ChipDef[] = []
      const level = detail ? 2 : c.hudBody
      if (active) {
        const b = s.body
        const limit = s.heatLimit
        // Impaired self-assessment: the drunk player feels "ready" late.
        const felt = limit + (s.impair > 0.5 ? 0.2 : 0)
        const warm = s.bodyHeat * 100
        let label = 'Warmth',
          extra = ''
        if (c.bodyModel) {
          if (b.core >= limit + 0.5) {
            label = 'Overheating'
            extra = 'vDanger'
          } else if (b.core >= felt) {
            label = 'Ready to cool'
            extra = 'vReady'
          } else if (b.core >= felt - 0.4) label = 'Warm through'
          else if (!s.outdoors && s.air < 52 && Math.abs(wRate) < 0.4 && b.core < 37.4)
            label = 'Comfortable'
        }
        const tick =
          c.bodyModel && c.hints && !s.outdoors && b.core < limit + 0.5
            ? warmthAt(felt, Math.max(b.skin, 36), s.traits(c).alcohol) * 100
            : undefined
        paintRow('warmth', {
          cls: warm < 20 ? 'vCold' : 'vWarmth',
          ico: b.core >= limit + 0.5 ? Flame : Thermometer,
          label,
          pct: warm,
          extra,
          trend: trendArrow(wRate),
          tick,
          sub:
            c.bodyModel && level >= 2
              ? 'core ' + fahrenheit(b.core) + ' · skin ' + fahrenheit(b.skin)
              : '',
          title: c.bodyModel ? 'Ready to cool at ' + fahrenheit(felt) : '',
        })
        wanted.add('warmth')
        if (level >= 1) {
          // Cold: strain when exposure can hurt, otherwise just the felt chill.
          const strain = c.exposureRisk ? s.cold : 0
          const chill = c.bodyModel ? clamp((20 - b.skin) / 18) : s.cold
          const coldVal = c.exposureRisk ? strain : chill
          if (
            (c.bodyModel && (b.strain > 0.1 || b.skin < 20) && coldVal > 0.02) ||
            (!c.bodyModel && s.cold > 0.18)
          ) {
            const danger = c.exposureRisk && strain > 0.74
            paintRow('cold', {
              cls: 'vCold',
              ico: Snowflake,
              label: coldVal > 0.74 ? 'Freezing' : coldVal > 0.35 ? 'Cold' : 'Chilled',
              pct: coldVal * 100,
              extra: danger ? 'vDanger' : '',
              trend: c.exposureRisk ? trendArrow(strainRate) : '',
              sub: level >= 2 && c.bodyModel ? 'shivering ' + Math.round(b.shiv) + ' W/m²' : '',
            })
            wanted.add('cold')
          }
          const hyd = s.hydration
          if (c.bodyModel && hyd < 0.7) {
            paintRow('hydration', {
              cls: 'vHydra',
              ico: Droplets,
              label: hyd < 0.6 ? 'Thirsty' : 'Hydration',
              pct: hyd * 100,
              sub: level >= 2 ? 'sweated ' + b.sweatL.toFixed(1) + ' L' : '',
            })
            wanted.add('hydration')
          }
          if (s.alcohol >= 0.05 || s.stomach > 0.02) {
            const absorbing = s.stomach > 0.02
            paintRow('alcohol', {
              cls: 'vDrunk',
              ico: Sparkles,
              label: s.alcoholStage || 'Buzz',
              pct: s.alcohol * 100,
              trend: absorbing ? '↑' : trendArrow(aRate * 20),
              sub:
                (absorbing ? 'absorbing ↑' : '') +
                (level >= 2 ? (absorbing ? ' · ' : '') + '≈' + (s.alcohol * 2.2).toFixed(1) + '‰' : ''),
            })
            wanted.add('alcohol')
          }
        }
        if (c.bodyModel) {
          const hint = c.hints
          const add = (on: boolean, d: ChipDef) => {
            if (on) chipSeen.set(d.id, now + 2)
            // Every chip stays at least 2 s.
            if ((chipSeen.get(d.id) ?? 0) > now && (hint || d.danger)) list.push(d)
          }
          add(b.core >= limit + 0.5, {
            id: 'over',
            kind: 'danger',
            ico: Flame,
            title: 'Overheating',
            action: 'leave the sauna now',
            danger: true,
          })
          add(b.shock > 0.3, {
            id: 'shock',
            kind: 'danger',
            ico: Waves,
            title: 'Cold shock',
            action: "breathe, don't dive yet",
            danger: true,
          })
          add(c.exposureRisk && b.strain > 0.6, {
            id: 'freezing',
            kind: 'danger',
            ico: Snowflake,
            title: 'Freezing',
            action: 'get warm now',
            danger: true,
          })
          add(s.impair > 0.5 && b.core > limit - 0.3, {
            id: 'drunkhot',
            kind: 'warn',
            ico: Sparkles,
            title: 'Drunk + hot',
            action: "you'll feel it late",
          })
          add(b.core >= felt && b.core < limit + 0.5, {
            id: 'ready',
            kind: 'good',
            ico: Sun,
            title: 'Ready to cool',
            action: 'step out or dip',
          })
          add(s.outdoors && coreRate < -0.002 && b.dTs > 0.05 && b.coldDose > 0.1, {
            id: 'afterdrop',
            kind: 'cool',
            ico: Thermometer,
            title: 'Afterdrop',
            action: 'towel up, stay warm',
          })
          add(condFor > 0 && condFor < 2.5, {
            id: 'loyly',
            kind: 'warn',
            ico: CloudFog,
            title: 'Löyly hit',
            action: 'steam on your skin',
          })
          add(s.shiver > 0.24, {
            id: 'shiver',
            kind: 'cool',
            ico: Snowflake,
            title: 'Shivering',
            action: s.wetSkin > 0 ? 'get dry and warm' : 'warm up',
          })
          add(b.glow > 0.4, {
            id: 'glow',
            kind: 'good',
            ico: HeartPulse,
            title: 'Glow',
            action: 'nice round, enjoy it',
          })
          add(s.hydration < 0.6, {
            id: 'thirsty',
            kind: 'info',
            ico: Droplets,
            title: 'Thirsty',
            action: 'lost ' + b.sweatL.toFixed(1) + ' L sweat',
          })
        }
      }
      sweepRows(wanted, dt)
      paintChips(list, level === 0 ? 1 : 2)
      // Rows already fading out do not keep an otherwise empty card open.
      return wanted.size > 0 || list.length > 0 || [...rows.values()].some((r) => !r.removing)
    },
    /** `Round 2 · Heat 34% · Cold 21%` once the session's first heat phase is done. */
    meta(s: Sauna, c: Config, p: ProgressSave) {
      if (!c.bodyModel || !c.progression || !s.tracker.warmedOnce) return ''
      const l = levels(p)
      return (
        'Round ' +
        (s.tracker.done + (s.tracker.phase === 'Idle' ? 0 : 1) || 1) +
        ' · Heat ' +
        Math.round(l.heatA * 100) +
        '% · Cold ' +
        Math.round(l.coldA * 100) +
        '%'
      )
    },
    /** Detail lines for the hold-Tab popover. */
    drivers(s: Sauna) {
      const b = s.body
      const w = (n: number) => (n >= 0 ? '+' : '') + Math.round(n * 1.9) + ' W'
      return [
        'Environment ' + w(b.qEnv) + (b.cond > 1 ? ' · Löyly ' + w(b.cond) : ''),
        'Sweat ' + Math.round(b.esw * 1.9) + ' W · dose ' + b.heatDose.toFixed(1) + ' K·min',
        'Adapted · heat ' + Math.round(s.adapt.heatA * 100) + '% · cold ' + Math.round(s.adapt.coldA * 100) + '%',
      ]
    },
  }
}
