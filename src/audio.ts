import type { Config, Sauna } from './model'
import { sky } from './model'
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
  noise!: AudioBuffer
  track = -1
  note = 0
  cough = 0
  next = 0
  muted = false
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
    if (key === 'pour' || key === 'refill') {
      const d = key === 'pour' ? 0.76 : 0
      for (let i = 0; i < (d ? 19 : 36); i++) {
        const hz = 410 + Math.random() * 770
        this.tone(hz, 0.093, 0.017, d + i * 0.039, false, 0.015, hz * 1.67)
        this.burst(1630, 0.17, 0.075, d + i * 0.04)
      }
      if (d && s.stones > 100)
        this.burst(
          3780,
          3.98,
          0.44 * Math.min(1, (s.stones - 98) / 80) * Math.sqrt(s.amount / 200),
          0.91,
          0.37,
        )
    }
  }
  update(c: Config, s: Sauna, dt: number) {
    if (!this.ctx) return
    const a = this.ctx,
      now = a.currentTime
    for (const [gain, level] of [
      [this.amb, this.muted || s.paused ? 0 : c.volume],
      [this.music, this.muted || this.track < 0 ? 0 : c.music],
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
    if (!s.paused) {
      this.cough -= dt
      if (s.distress > 0.31 && this.cough <= 0) {
        this.cough = 4.2 - 2.6 * s.distress
        for (const offset of [0, 0.28]) {
          this.burst(580, 0.31, 0.52, offset)
          this.burst(1770, 0.21, 0.23, offset + 0.014)
          this.tone(138, 0.19, 0.075, offset, false, 0.012, 81)
        }
        if (s.distress > 0.65)
          this.tone(1530, 1.52, 0.019, 0.36, false, 0.34, 1230)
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
    const base = 'https://www.youtube-nocookie.com/embed/'
    if (v && /^[\w-]{11}$/.test(v))
      return base + v + '?playsinline=1&autoplay=1'
    if (list && /^[\w-]{10,}$/.test(list))
      return base + 'videoseries?list=' + list + '&playsinline=1&autoplay=1'
  } catch {}
  return ''
}
