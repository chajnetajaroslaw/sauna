/** Keep the native embed playable even when the optional IFrame API is blocked. */
type Player = {
  destroy(): void
  setVolume(value: number): void
  getVideoData?(): { title?: string }
}
type Event = { target: Player; data: number }
type Api = {
  Player: new (
    frame: HTMLIFrameElement,
    options: {
      events: { onReady(e: Event): void; onStateChange(e: Event): void }
    },
  ) => Player
}
const host = window as Window & { YT?: Api; onYouTubeIframeAPIReady?: () => void }
let loading: Promise<Api> | undefined
function loadApi() {
  if (host.YT?.Player) return Promise.resolve(host.YT)
  return (loading ??= new Promise<Api>((resolve, reject) => {
    const script = document.createElement('script')
    const previous = host.onYouTubeIframeAPIReady
    host.onYouTubeIframeAPIReady = () => {
      if (host.YT) resolve(host.YT)
      previous?.()
    }
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => {
      loading = undefined
      reject(new Error('YouTube controls unavailable'))
    }
    document.head.appendChild(script)
  }))
}

export class Jukebox {
  private player?: Player
  private ready = false
  private last = -1
  private elapsed = 0
  private gain = 1
  private generation = 0
  private volume = 0
  stop() {
    this.generation++
    this.ready = false
    this.last = -1
    this.player?.destroy()
    this.player = undefined
  }
  async attach(frame: HTMLIFrameElement, title: (name: string) => void, failed: () => void) {
    const id = this.generation
    try {
      const api = await loadApi()
      if (!frame.isConnected || id !== this.generation) return
      this.player = new api.Player(frame, {
        events: {
          onReady: () => {
            if (id !== this.generation) return
            this.ready = true
            this.writeVolume()
          },
          onStateChange: ({ target, data }) => {
            if (id !== this.generation || data !== 1) return
            const name = target.getVideoData?.().title
            if (name) title(name.slice(0, 140))
          },
        },
      })
    } catch {
      if (id === this.generation) failed()
    }
  }
  private writeVolume() {
    if (this.ready && this.volume !== this.last) {
      this.player?.setVolume(this.volume)
      this.last = this.volume
    }
  }
  /** Smooth turns and steps. Send changed integer levels only, at most 12 times/s. */
  update(dt: number, ceiling: number, distance?: number) {
    const target =
      distance === undefined ? 1 : 0.18 + 0.82 / (1 + (Math.max(0, distance - 1.4) / 4) ** 2)
    this.gain += (target - this.gain) * (1 - Math.exp(-dt * 4))
    this.volume = Math.round(100 * ceiling * this.gain)
    this.elapsed += dt
    if (this.elapsed >= 0.08) {
      this.elapsed = 0
      this.writeVolume()
    }
    return this.gain
  }
}
