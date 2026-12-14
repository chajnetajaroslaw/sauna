// Context-aware sauna procedure guide & exit-timing advisor (pure, no DOM/Babylon).
// Playful, clear, and genuinely educative — supports toggleable helper levels:
//   0 = Off, 1 = Subtle live pill + exit badge, 2 = Full step-by-step checklist + sauna science tips.
import { OIL_SCORCH_TEMP } from './infusions.ts'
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
  exploring?: boolean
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
export function evaluateExit(c: Config, s: Sauna, inp: GuideInput): ExitAdvice {
  const warmth = s.bodyHeat
  if (c.peaceful && !s.outdoors && (s.lit || s.air > 45))
    return { level: 'warming', badge: 'Peaceful', reason: 'Rest on the bench as long as you like.', urgent: false }

  if (s.outdoors) {
    if (s.swimming || s.bathing) {
      return {
        level: 'cooling',
        badge: s.bathing ? 'In the tub' : 'In the creek',
        reason: s.bathing ? 'Step out of the tub when ready.' : 'Swim toward the cabin and walk up the bank.',
        urgent: s.cold > 0.72,
      }
    }
    if (s.shiver > 0.24 || s.cold > 0.35 || s.recoveryTime > 0) {
      return {
        level: 'reenter',
        badge: s.shiver > 0.24 || s.cold > 0.35 ? 'Time to warm up' : 'After your dip',
        reason: 'Return to the sauna and rest on the lower bench.',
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
      reason: c.sicknessMode >= 2 ? 'Step outside or press Space / LMB to fight nausea.' : 'Step outside for fresh air.',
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
      reason: 'Rest on the bench or pour water on hot stones.',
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
    const cooled = s.outdoors || s.body.glow > 0.2 || s.recoveryTime > 0
    const breathe = c.breathingGame && inp.exploring !== false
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
        detail: breathe ? 'Press B to breathe. Hold Space and release when the ring reaches gold.' : 'Sit on the upper bench for hotter air.',
        key: breathe ? 'B' : undefined,
        done: readyOut || cooled,
        active: steamed && !readyOut && !cooled,
      },
      {
        id: 'cool',
        title: 'Step outside & cool off',
        detail: 'You can exit anytime from 55%+ warmth! Plunge in the creek for a post-cold glow.',
        key: 'E',
        done: s.recoveryTime > 0 || s.body.glow > 0.25,
        active: readyOut && !s.outdoors,
        targetLabel: 'Exit Door',
      },
      {
        id: 'recover',
        title: 'Rest between rounds',
        detail: 'Take a break on the porch or walk back inside for another round.',
        done: !s.outdoors && s.tracker.done > 0,
        active: s.outdoors,
        targetLabel: 'Sauna Door',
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

  if (inp.holding === 'basket') {
    const empty = !s.basket.length
    return { level, exit, steps, tip, urgent: false,
      key: empty ? 'Q' : 'E',
      headline: empty ? 'Set the basket down to load it' : 'Unload at the indoor rack',
      subtext: empty ? 'Hold a log and press E at the basket, or toss it in with Q. Take a log out with R.'
        : 'Press E at the rack to stack the load. Q returns the basket to the chopping block.' }
  }
  if (inp.holding === 'round' || inp.holding === 'axe') {
    return { level, exit, steps, tip, urgent: false,
      key: inp.holding === 'round' ? 'E' : 'Q',
      headline: inp.holding === 'round' ? 'Set the wood on the block' : 'Split wood or gather it',
      subtext: 'Put the axe away with Q, then pick up split logs and load the basket beside the block.' }
  }
  if (inp.holding === 'log' && s.outdoors && s.basket.length < s.basketSize) {
    return { level, exit, steps, tip, urgent: false, key: 'E', highlightLabel: 'Wood Basket',
      headline: 'Load the basket beside the block',
      subtext: 'Press E to put one log in, Q to toss it, or R to take a log out.' }
  }
  if (inp.holding === 'pot') {
    const collect = s.outdoors && !s.pot.full && !s.pot.water
    if (!s.outdoors && s.pot.water >= 1) {
      return { level, exit, steps, tip, urgent: false, key: 'E',
        headline: 'Pour melted water into the water bucket',
        subtext: 'Press E at the wooden water bucket to pour it in for ladling, or E at the stove to keep it simmering.' }
    }
    if (!collect && s.pot.snow) {
      return { level, exit, steps, tip, urgent: false, key: s.outdoors ? 'E' : 'Q',
        headline: s.outdoors ? 'Bring the snow inside' : 'Set snow beside the water bucket',
        subtext: 'Add oil, then press E with empty hands to pack a snowball. For a gentle simmer or meltwater, set the bucket on the stove with E.' }
    }
    return { level, exit, steps, tip, urgent: false, key: collect ? 'LMB' : 'E',
      headline: collect ? 'Scoop snow beyond the porch' : 'Set the bucket on the stove',
      subtext: collect ? 'Look down and sweep across the snow, or tap E to scoop.'
        : 'Add drops of oil or a splash of beer. Leave it to simmer, pour melted water into the water bucket, or press R at the pot for a ladleful.' }
  }
  if (inp.holding === 'snowball') {
    return { level, exit, steps, tip, urgent: false, key: 'E',
      headline: 'Place the snowball on the stones',
      subtext: 'Above 100°C the snow releases a thick mist without scorching the oils. Q returns it to the bucket.' }
  }
  if (!s.outdoors && !inp.holding && s.snowVapor > 0) {
    return { level, exit, steps, tip, urgent: false,
      headline: 'Snow ritual',
      subtext: 'Let the mist gather overhead. Wave a towel or fan to draw it down over the benches.' }
  }

  if (!s.outdoors && c.aromaHeatResponse && s.lastScorchAt >= 0 && s.time - s.lastScorchAt < 12) {
    return {
      level,
      exit,
      steps,
      urgent: false,
      headline: `Oil scorched into tar (${Math.round(s.stones)}°C)`,
      subtext:
        level >= 2
          ? `Stones above ${OIL_SCORCH_TEMP}°C burn essential oils. Cool stones with a splash of plain water first, lower the draft, or use snow.`
          : `Stones above ${OIL_SCORCH_TEMP}°C scorch oil — cool with plain water or lower the draft.`,
      tip: `Essential oils bloom cleanly with plain water between 110–${OIL_SCORCH_TEMP}°C (no snow needed); above ${OIL_SCORCH_TEMP}°C they burn into acrid tar.`,
    }
  }

  if (inp.stainsCount > 0.08 && c.vomitCleanup && !s.outdoors) {
    const hasTool = inp.holding === 'towel' || inp.holding === 'water'
    const headline = hasTool
      ? 'Scrub cabin stains (hold LMB)'
      : c.towels ? 'Grab a towel to clean cabin stains' : 'Rinse cabin stains with a ladleful of water'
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

  if (s.diving) {
    return { level, exit, steps, tip, urgent: true, key: 'E',
      headline: 'Surface', subtext: 'Come up for air, then swim toward the cabin.' }
  }
  if (s.swimming || s.bathing) {
    if (exit.urgent || s.bathing || !c.breathingGame || s.shiver > 0.24) {
      return { level, exit, steps, tip, urgent: exit.urgent,
        key: s.bathing ? 'E' : 'W',
        headline: s.bathing ? 'Step out when ready' : 'Swim back to shore',
        subtext: s.bathing ? 'Look away from the rim to step out.' : exit.reason }
    }
  }
  const onLand = !s.swimming && !s.bathing
  const recovering = onLand && (s.recoveryTime > 0 || s.shiver > 0.24 || s.cold > 0.35)
  if (onLand && s.wetSkin > 0 && c.towels && (recovering || inp.holding === 'towel') && !exit.urgent) {
    const rain = s.outdoors && sky(c).weather === 3
    if (rain) return { level, exit, steps, tip, urgent: false, key: 'E',
      headline: 'Get inside to dry off', subtext: 'Aim at the sauna door to get out of the rain.', highlightLabel: 'Sauna Door' }
    if (inp.holding === 'towel' && !inp.towelSoil)
      return { level, exit, steps, tip, urgent: false, key: 'H',
        headline: 'Hold H to towel off', subtext: 'Keep holding until dry. The towel slows cooling outside.' }
    const place = s.outdoors ? 'left of the sauna door' : 'on the long bench'
    return { level, exit, steps, tip, urgent: false, key: inp.holding ? 'Q' : 'E',
      headline: inp.holding ? 'Free your hands for a towel' : 'Take a clean towel',
      subtext: 'Look for the towels ' + place + '. Press E to take one, then hold H.',
      highlightLabel: s.outdoors ? 'Porch Towels' : 'Towels' }
  }
  if (s.outdoors && recovering) {
    const cold = s.shiver > 0.24 || s.cold > 0.35
    return { level, exit, steps, tip, urgent: exit.urgent, key: 'E',
      headline: cold ? 'Head inside to warm up' : 'Rest or start another round',
      subtext: cold ? 'Use the sauna door. Rest on the lower bench while you warm up.'
        : 'Enjoy the fresh air or use the sauna door to return to the benches.',
      highlightLabel: 'Sauna Door' }
  }
  if (c.breathingGame && !inp.breathingActive && inp.exploring !== false &&
      (s.swimming || s.body.shock > 0.3 || inp.nausea > 0.4 || exit.level === 'warming' && s.scenario === 0 && !inp.holding && s.stones >= 105)) {
    return {
      level,
      exit,
      headline: s.swimming ? 'Breathe through the cold' : inp.nausea > 0.4 ? 'Breathe to settle nausea' : 'Try a breathing round',
      subtext: 'Press B, then hold Space or left mouse. Release on gold and tap when the spark reaches gold.',
      key: 'B',
      urgent: false,
      steps,
      tip: 'During the exhale, tap on mint for 75 extra points. Press B again to stop.',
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
