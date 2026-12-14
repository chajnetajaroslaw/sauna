import type { Config, Sauna } from './model'
import { sky } from './model'

const SAMPLE_FILES = {
  pissStart: 'sounds/piss_start.mp3',
  pissLoop: 'sounds/piss_loop.mp3',
  pissEnd: 'sounds/piss_end.mp3',
  zipperDown: 'sounds/piss_zipper_down.mp3',
  zipperUp: 'sounds/piss_zipper_up.mp3',
  cough: 'sounds/coughs.mp3',
  vomitStart: 'sounds/vomit_start.mp3',
  vomitLoop: 'sounds/vomit_loop.mp3',
  vomitEnd: 'sounds/vomit_end.mp3',
  tapSplash: 'sounds/tap_splash.mp3',
  glassBreak: 'sounds/glass_break.mp3',
  fart1: 'sounds/fart1.mp3',
  fart2: 'sounds/fart2.mp3',
  fart3: 'sounds/fart3.mp3',
  fart4: 'sounds/fart4.mp3',
} as const

const FART_IDS: readonly SampleId[] = ['fart1', 'fart2', 'fart3', 'fart4']

type SampleId = keyof typeof SAMPLE_FILES

type LoopStream = {
  gain: GainNode
  startSrc?: AudioBufferSourceNode
  startGain?: GainNode
  loopSrc?: AudioBufferSourceNode
  loopGain?: GainNode
  loopStartAt: number
}

const SAMPLE_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
  './'

export const tracks = [
  {
    name: 'Still Water',
    sub: 'Felt keys · Slow ambient',
    beat: 1.04,
    notes: [
      50, 57, 64, 69, 66, 57, 62, 69, 47, 54, 62, 66, 69, 62, 54, 61, 43, 50,
      59, 62, 69, 66, 62, 59, 45, 52, 59, 61, 64, 69, 71, 64,
    ],
  },
  {
    name: 'Midnight Sun',
    sub: 'Glass bells · Nordic minimal',
    beat: 0.68,
    notes: [
      57, 64, 71, 73, 76, 71, 64, 69, 52, 59, 64, 71, 76, 78, 71, 64, 54, 61,
      69, 73, 76, 81, 73, 69, 50, 57, 64, 69, 71, 76, 69, 64,
    ],
  },
  {
    name: 'Forest Floor',
    sub: 'Warm pads · Deep drone',
    beat: 1.72,
    notes: [
      40, 47, 55, 59, 62, 59, 55, 47, 36, 43, 52, 59, 64, 59, 55, 52, 43, 50,
      57, 62, 66, 62, 59, 57, 38, 45, 54, 57, 64, 62, 57, 54,
    ],
  },
]
export class Sound {
  ctx?: AudioContext
  amb!: GainNode
  music!: GainNode
  fire!: GainNode
  wind!: GainNode
  peeGain!: GainNode
  peeFilter!: BiquadFilterNode
  peeSizzle!: GainNode
  /** Steered ladle: stone hiss (band-passed noise) and a low trickle. */
  ladleHiss?: GainNode
  ladleHissFilter?: BiquadFilterNode
  ladleTrickle?: GainNode
  extGain?: GainNode
  extFilter?: BiquadFilterNode
  ladleTick = 0
  ladleWasPouring = false
  noise!: AudioBuffer
  track = -1
  note = 0
  cough = 0
  peeTick = 0
  next = 0
  muted = false
  private rawSamples: Partial<Record<SampleId, Promise<ArrayBuffer | null>>> = {}
  private samplePromises: Partial<Record<SampleId, Promise<AudioBuffer | null>>> = {}
  private samples: Partial<Record<SampleId, AudioBuffer | null>> = {}
  private peeStream?: LoopStream
  private peePlaying = false
  private vomitStream?: LoopStream
  private vomitPlaying = false
  private tapStream?: { src: AudioBufferSourceNode; gain: GainNode }
  private tapPlaying = false
  private coughUntil = 0
  private lastFart = -1

  constructor() {
    this.prefetchSamples()
  }

  private prefetchSamples() {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return
    for (const [id, rel] of Object.entries(SAMPLE_FILES) as [SampleId, string][]) {
      if (this.rawSamples[id]) continue
      this.rawSamples[id] = fetch(`${SAMPLE_BASE}${rel}`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null)
    }
  }

  private decodeSamples() {
    const a = this.ctx
    if (!a) return
    this.prefetchSamples()
    for (const id of Object.keys(SAMPLE_FILES) as SampleId[]) {
      if (this.samplePromises[id]) continue
      const raw = this.rawSamples[id]
      if (!raw) continue
      this.samplePromises[id] = raw
        .then((buf) => (buf ? a.decodeAudioData(buf.slice(0)) : null))
        .then((decoded) => {
          this.samples[id] = decoded
          return decoded
        })
        .catch(() => {
          this.samples[id] = null
          return null
        })
    }
  }

  private playBuffer(
    buf: AudioBuffer,
    gain = 1,
    rate = 1,
    offset = 0,
    maxDur?: number,
  ) {
    if (!this.ctx) return
    const a = this.ctx
    const now = a.currentTime + offset
    const src = a.createBufferSource()
    const g = a.createGain()
    src.buffer = buf
    src.playbackRate.value = rate
    g.gain.setValueAtTime(gain, now)
    if (maxDur !== undefined && maxDur < buf.duration / rate) {
      const fade = Math.min(0.08, maxDur * 0.25)
      g.gain.setValueAtTime(gain, now + Math.max(0, maxDur - fade))
      g.gain.exponentialRampToValueAtTime(0.0001, now + maxDur)
      src.connect(g).connect(this.amb)
      src.start(now)
      src.stop(now + maxDur + 0.01)
    } else {
      src.connect(g).connect(this.amb)
      src.start(now)
    }
  }

  private playSample(
    id: SampleId,
    gain = 1,
    rate = 1,
    maxDur?: number,
    fallback?: () => void,
  ) {
    if (!this.ctx) return
    const ready = this.samples[id]
    if (ready) {
      this.playBuffer(ready, gain, rate, 0, maxDur)
      return
    }
    if (ready === null) {
      fallback?.()
      return
    }
    const p = this.samplePromises[id]
    if (!p) {
      fallback?.()
      return
    }
    const requestedAt = this.ctx.currentTime
    void p.then((buf) => {
      if (!this.ctx) return
      if (buf && this.ctx.currentTime - requestedAt < 0.35) {
        this.playBuffer(buf, gain, rate, 0, maxDur)
      } else if (!buf) {
        fallback?.()
      }
    })
  }

  private startLoopStream(
    startId: SampleId,
    loopId: SampleId,
    initialGain: number,
  ): LoopStream | undefined {
    const a = this.ctx
    if (!a) return undefined
    const startBuf = this.samples[startId]
    const loopBuf = this.samples[loopId]
    if (!startBuf && !loopBuf) return undefined

    const now = a.currentTime
    const gain = a.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(Math.max(0.0001, initialGain), now + 0.025)
    gain.connect(this.amb)

    const stream: LoopStream = { gain, loopStartAt: now }

    if (startBuf) {
      const startSrc = a.createBufferSource()
      const startGain = a.createGain()
      startSrc.buffer = startBuf
      startGain.gain.setValueAtTime(1, now)
      startSrc.connect(startGain).connect(gain)

      const xfade = Math.min(0.06, startBuf.duration * 0.15)
      const loopAt = now + Math.max(0.01, startBuf.duration - xfade)
      stream.startSrc = startSrc
      stream.startGain = startGain
      stream.loopStartAt = loopAt
      startSrc.start(now)

      if (loopBuf) {
        startGain.gain.setValueAtTime(1, loopAt)
        startGain.gain.linearRampToValueAtTime(0.0001, loopAt + xfade)
        startSrc.stop(loopAt + xfade + 0.015)

        const loopSrc = a.createBufferSource()
        const loopGain = a.createGain()
        const inset = Math.min(0.04, loopBuf.duration * 0.1)
        loopSrc.buffer = loopBuf
        loopSrc.loop = true
        loopSrc.loopStart = inset
        loopSrc.loopEnd = Math.max(inset + 0.05, loopBuf.duration - inset)
        loopGain.gain.setValueAtTime(0.0001, now)
        loopGain.gain.setValueAtTime(0.0001, loopAt)
        loopGain.gain.linearRampToValueAtTime(1, loopAt + xfade)
        loopSrc.connect(loopGain).connect(gain)
        loopSrc.start(loopAt, inset)
        stream.loopSrc = loopSrc
        stream.loopGain = loopGain
      }
    } else if (loopBuf) {
      const loopSrc = a.createBufferSource()
      const loopGain = a.createGain()
      const inset = Math.min(0.04, loopBuf.duration * 0.1)
      loopSrc.buffer = loopBuf
      loopSrc.loop = true
      loopSrc.loopStart = inset
      loopSrc.loopEnd = Math.max(inset + 0.05, loopBuf.duration - inset)
      loopGain.gain.setValueAtTime(1, now)
      loopSrc.connect(loopGain).connect(gain)
      loopSrc.start(now, inset)
      stream.loopSrc = loopSrc
      stream.loopGain = loopGain
    }
    return stream
  }

  private stopLoopStream(stream: LoopStream | undefined, fade = 0.055) {
    if (!stream || !this.ctx) return
    const now = this.ctx.currentTime
    const cur = Math.max(0.0001, stream.gain.gain.value)
    stream.gain.gain.cancelScheduledValues(now)
    stream.gain.gain.setValueAtTime(cur, now)
    stream.gain.gain.exponentialRampToValueAtTime(0.0001, now + fade)
    try {
      stream.startSrc?.stop(now + fade + 0.015)
    } catch {}
    if (stream.loopSrc) {
      if (now + fade < stream.loopStartAt) {
        try {
          stream.loopGain?.disconnect()
          stream.loopSrc.stop(stream.loopStartAt)
        } catch {}
      } else {
        try {
          stream.loopSrc.stop(now + fade + 0.015)
        } catch {}
      }
    }
  }

  private stopTapLoop(fade = 0.07) {
    if (!this.tapStream || !this.ctx) {
      this.tapStream = undefined
      this.tapPlaying = false
      return
    }
    const { src, gain } = this.tapStream
    this.tapStream = undefined
    this.tapPlaying = false
    const now = this.ctx.currentTime
    const cur = Math.max(0.0001, gain.gain.value)
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(cur, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + fade)
    try {
      src.stop(now + fade + 0.015)
    } catch {}
  }

  /** Silence continuous sample streams immediately (e.g. on scene reset). */
  stopStreams() {
    this.stopLoopStream(this.peeStream, 0.04)
    this.peeStream = undefined
    this.peePlaying = false
    this.stopLoopStream(this.vomitStream, 0.04)
    this.vomitStream = undefined
    this.vomitPlaying = false
    this.stopTapLoop(0.04)
  }

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const a = (this.ctx = new AudioContext())
    this.music = a.createGain()
    this.amb = a.createGain()
    this.music.gain.value = 0
    this.amb.gain.value = 0
    const master = a.createDynamicsCompressor()
    master.connect(a.destination)
    this.amb.connect(master)
    this.music.connect(master)
    this.noise = a.createBuffer(1, 2 * a.sampleRate, a.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const bed = (freq: number) => {
      const source = a.createBufferSource(),
        filter = a.createBiquadFilter(),
        gain = a.createGain()
      gain.gain.value = 0
      source.buffer = this.noise
      source.loop = true
      filter.type = 'lowpass'
      filter.frequency.value = freq
      source.connect(filter).connect(gain).connect(this.amb)
      source.start()
      return gain
    }
    this.fire = bed(330)
    this.wind = bed(680)
    const peeSrc = a.createBufferSource()
    this.peeFilter = a.createBiquadFilter()
    this.peeGain = a.createGain()
    peeSrc.buffer = this.noise
    peeSrc.loop = true
    this.peeFilter.type = 'bandpass'
    this.peeFilter.frequency.value = 1850
    this.peeFilter.Q.value = 1.6
    this.peeGain.gain.value = 0
    peeSrc.connect(this.peeFilter).connect(this.peeGain).connect(this.amb)
    peeSrc.start()

    const sizSrc = a.createBufferSource()
    const sizFilter = a.createBiquadFilter()
    this.peeSizzle = a.createGain()
    sizSrc.buffer = this.noise
    sizSrc.loop = true
    sizFilter.type = 'bandpass'
    sizFilter.frequency.value = 4150
    sizFilter.Q.value = 0.85
    this.peeSizzle.gain.value = 0
    sizSrc.connect(sizFilter).connect(this.peeSizzle).connect(this.amb)
    sizSrc.start()

    const hissSrc = a.createBufferSource()
    this.ladleHissFilter = a.createBiquadFilter()
    this.ladleHiss = a.createGain()
    hissSrc.buffer = this.noise
    hissSrc.loop = true
    this.ladleHissFilter.type = 'bandpass'
    this.ladleHissFilter.frequency.value = 2600
    this.ladleHissFilter.Q.value = 0.7
    this.ladleHiss.gain.value = 0
    hissSrc.connect(this.ladleHissFilter).connect(this.ladleHiss).connect(this.amb)
    hissSrc.start()
    const trickleSrc = a.createBufferSource()
    const trickleFilter = a.createBiquadFilter()
    this.ladleTrickle = a.createGain()
    trickleSrc.buffer = this.noise
    trickleSrc.loop = true
    trickleFilter.type = 'bandpass'
    trickleFilter.frequency.value = 900
    trickleFilter.Q.value = 1.4
    this.ladleTrickle.gain.value = 0
    trickleSrc.connect(trickleFilter).connect(this.ladleTrickle).connect(this.amb)
    trickleSrc.start()

    const extSrc = a.createBufferSource()
    this.extFilter = a.createBiquadFilter()
    this.extGain = a.createGain()
    extSrc.buffer = this.noise
    extSrc.loop = true
    this.extFilter.type = 'bandpass'
    this.extFilter.frequency.value = 2400
    this.extFilter.Q.value = 0.65
    this.extGain.gain.value = 0
    extSrc.connect(this.extFilter).connect(this.extGain).connect(this.amb)
    extSrc.start()
    this.decodeSamples()
  }
  /** Pressurized CO2/foam rush while spraying the fire extinguisher. */
  updateExtinguisher(active: boolean, charge: number) {
    if (!this.ctx || !this.extGain || !this.extFilter) return
    const now = this.ctx.currentTime
    if (!active || charge <= 0.005) {
      this.extGain.gain.setTargetAtTime(0, now, 0.045)
      return
    }
    const p = 0.45 + 0.55 * charge
    this.extFilter.frequency.setTargetAtTime(1600 + 1850 * p, now, 0.05)
    this.extGain.gain.setTargetAtTime(0.32 * p, now, 0.03)
  }
  /** Sonar harmonic pulse when toggling Radar / Sense mode. */
  radarPing(on: boolean) {
    this.start()
    if (!this.ctx) return
    if (on) {
      this.tone(540, 0.22, 0.055, 0, false, 0.008, 860)
      this.tone(1080, 0.34, 0.028, 0.04, false, 0.01, 1320)
    } else {
      this.tone(720, 0.16, 0.042, 0, false, 0.006, 420)
    }
  }
  /** Warm musical chime for Breathing QTE hits (or gentle low thud on miss). */
  breathChime(hz: number, perfect: boolean, streak: number) {
    this.start()
    if (!this.ctx) return
    if (streak <= 0) {
      this.tone(175, 0.14, 0.04, 0, false, 0.01, 130)
      return
    }
    this.tone(hz, perfect ? 0.42 : 0.24, perfect ? 0.065 : 0.042, 0, false, 0.012, hz * 1.005)
    if (perfect) {
      this.tone(hz * 1.5, 0.36, 0.032, 0.035, false, 0.012, hz * 1.505)
      if (streak >= 3) this.tone(hz * 2, 0.44, 0.022, 0.07, false, 0.015, hz * 2.01)
    }
  }
  /**
   * Steered ladle: flow in ml/s, boil rate in ml/s, temperature of the stone
   * being hit (0 = none). Hotter stones give a brighter, louder hiss.
   */
  updateLadle(flow: number, boil: number, hitTemp: number, dt: number) {
    if (!this.ctx || !this.ladleHiss || !this.ladleHissFilter || !this.ladleTrickle)
      return
    const now = this.ctx.currentTime
    const gain = boil > 0.5 ? Math.min(0.75, 0.1 + boil / 140) : 0
    this.ladleHiss.gain.setTargetAtTime(gain, now, 0.05)
    if (hitTemp > 0)
      this.ladleHissFilter.frequency.setTargetAtTime(
        Math.min(4800, Math.max(1400, 1400 + 9 * (hitTemp - 100))),
        now,
        0.06,
      )
    // Cold or flooded stones: water just trickles and splashes.
    const dead = flow > 0 && (hitTemp < 120 || boil < flow * 0.3)
    this.ladleTrickle.gain.setTargetAtTime(
      flow > 0 ? (dead ? 0.22 : 0.06) * Math.min(1, flow / 160) : 0,
      now,
      0.05,
    )
    // Wood creak when the cup starts to tip.
    if (flow > 0 && !this.ladleWasPouring) this.tone(170, 0.09, 0.02, 0, false, 0.01, 120)
    this.ladleWasPouring = flow > 0
    // Crackle ticks off very hot stones.
    this.ladleTick -= dt
    if (hitTemp > 220 && boil > 2 && this.ladleTick <= 0) {
      this.ladleTick = -Math.log(Math.random() + 1e-6) / Math.max(0.5, 0.06 * boil)
      this.burst(3800 + Math.random() * 1600, 0.05, 0.05 + Math.min(0.08, boil / 1500))
    }
  }
  burst(freq: number, dur: number, vol: number, delay = 0, attack = 0.006) {
    if (!this.ctx) return
    const a = this.ctx,
      source = a.createBufferSource(),
      filter = a.createBiquadFilter(),
      g = a.createGain(),
      t = a.currentTime + delay
    source.buffer = this.noise
    source.loop = true
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(freq, t)
    filter.frequency.exponentialRampToValueAtTime(freq * 0.56, t + dur)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    source.connect(filter).connect(g).connect(this.amb)
    source.start(t)
    source.stop(t + dur)
  }
  tone(
    hz: number,
    duration: number,
    level: number,
    offset = 0,
    melody = false,
    attack = 0.012,
    end = hz,
  ) {
    if (!this.ctx) return
    const a = this.ctx,
      osc = a.createOscillator(),
      gain = a.createGain(),
      t = a.currentTime + offset
    osc.frequency.setValueAtTime(hz, t)
    osc.frequency.exponentialRampToValueAtTime(end, t + duration)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(level, t + attack)
    gain.gain.exponentialRampToValueAtTime(0.00005, t + duration)
    osc.connect(gain).connect(melody ? this.music : this.amb)
    osc.start(t)
    osc.stop(t + duration)
  }
  play(id: number) {
    this.start()
    this.track = id
    this.next = 0
    this.note = 0
  }
  cue(key: string, s: Sauna) {
    this.start()
    if (key === 'wood' || key === 'light') {
      this.tone(885, 0.21, 0.03, 0.08, false, 0.024, 1179)
      this.burst(560, 0.185, 0.23, 1.45)
      this.tone(241, 0.16, 0.07, 1.46, false, 0.004, 134)
    }
    if (key === 'light') {
      this.burst(5400, 0.49, 0.42)
      this.burst(540, 0.94, 0.55, 0.09, 0.13)
    }
    if (key === 'wood')
      for (const t of [0.39, 0.71, 0.83]) {
        this.burst(520, 0.27, 0.54, t)
        this.tone(169, 0.192, 0.15, t, false, 0.007, 75)
      }
    if (key === 'pour') {
      const d = 0.76
      for (let i = 0; i < 19; i++) {
        const hz = 410 + Math.random() * 770
        this.tone(hz, 0.093, 0.017, d + i * 0.039, false, 0.015, hz * 1.67)
        this.burst(1630, 0.17, 0.075, d + i * 0.04)
      }
      if (s.stones > 100)
        this.burst(
          3780,
          3.98,
          0.44 * Math.min(1, (s.stones - 98) / 80) * Math.sqrt(s.amount / 200),
          0.91,
          0.37,
        )
    }
    if (key === 'refill') {
      if (s.refillLeft > 0) {
        // Continuous tap stream is driven in update() while s.refillLeft > 0.
        if (this.samples.tapSplash === null) {
          for (let i = 0; i < 36; i++) {
            const hz = 410 + Math.random() * 770
            this.tone(hz, 0.093, 0.017, i * 0.039, false, 0.015, hz * 1.67)
            this.burst(1630, 0.17, 0.075, i * 0.04)
          }
        }
      } else {
        this.tapSplash(0.75, 0.85)
      }
    }
  }
  /** Play a random fart clip (never repeating the exact same one back-to-back). */
  fart() {
    this.start()
    if (!this.ctx) return
    let idx = Math.floor(Math.random() * FART_IDS.length)
    if (FART_IDS.length > 1 && idx === this.lastFart)
      idx = (idx + 1 + Math.floor(Math.random() * (FART_IDS.length - 1))) % FART_IDS.length
    this.lastFart = idx
    const rate = 0.94 + Math.random() * 0.14
    this.playSample(FART_IDS[idx], 0.8, rate, undefined, () => {
      this.tone(86, 0.32, 0.09, 0, false, 0.015, 52)
      this.burst(340, 0.28, 0.28, 0.01, 0.02)
    })
  }
  /** Short tap / water splash (rinsing towel under tap or pouring melted water). */
  tapSplash(vol = 0.72, maxDur?: number) {
    this.start()
    if (!this.ctx) return
    this.playSample('tapSplash', vol, 0.96 + Math.random() * 0.08, maxDur, () => {
      this.burst(1250, 0.45, 0.2)
    })
  }
  /** Glass bottle shattering on impact (sample with synthesized fallback). */
  glassBreak(vol = 0.86) {
    this.start()
    if (!this.ctx) return
    this.playSample('glassBreak', vol, 0.94 + Math.random() * 0.14, undefined, () => {
      this.burst(4100, 0.51, 0.59)
      for (let i = 0; i < 8; i++)
        this.tone(
          1380 + Math.random() * 2400,
          0.22,
          0.046,
          0.032 * i,
          false,
          0.002,
          920 + Math.random() * 1100,
        )
    })
  }
  cigLight() {
    this.start()
    // Flint spark wheel click + butane catch + initial tobacco crackle.
    this.burst(6200, 0.045, 0.28, 0, 0.002)
    this.tone(3600, 0.032, 0.045, 0, false, 0.002, 1800)
    this.burst(740, 0.28, 0.24, 0.08, 0.035)
    this.burst(3900, 0.22, 0.14, 0.16, 0.015)
  }
  cigCrackle(intensity = 0.8) {
    if (!this.ctx) return
    // Subtle airy suction + papery tobacco micro-crackles.
    this.burst(1650 + Math.random() * 550, 0.14, 0.055 * intensity, 0, 0.025)
    const pops = Math.random() < 0.65 ? 2 : 1
    for (let i = 0; i < pops; i++) {
      this.burst(
        3400 + Math.random() * 3400,
        0.022 + Math.random() * 0.026,
        (0.06 + Math.random() * 0.09) * intensity,
        i * (0.025 + Math.random() * 0.035),
        0.002,
      )
    }
  }
  cigExhale(intensity = 0.8) {
    if (!this.ctx) return
    // Silky relaxing breathy exhale sweep.
    this.burst(980, 0.56, 0.115 * intensity, 0, 0.07)
    this.burst(460, 0.48, 0.075 * intensity, 0.03, 0.09)
  }
  cigRing(combo = 1) {
    this.start()
    const boost = 1 + Math.min(combo - 1, 5) * 0.08
    this.tone(225 * boost, 0.125, 0.052, 0, false, 0.008, 102 * boost)
    this.burst(1150 * boost, 0.16, 0.11, 0.005, 0.012)
  }
  cigAshFlick() {
    this.start()
    this.burst(2950, 0.048, 0.15, 0, 0.003)
    this.tone(680, 0.042, 0.032, 0, false, 0.002, 290)
  }
  cigCough(heavy = false) {
    this.start()
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (now < this.coughUntil) return
    const rate = heavy ? 0.9 + Math.random() * 0.08 : 0.96 + Math.random() * 0.1
    const buf = this.samples.cough
    const dur = buf ? buf.duration / rate : 0.73
    this.coughUntil = now + dur * 0.72
    this.playSample('cough', heavy ? 0.85 : 0.65, rate, undefined, () => {
      const pitch = 135 + Math.random() * 28
      this.burst(590 + Math.random() * 140, 0.26, heavy ? 0.56 : 0.42, 0, 0.008)
      this.burst(1850 + Math.random() * 350, 0.19, heavy ? 0.28 : 0.2, 0.012, 0.006)
      this.tone(pitch, 0.17, heavy ? 0.095 : 0.07, 0, false, 0.008, pitch * 0.55)
      if (heavy) {
        this.tone(1480, 0.42, 0.016, 0.18, false, 0.1, 1140)
      }
    })
  }
  /** Continuous-feeling rubbing on glass: call every ~0.1 s while wiping. */
  wipe(speed = 0.5, wet = 0.5) {
    if (!this.ctx) return
    this.start()
    const v = Math.min(1, speed)
    // Wetter glass is squishier and lower; dry glass squeaks higher.
    const hz = 1200 + (1 - wet) * 1200 + Math.random() * 160
    this.burst(hz, 0.13, 0.035 + 0.09 * v, 0, 0.03)
    if (Math.random() < 0.25 + 0.3 * (1 - wet) * v)
      this.tone(hz * 1.9, 0.05, 0.012 + 0.02 * v, 0, false, 0.01, hz * 2.3)
  }
  /** Water meeting hot stone: a bright crack that gets sharper with temperature. */
  hiss(power = 0.5, temp = 140) {
    if (!this.ctx) return
    this.start()
    const heat = Math.min(1, Math.max(0, (temp - 98) / 90))
    this.burst(3200 + 2400 * heat, 0.09 + 0.12 * power, 0.12 + 0.3 * power * (0.6 + 0.4 * heat), 0, 0.002)
    this.burst(1900 + 1400 * heat, 0.35 + 0.5 * power, 0.1 + 0.18 * power, 0.02, 0.03)
  }
  /** Pre-vomit throat spasm. */
  retch() {
    this.start()
    if (!this.ctx) return
    this.tone(110, 0.55, 0.07, 0, false, 0.04, 70)
    this.burst(900, 0.5, 0.3, 0.05, 0.12)
    this.burst(420, 0.22, 0.34, 0.5, 0.02)
  }
  /** Nervous swallow. */
  gulp() {
    this.start()
    this.tone(260, 0.09, 0.07, 0, false, 0.01, 150)
    this.burst(700, 0.1, 0.14, 0.02, 0.01)
  }
  /** Wet cartoon splat, tuned by what it hit. */
  splat(surface = 'wood') {
    this.start()
    const hard = surface === 'stones' ? 1 : surface === 'wood' ? 0.4 : 0
    this.burst(260 + 200 * hard, 0.2, 0.3, 0, 0.004)
    this.burst(900, 0.12, 0.16, 0.03, 0.004)
    this.tone(120, 0.18, 0.08, 0, false, 0.008, 55)
    if (surface === 'stones') this.burst(4200, 0.6, 0.3, 0.05, 0.01)
  }
  cigSnap(charge = 0.5) {
    this.start()
    const p = 0.75 + charge * 0.6
    // Crisp thumb-and-finger SNAP + fast air zip!
    this.burst(4200, 0.036, 0.42 * p, 0, 0.0015)
    this.tone(1280 + charge * 320, 0.045, 0.15 * p, 0, false, 0.0015, 250)
    this.burst(1950 + charge * 900, 0.12, 0.15 * p, 0.018, 0.01)
  }
  cigSizzle() {
    this.start()
    this.burst(4900, 0.44, 0.27, 0, 0.015)
    this.burst(2400, 0.32, 0.14, 0.04, 0.02)
  }
  /** Continuous vomit stream: vomit_start -> vomit_loop -> vomit_end. */
  updateVomit(active: boolean) {
    if (!this.ctx) return
    if (active) {
      if (!this.vomitPlaying) {
        this.vomitPlaying = true
        this.stopLoopStream(this.vomitStream, 0.03)
        this.vomitStream = this.startLoopStream('vomitStart', 'vomitLoop', 0.8)
      } else if (!this.vomitStream && (this.samples.vomitStart || this.samples.vomitLoop)) {
        this.vomitStream = this.startLoopStream('vomitStart', 'vomitLoop', 0.8)
      }
    } else if (this.vomitPlaying) {
      this.vomitPlaying = false
      this.stopLoopStream(this.vomitStream, 0.06)
      this.vomitStream = undefined
      this.playSample('vomitEnd', 0.8)
    }
  }
  zipper(open: boolean) {
    this.start()
    if (!this.ctx) return
    this.playSample(open ? 'zipperDown' : 'zipperUp', 0.78, 1, undefined, () => {
      const steps = 11
      for (let i = 0; i < steps; i++) {
        const u = i / (steps - 1)
        const f = open ? 1550 + u * 2650 : 4100 - u * 2450
        const delay = i * 0.017
        this.burst(f, 0.022, 0.14 + 0.05 * Math.sin(u * Math.PI), delay, 0.002)
        this.tone(f * 0.48, 0.018, 0.018, delay, false, 0.002, f * 0.56)
      }
    })
  }
  updatePee(
    active: boolean,
    pressure: number,
    surface: string,
    stoneHeat: number,
    dt: number,
    boost = false,
  ) {
    if (!this.ctx || !this.peeGain || !this.peeSizzle) return
    const now = this.ctx.currentTime
    if (!active || pressure < 0.04) {
      if (this.peePlaying) {
        this.peePlaying = false
        this.stopLoopStream(this.peeStream, 0.055)
        this.peeStream = undefined
        this.playSample('pissEnd', 0.82)
      }
      this.peeGain.gain.setTargetAtTime(0, now, 0.05)
      this.peeSizzle.gain.setTargetAtTime(0, now, 0.08)
      return
    }
    const boostGain = boost ? 1.18 : 1
    const sampleVol = (0.58 + 0.48 * Math.min(1.3, pressure)) * boostGain
    if (!this.peePlaying) {
      this.peePlaying = true
      this.stopLoopStream(this.peeStream, 0.03)
      this.peeStream = this.startLoopStream('pissStart', 'pissLoop', sampleVol)
    } else if (!this.peeStream && (this.samples.pissStart || this.samples.pissLoop)) {
      this.peeStream = this.startLoopStream('pissStart', 'pissLoop', sampleVol)
    }

    const usingSamples = !!this.peeStream
    if (this.peeStream) {
      this.peeStream.gain.gain.setTargetAtTime(sampleVol, now, 0.04)
      if (this.peeStream.loopSrc && now >= this.peeStream.loopStartAt) {
        const rate = 0.94 + 0.12 * Math.min(1.3, pressure) + (boost ? 0.07 : 0)
        this.peeStream.loopSrc.playbackRate.setTargetAtTime(rate, now, 0.06)
      }
    }

    const freqMap: Record<string, number> = {
      snow: 2450,
      stones: 3150,
      tubStove: 3050,
      water: 1350,
      bucket: 1080,
      snowPot: 1180,
      wood: 1550,
      ground: 1900,
    }
    const baseFreq = freqMap[surface] ?? 1750
    const pitch = baseFreq * (0.8 + 0.38 * pressure) * (boost ? 1.18 : 1)
    this.peeFilter.frequency.setTargetAtTime(pitch, now, 0.04)
    const fallbackVol =
      (surface === 'snow'
        ? 0.21
        : surface === 'water' || surface === 'bucket' || surface === 'snowPot'
          ? 0.28
          : surface === 'stones'
            ? 0.29
            : 0.22) *
      (0.35 + 0.85 * pressure) *
      (boost ? 1.25 : 1)
    // Keep synthetic bed silent once real pee samples are playing; keep stone sizzle & subtle surface hits.
    this.peeGain.gain.setTargetAtTime(usingSamples ? 0 : fallbackVol, now, 0.04)
    const sizzleVol =
      surface === 'stones' && stoneHeat > 0.05
        ? Math.min(0.68, 0.24 + stoneHeat * 0.44) * (0.4 + 0.75 * pressure)
        : surface === 'tubStove' && stoneHeat > 0.1
          ? 0.42 * pressure
          : 0
    this.peeSizzle.gain.setTargetAtTime(sizzleVol, now, 0.05)

    // Subtle surface impact accents (water splashes / hot stone crackles) layered gently with the stream.
    this.peeTick -= dt
    if (this.peeTick <= 0) {
      this.peeTick = 0.032 + Math.random() * 0.042
      const texScale = usingSamples ? 0.45 : 1
      if (surface === 'water' || surface === 'bucket' || surface === 'snowPot') {
        const hz = 480 + Math.random() * 760 + (surface === 'bucket' ? 160 : surface === 'snowPot' ? 240 : 0)
        this.tone(hz, 0.075, 0.028 * pressure * texScale, 0, false, 0.006, hz * 1.55)
        this.burst(1250 + Math.random() * 550, 0.06, 0.075 * pressure * texScale, 0, 0.005)
      } else if (surface === 'stones' && stoneHeat > 0.08) {
        this.burst(
          3500 + Math.random() * 1700,
          0.18,
          0.18 * stoneHeat * pressure,
          0,
          0.01,
        )
      } else if (!usingSamples && surface === 'snow') {
        this.burst(
          2500 + Math.random() * 1100,
          0.085,
          0.078 * pressure,
          0,
          0.006,
        )
      } else if (!usingSamples && (surface === 'wood' || surface === 'ground')) {
        this.burst(
          1350 + Math.random() * 650,
          0.065,
          0.072 * pressure,
          0,
          0.005,
        )
      }
    }
  }
  peeRelief() {
    if (!this.ctx) return
    // Warm satisfied sigh of relief after emptying a full bladder.
    this.burst(720, 0.68, 0.12, 0.04, 0.08)
    this.tone(195, 0.5, 0.038, 0.05, false, 0.06, 128)
  }
  update(c: Config, s: Sauna, dt: number, speakerGain = 1) {
    if (!this.ctx) return
    const a = this.ctx,
      now = a.currentTime
    for (const [gain, level] of [
      [this.amb, this.muted || s.paused ? 0 : c.volume],
      [this.music, this.muted || this.track < 0 ? 0 : c.music * speakerGain],
      [
        this.fire,
        s.outdoors
          ? s.diving
            ? 0
            : s.tubHeat * 0.19 + s.burn * 0.036
          : s.burn * 0.37 + s.fire * 0.16,
      ],
      // An open vent lets more of the wind outside be heard.
      [
        this.wind,
        s.diving
          ? 0.026
          : ((sky(c).weather === 3 ? 0.128 : 0.033) +
              c.vent * 0.045 +
              (s.outdoors ? 0.15 : s.doorOpen ? 0.093 : 0)) *
            (1 + 0.21 * Math.sin(s.time * 0.46)),
      ],
    ] as const)
      gain.gain.setTargetAtTime(level, now, 0.095)
    const tapOn = !s.paused && s.refillLeft > 0
    if (tapOn) {
      const tapBuf = this.samples.tapSplash
      if (!this.tapPlaying && tapBuf) {
        this.tapPlaying = true
        const src = a.createBufferSource()
        const gain = a.createGain()
        const inset = Math.min(0.04, tapBuf.duration * 0.1)
        src.buffer = tapBuf
        src.loop = true
        src.loopStart = inset
        src.loopEnd = Math.max(inset + 0.05, tapBuf.duration - inset)
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.linearRampToValueAtTime(0.75, now + 0.035)
        src.connect(gain).connect(this.amb)
        src.start(now, inset)
        this.tapStream = { src, gain }
      }
    } else if (this.tapPlaying) {
      this.stopTapLoop(0.08)
    }
    if (!s.paused) {
      this.cough -= dt
      if (c.sicknessMode === 0 && s.distress > 0.31 && this.cough <= 0) {
        this.cough = 4.2 - 2.6 * s.distress
        this.cigCough(s.distress > 0.65)
      }
      if (s.outdoors && sky(c).weather === 3 && Math.random() < dt * 14)
        this.burst(3540, 0.077, 0.056)
    }
    if (!s.paused && Math.random() < dt * 4 * (s.outdoors ? s.tubHeat : s.burn))
      this.burst(
        900 + Math.random() * 4200,
        0.036 + Math.random() * 0.15,
        0.025 + Math.random() * 0.126,
      )
    if (this.track < 0 || now < this.next) return
    const tr = tracks[this.track],
      hz = 440 * 2 ** ((tr.notes[this.note % tr.notes.length] - 69) / 12)
    const attack = [0.017, 0.009, 0.68][this.track],
      len = [5.7, 3.4, 9][this.track]
    this.tone(hz, len, 0.113, 0, true, attack)
    this.tone(hz * 2.002, len * 0.61, 0.029, 0.012, true, attack)
    this.tone(hz * 1.498, len * 0.82, 0.019, 0.19, true, attack)
    this.tone(hz, len * 0.8, 0.021, 0.43, true, 0.22)
    if (this.note % 8 === 0)
      this.tone(hz * 0.5, tr.beat * 11, 0.129, 0, true, 0.82)
    this.next = now + tr.beat
    this.note++
  }
}
export function youtubeSource(input: string) {
  try {
    const url = new URL(input),
      host = url.hostname.replace(/^(www\.|m\.|music\.)/, '')
    if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host))
      return ''
    const parts = url.pathname.split('/'),
      v =
        host === 'youtu.be'
          ? parts[1]
          : url.searchParams.get('v') ||
            (['shorts', 'embed', 'live'].includes(parts[1]) ? parts[2] : '')
    const list = url.searchParams.get('list')
    const validV = v && /^[\w-]{11}$/.test(v) ? v : ''
    const validList = list && /^[\w-]{10,}$/.test(list) ? list : ''
    if (!validV && !validList) return ''
    const base = 'https://www.youtube-nocookie.com/embed/'
    const qp = new URLSearchParams()
    if (validList) qp.set('list', validList)
    qp.set('playsinline', '1')
    qp.set('autoplay', '1')
    qp.set('loop', '1')
    if (validV && !validList) qp.set('playlist', validV)
    const rawT = (url.searchParams.get('t') || url.searchParams.get('start') || '')
      .trim()
      .toLowerCase()
    if (validV && rawT) {
      let sec = 0
      if (/^\d+$/.test(rawT)) sec = Number(rawT)
      else {
        const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(rawT)
        if (m && (m[1] || m[2] || m[3]))
          sec = Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)
      }
      if (sec > 0 && sec <= 86400) qp.set('start', String(sec))
    }
    return validV
      ? base + validV + '?' + qp.toString()
      : base + 'videoseries?' + qp.toString()
  } catch {}
  return ''
}
