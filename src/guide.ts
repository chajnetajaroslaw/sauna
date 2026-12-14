// Context-aware sauna procedure guide & exit-timing advisor (pure, no DOM/Babylon).
// Playful, clear, and genuinely educative — supports toggleable helper levels:
//   0 = Off, 1 = Subtle live pill + exit badge, 2 = Full step-by-step checklist + sauna science tips.
import { clamp, sky, type Config, type Sauna } from './model.ts'
import { scenarios } from './scenarios.ts'

export type ExitLevel =
  | 'none'
  | 'warming'
  | 'can-exit'
  | 'exit-soon'
  | 'exit-now'
  | 'cooling'
  | 'reenter'

export type ExitAdvice = {
  level: ExitLevel
  badge: string
  reason: string
  urgent: boolean
}

export type GuideStep = {
  id: string
  title: string
  detail: string
  key?: string
  done: boolean
  active: boolean
  urgent?: boolean
  targetLabel?: string
}

export type GuideInput = {
  holding: string
  towelSoil: number
  nausea: number
  gag: number
  fireActive: boolean
  stainsCount: number
  breathingActive: boolean
  radarOn: boolean
}

export type GuideState = {
  level: 0 | 1 | 2
  exit: ExitAdvice
  headline: string
  subtext: string
  key?: string
  urgent: boolean
  steps: GuideStep[]
  tip: string
  highlightLabel?: string
}

const EDU_TIPS = [
  'Nordic tip: 55–78% warmth is already a real round — you never have to push to 100%!',
  'Physics: Löyly steam condenses on cooler skin, transferring heat faster than dry air.',
  'Body science: Cold plunges trigger afterdrop — your core keeps cooling for ~2 min after.',
  'Breathwork: Slow exhales activate the vagus nerve and calm cold-shock gasping fast.',
  'Fire safety: Keep the firebox door shut while roaring so sparks stay off the cedar planks.',
  'Hydration: Sweating lowers sweat capacity over time — cool down and sip between rounds.',
]

/**
 * Evaluate when to exit the sauna (or head back in).
 * Encourages healthy, earlier exits ("Can exit now") before hitting 100% strain.
 */
export function evaluateExit(_c: Config, s: Sauna, inp: GuideInput): ExitAdvice {
  const warmth = s.bodyHeat

  if (s.outdoors) {
    if (s.body.shock > 0.35 || s.swimming) {
      return {
        level: 'cooling',
        badge: 'Cold plunge · breathe!',
        reason: 'Slow rhythmic breaths (N) calm cold shock and unlock the post-plunge glow.',
        urgent: s.cold > 0.72,
      }
    }
    if (s.body.glow > 0.35 || (warmth < 0.35 && s.cold < 0.35)) {
      return {
        level: 'reenter',
        badge: s.body.glow > 0.35 ? 'Glowing · ready for round 2' : 'Cooled off · head back in',
        reason:
          s.body.glow > 0.35
            ? 'Skin rewarming! Enjoy the Nordic glow, towel off, or step back into the heat.'
            : 'Core has settled — ready for another round whenever you feel like it.',
        urgent: false,
      }
    }
    return {
      level: 'cooling',
      badge: 'Cooling down',
      reason: 'Fresh air and a dip in the creek lower your core temperature safely.',
      urgent: s.cold > 0.75,
    }
  }

  // Inside the sauna: check acute hazards first, then heat thresholds.
  if (s.fire > 0.55 || inp.fireActive && s.fire > 0.38) {
    return {
      level: 'exit-now',
      badge: 'EXIT OR EXTINGUISH NOW!',
      reason: 'Cabin fire spreading — grab the red extinguisher by the door or get outside!',
      urgent: true,
    }
  }
  if (s.distress > 0.65) {
    return {
      level: 'exit-now',
      badge: 'EXIT IMMEDIATELY!',
      reason: 'Oxygen is critically low — open the door or vent for fresh air right away!',
      urgent: true,
    }
  }
  if (inp.gag > 0) {
    return {
      level: 'exit-now',
      badge: 'STEP OUT NOW!',
      reason: 'About to vomit — open the door for fresh air or press B to fight it down!',
      urgent: true,
    }
  }
  if (warmth >= 0.92 || s.heatOver > 0.45) {
    return {
      level: 'exit-now',
      badge: 'EXIT IMMEDIATELY!',
      reason: 'Overheating! Your body is past its safe sauna limit — cool off outside now.',
      urgent: true,
    }
  }
  if (warmth >= 0.78 || s.heatOver > 0.08 || inp.nausea >= 0.55) {
    return {
      level: 'exit-soon',
      badge: 'Exit soon',
      reason:
        inp.nausea >= 0.55
          ? 'Air is turning your stomach — wrap up and step outside soon.'
          : 'Deep sweat reached (~80%+) — plan your exit before dizziness kicks in.',
      urgent: false,
    }
  }
  if (warmth >= 0.52) {
    return {
      level: 'can-exit',
      badge: 'Can exit now',
      reason: 'Nice healthy sweat! You can cool off outside anytime, or stay for extra heat.',
      urgent: false,
    }
  }
  if (s.air >= 46 || s.lit) {
    return {
      level: 'warming',
      badge: 'Warming up',
      reason: 'Soak in the cedar heat, pour löyly on hot stones, or try Breathing (N).',
      urgent: false,
    }
  }
  return {
    level: 'none',
    badge: 'Cold cabin',
    reason: 'Load split wood and light the stove to start warming the sauna.',
    urgent: false,
  }
}

/**
 * Compute the complete live procedure guide based on helper level, emergencies,
 * active scenario, and classic sauna ritual steps.
 */
export function buildGuide(c: Config, s: Sauna, inp: GuideInput): GuideState {
  const level = clamp(Math.round(c.guideLevel), 0, 2) as 0 | 1 | 2
  const exit = evaluateExit(c, s, inp)
  const tip = EDU_TIPS[Math.floor(s.time / 24) % EDU_TIPS.length]

  if (level === 0) {
    return {
      level: 0,
      exit,
      headline: '',
      subtext: '',
      urgent: false,
      steps: [],
      tip,
    }
  }

  // Build ordered checklist steps: either the active Scenario goals OR the classic Sauna Ritual.
  const steps: GuideStep[] = []
  const scenario = scenarios[s.scenario]
  if (s.scenario > 0 && scenario && scenario.goals.length > 0) {
    scenario.goals.forEach((g, idx) => {
      steps.push({
        id: 'sc-' + idx,
        title: g.label,
        detail: idx < s.progress ? 'Completed!' : idx === s.progress ? 'Current scenario objective' : 'Upcoming objective',
        done: idx < s.progress,
        active: idx === s.progress,
      })
    })
  } else {
    const warmed = s.stones >= 105 && s.air >= 52
    const steamed = s.ceilingSteam + s.mist > 0.25 || s.streak > 0
    const readyOut = exit.level === 'can-exit' || exit.level === 'exit-soon' || exit.level === 'exit-now'
    const cooled = s.outdoors || s.body.glow > 0.2 || s.rounds > 0
    steps.push(
      {
        id: 'fire',
        title: s.lit ? 'Keep stove burning safely' : 'Load wood & light the stove',
        detail: s.lit
          ? 'Keep the firebox door shut while burning so sparks do not catch the floor.'
          : 'Grab logs from the rack, open firebox (E), load wood & strike a match.',
        key: 'E',
        done: s.lit || warmed,
        active: !s.lit && !warmed,
        targetLabel: s.fuel > 0 ? 'Stove' : 'Wood Rack',
      },
      {
        id: 'loyly',
        title: 'Scoop water & throw löyly',
        detail: 'Scoop from the bucket (E) and pour on hot stones (LMB) for a wave of steam.',
        key: 'E / LMB',
        done: steamed,
        active: (s.lit || warmed) && !steamed,
        targetLabel: inp.holding === 'water' ? 'Stove' : 'Bucket & Ladle',
      },
      {
        id: 'sweat',
        title: 'Sit, breathe & build warmth',
        detail: 'Sit on the upper bench for hotter air, or press N for the calming Breathing QTE.',
        key: 'N',
        done: readyOut || cooled,
        active: steamed && !readyOut && !cooled,
      },
      {
        id: 'cool',
        title: 'Step outside & cool off',
        detail: 'You can exit anytime from 55%+ warmth! Plunge in the creek for a post-cold glow.',
        key: 'E',
        done: s.outdoors && (s.swimming || s.body.glow > 0.25),
        active: readyOut && !s.outdoors,
        targetLabel: 'Exit Door',
      },
      {
        id: 'recover',
        title: 'Breathe through cold shock & recover',
        detail: 'Use Breathing (N) or warm up by the tub / towel before your next round.',
        key: 'N',
        done: s.body.glow > 0.4 || s.rounds > 0,
        active: s.outdoors && !(s.body.glow > 0.4 || s.rounds > 0),
        targetLabel: 'Cold Creek',
      },
    )
  }

  // Priority emergency / maintenance overrides!
  if (inp.fireActive || s.fire > 0.16) {
    const hasExt = inp.holding === 'extinguisher'
    const headline = hasExt
      ? 'Spray flames with Fire Extinguisher!'
      : s.hatchOpen
        ? 'Close firebox door & grab Fire Extinguisher!'
        : 'Grab Fire Extinguisher by the door!'
    const subtext = hasExt
      ? 'Hold LMB to coat burning wood in foam · extinguishes flames & prevents re-ignition.'
      : 'Red extinguisher is mounted right beside the cabin door (press T for Radar to spot it).'
    steps.unshift({
      id: 'em-fire',
      title: headline,
      detail: subtext,
      key: hasExt ? 'LMB' : 'E',
      done: false,
      active: true,
      urgent: true,
      targetLabel: hasExt ? undefined : 'Fire Extinguisher',
    })
    return {
      level,
      exit,
      headline,
      subtext,
      key: hasExt ? 'LMB' : 'E',
      urgent: true,
      steps,
      tip: 'Fire science: Foam smothers oxygen and cools charred wood below ignition temperature.',
      highlightLabel: hasExt ? undefined : 'Fire Extinguisher',
    }
  }

  if (exit.level === 'exit-now') {
    return {
      level,
      exit,
      headline: exit.badge,
      subtext: exit.reason,
      key: 'E',
      urgent: true,
      steps,
      tip: 'Safety first: Stepping into cool air right away prevents heat exhaustion and fainting.',
      highlightLabel: 'Exit Door',
    }
  }

  if (inp.stainsCount > 0.08 && c.vomitCleanup && !s.outdoors) {
    const hasTool = inp.holding === 'towel' || inp.holding === 'water'
    const headline = hasTool
      ? 'Scrub cabin stains (hold LMB)'
      : 'Grab a towel to clean cabin stains'
    const subtext = hasTool
      ? 'Sweep across the stain to clean faster. Press T to find leftover spots.'
      : 'Indoor messes keep the cabin smelling bad until scrubbed with a towel or rinsed.'
    steps.unshift({
      id: 'em-clean',
      title: headline,
      detail: subtext,
      key: hasTool ? 'LMB / T' : 'E',
      done: false,
      active: true,
      targetLabel: hasTool ? undefined : 'Towels',
    })
    return {
      level,
      exit,
      headline,
      subtext,
      key: hasTool ? 'LMB' : 'E',
      urgent: false,
      steps,
      tip: 'Tip: Toggle Radar mode (T) to highlight every stain and interactive item through the steam!',
      highlightLabel: hasTool ? undefined : 'Towels',
    }
  }

  if (inp.towelSoil > 0 && inp.holding === 'towel' && !s.outdoors) {
    return {
      level,
      exit,
      headline: 'Rinse soiled towel under the tap',
      subtext: 'Aim at the water tap above the bucket and press E to wash your towel clean.',
      key: 'E',
      urgent: false,
      steps,
      tip,
      highlightLabel: 'Water Tap',
    }
  }

  if (s.body.shock > 0.4 && c.breathingGame && !inp.breathingActive) {
    return {
      level,
      exit,
      headline: 'Cold shock! Press N to steady your breath',
      subtext: 'Release on the gold ring, tap the spark on gold, then catch the mint ring for bonus points.',
      key: 'N',
      urgent: false,
      steps,
      tip: 'Cold shock peaks in the first 30 seconds — controlled exhales calm the gasp reflex!',
    }
  }

  if (s.wetSkin > 0.05 && !s.swimming && !s.bathing && !s.diving && c.towels &&
      !inp.breathingActive && inp.holding === 'towel' && !inp.towelSoil) {
    const rain = s.outdoors && sky(c).weather === 3
    return {
      level, exit, steps, tip, urgent: false,
      headline: rain ? 'Get out of the rain' : 'Hold H to towel off',
      subtext: 'Dry your skin to slow cooling after a dip. You can stop and resume at any time.',
      key: rain ? undefined : 'H',
    }
  }

  const activeStep = steps.find((st) => st.active) ?? steps.find((st) => !st.done)
  return {
    level,
    exit,
    headline: activeStep?.title ?? 'Sauna session complete · enjoy the glow!',
    subtext: activeStep?.detail ?? exit.reason,
    key: activeStep?.key,
    urgent: exit.urgent,
    steps,
    tip,
    highlightLabel: activeStep?.targetLabel,
  }
}
