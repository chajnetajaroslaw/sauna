// Pure input arbitration, kept free of Babylon so Node tests can table-check it.

/** Furthest the eye may be from the pane for an RMB wipe (metres). */
export const RMB_REACH = 1.35

export type RmbIntent = 'boost' | 'offhand' | 'exhale' | 'wipe' | 'zoom'

export type RmbContext = {
  /** Hands are active (walking in first person). */
  active?: boolean
  peeUnzipped: boolean
  /** Item in the left hand ('' or undefined for none). */
  offhand: string | undefined
  /** What the right hand holds ('' or undefined for nothing). */
  holding: string | undefined
  /** Lung fill of a lit cigarette, plus whether LMB is already inhaling. */
  smokeLung: number
  smokeInhaling?: boolean
  /** Is there foggy glass under the crosshair, and how far is it. */
  paneHit: boolean
  paneDist: number
  /** The `rmbWipe` setting. */
  rmbWipe?: boolean
}

/**
 * What an RMB press means. Evaluated once at pointerdown; the caller locks the
 * result for the whole press so drifting onto glass never switches mode.
 */
export function rmbIntent(x: RmbContext): RmbIntent {
  const active = x.active ?? true
  if (active && x.peeUnzipped) return 'boost'
  if (active && x.holding !== 'cigarette' && x.offhand) return 'offhand'
  if (
    active &&
    x.holding === 'cigarette' &&
    (x.smokeInhaling || x.smokeLung > 0.005)
  )
    return 'exhale'
  if (
    active &&
    (x.rmbWipe ?? true) &&
    x.paneHit &&
    x.paneDist <= RMB_REACH &&
    (!x.holding || x.holding === 'towel')
  )
    return 'wipe'
  return 'zoom'
}
