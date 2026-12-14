import { Prep, Meal, foods, flipTime } from './cooking'
import { board, cooktop, serving, grate } from './barbecue'
import { Smoking } from './smoking'
import { carriers, basketSpot, hitsBasket, potSpot } from './carriers'
import { CigaretteVisual } from './cigarette'
import type { Effects } from './effects'
import { Matrix } from '@babylonjs/core/Maths/math.vector'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Material } from '@babylonjs/core/Materials/material'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Batch, V, Surface as S } from './geometry'
import {
  dimensions,
  sky,
  scoopSizes,
  clamp,
  smooth,
  MAX_BENCH_TOWELS,
  type Config,
  type Sauna,
  type Action,
} from './model'
import type { Sound } from './audio'
import { ventSpot, shelfSpot } from './room'
import { speakerSpot } from './speaker'
import { bottlePreview, getBeerBrand } from './beers'
import { getCigaretteBrand } from './cigpacks'
import { ingredient, describe, type RGB } from './infusions'
import type { Glass } from './glass'
import { BRUSH } from './glassField'
import { RMB_REACH } from './intent'
import { ScrubStroke, towelPad } from './scrub'
import { AirStroke } from './airStroke'
import type { Stains } from './stains'
import type { FireMap } from './firemap'
import { names } from './gear'
import { yard, ground, waterline } from './levels'
import type { furnish } from './room'
import { DROPS } from './model'
import { createChopGame } from './chopgame'
import { stockLog, type Billet, type Firewood } from './chopping'
import { createPourMode } from './pourmode'
import { rules } from './difficulty'
import { aimJitter } from './impairment'

export type Drop = { pos: V; vel: V; id: string; color: RGB }
const STEPS = [0, 0.25, 0.5, 0.75, 1]
const nextStep = (v: number) => STEPS.find((x) => x > v + 0.01) ?? 0
const pct = (v: number) => Math.round(v * 100) + '%'

function rig(m: Material, cam: FreeCamera) {
  const grip = new TransformNode('grip', m.getScene())
  grip.parent = cam
  const leftGrip = new TransformNode('left grip', m.getScene())
  leftGrip.parent = cam
  const skin = S.Skin
  const makeSleeve = (name: string) => {
    const sleeve = new Batch()
    sleeve.rod(V.Zero(), V.Forward(), 0.054, S.Fabric, 0.36, 0.088)
    sleeve.rod(V.Zero(), new V(0, 0, 0.107), 0.056, S.Fabric, 0.59, 0.063)
    const mesh = sleeve.build(name, m)
    mesh.parent = cam
    mesh.setEnabled(false)
    return mesh
  }
  const armSleeve = makeSleeve('forearm')
  const leftSleeve = makeSleeve('left forearm')
  function anchorArm(node: TransformNode, sleeve: Mesh, side: 1 | -1) {
    // The wrist follows the hand, the elbow always stays below the frame.
    const wrist = V.TransformNormal(
      new V(0.056 * side, -0.05, -0.054),
      Matrix.RotationYawPitchRoll(
        node.rotation.y,
        node.rotation.x,
        node.rotation.z,
      ),
    ).addInPlace(node.position)
    sleeve.position.copyFrom(wrist)
    const elbow = new V(0.34 * side, -0.49, -0.13).subtract(wrist)
    sleeve.scaling.z = elbow.length()
    sleeve.rotation.set(
      -Math.asin(elbow.y / elbow.length()),
      Math.atan2(elbow.x, elbow.z),
      0,
    )
  }
  const anchorSleeve = () => anchorArm(grip, armSleeve, 1)
  const anchorLeftSleeve = () => anchorArm(leftGrip, leftSleeve, -1)
  const buildHand = (name: string, side: 1 | -1) => {
    const hand = new Batch()
    hand.rod(
      new V(0.063 * side, -0.059, -0.07),
      new V(0.022 * side, -0.007, 0.003),
      0.047,
      skin,
      0.84,
      0.042,
    )
    hand.oval(0.021 * side, -0.014, 0.002, 0.048, 0.045, 0.065, skin, 1, 0, 0.4 * side)
    for (let i = 0; i < 4; i++) {
      const z = 0.037 - 0.024 * i,
        r = 0.0126 - i * 0.00066
      const a = new V(0.002 * side, -0.033, z),
        b = new V(-0.026 * side, -0.019, z),
        c = new V(-0.031 * side, 0.008 - i * 0.002, z + 0.002)
      hand.rod(a, b, r, skin, 0.93, r)
      hand.oval(b.x, b.y, b.z, r, r, r, skin, 0.94)
      hand.rod(b, c, r, skin, 0.94, r * 0.86)
      hand.oval(c.x, c.y, c.z, r * 0.87, r * 0.87, r * 0.87, skin)
    }
    hand.rod(
      new V(0.035 * side, 0.005, -0.047),
      new V(0.018 * side, 0.034, 0.002),
      0.021,
      skin,
      1,
      0.016,
    )
    hand.rod(
      new V(0.018 * side, 0.034, 0.002),
      new V(-0.012 * side, 0.03, 0.021),
      0.016,
      skin,
      0.99,
      0.014,
    )
    hand.oval(-0.012 * side, 0.03, 0.021, 0.014, 0.014, 0.014, skin)
    return hand.build(name, m)
  }
  const arm = buildHand('right hand', 1)
  arm.parent = grip
  const leftArm = buildHand('left hand', -1)
  leftArm.parent = leftGrip
  const ladle = new Batch(),
    water = new Batch()
  ladle.rod(
    new V(0.038, -0.012, -0.093),
    new V(-0.131, 0.081, 0.328),
    0.023,
    S.Wood,
    1.18,
    0.016,
  )
  ladle.rod(
    new V(-0.102, 0.066, 0.26),
    new V(-0.145, 0.082, 0.347),
    0.019,
    S.Brass,
  )
  const cup = new Batch()
  cup.cyl(-0.165, 0.086, 0.402, 0.074, 0.091, S.Brass, 1, 0.105, false)
  cup.cyl(-0.165, 0.042, 0.402, 0.076, 0.008, S.Brass)
  cup.cyl(-0.165, 0.131, 0.402, 0.108, 0.008, S.Brass, 1, 0.109, false)
  water.cyl(0, 0, 0, 0.096, 0.003, S.Water)
  const bowl = ladle.build('held ladle', m),
    surface = water.build('carried water', m)
  const head = cup.build('ladle cup', m)
  head.setPivotPoint(new V(-0.165, 0.086, 0.402))
  head.rotation.x = -0.34
  head.parent = bowl
  bowl.parent = grip
  surface.parent = grip
  const wood = new Batch()
  wood.split(new V(0, 0, -0.214), new V(0, 0, 0.214), 0.102)
  const log = wood.build('split log', m)
  log.parent = grip
  const bundle = [
    log,
    ...[1, 2, 3].map((i) => log.clone('split log ' + i, grip)),
  ]
  bundle.forEach((piece, i) => {
    piece.position.set(
      [0, -0.135, -0.065, 0.055][i],
      0.061 + (i > 1 ? 0.103 : 0),
      0.057,
    )
    piece.rotation.set(-0.08, -0.24, i === 2 ? Math.PI : 0)
  })
  const match = new Batch()
  match.rod(new V(0, 0, 0), new V(-0.051, 0.075, 0.167), 0.005, S.Wood)
  match.oval(-0.051, 0.076, 0.168, 0.009, 0.012, 0.013, S.Glow, 1.7)
  const stick = match.build('match', m)
  stick.parent = grip
  grip.setEnabled(false)
  leftGrip.setEnabled(false)
  return {
    grip,
    leftGrip,
    bowl,
    surface,
    head,
    log,
    bundle,
    stick,
    armSleeve,
    leftSleeve,
    anchorSleeve,
    anchorLeftSleeve,
  }
}
type Dropped = {
  mesh: Mesh
  velocity: V
  spin: number
  rest: boolean
  meal?: Meal
  beer?: boolean
  /** Liquid left in a thrown bottle (0..1) — spills as stains, steam or aroma when it shatters. */
  beerLevel?: number
  debris?: number
  wood?: Firewood
  /** A whole round that toppled or was dropped. */
  round?: Billet
  cigarette?: {
    burn: number
    ash: number
    cherry: number
    lit: boolean
    smolder: number
    visual: CigaretteVisual
    wispAcc: number
    scorch?: number
  }
}
export function createHands(
  cam: FreeCamera,
  m: Material,
  s: Sauna,
  c: Config,
  sound: Sound,
  glass: Glass,
  effects: Effects,
  paintSnow?: (x: number, z: number, power?: number, radius?: number) => void,
  stains?: Stains,
  fire?: FireMap,
  markSnow: (x: number, z: number) => number | void = () => 0,
  peekSnowPee: (x: number, z: number) => number = () => 0,
) {
  const {
    grip,
    leftGrip,
    bowl,
    surface,
    head,
    log,
    bundle,
    stick,
    armSleeve,
    leftSleeve,
    anchorSleeve,
    anchorLeftSleeve,
  } = rig(m, cam)
  const carrier = carriers(m, s, c, cam, grip, log, sound, markSnow)
  let cover = 0, dosePot = false
  const pourMode = createPourMode({ cam, s, c, sound, effects, grip, head, surface })
  effects.hooks.push(pourMode.draw)
  let wipe: V | undefined,
    towelSoil = 0,
    strokeAt = -1,
    wipeSoundAt = -1,
    strokePoint: V | undefined,
    extinguishing = false,
    extFoamAcc = 0
  const dropped: Dropped[] = []
  const chop = createChopGame({
    stains,
    cam,
    m,
    s,
    c,
    sound,
    effects,
    host: {
      holding: () => holding,
      carry(round) {
        if (round) {
          holding = 'round'
          age = 0
        } else if (holding === 'round') holding = ''
      },
      stash() {
        if (holding === 'axe') release()
      },
      pickAxe: () => pickup('axe'),
      say: (msg) => announce(msg),
      loose,
      dropRound(mesh, velocity, spin, round) {
        const rounds = dropped.filter((b) => b.round)
        if (rounds.length >= 6) {
          rounds[0].mesh.dispose()
          dropped.splice(dropped.indexOf(rounds[0]), 1)
        }
        dropped.push({ mesh, velocity, spin, rest: false, round })
      },
    },
  })
  const drops: Drop[] = []
  const kitchen = cooktop(m)
  const smoking = new Smoking()
  let meal: Meal | undefined, snack: Mesh | undefined, prep: Prep | undefined
  let sizzle = 0
  /** Per-hand bottle state: 'right' is the `holding` slot, 'left' the `offhand` slot. */
  type BeerHand = { opened: boolean; level: number; emptyNotified: boolean }
  const freshBeer = (): BeerHand => ({
    opened: false,
    level: 1,
    emptyNotified: false,
  })
  let rightBeer = freshBeer(),
    leftBeer = freshBeer()
  const beerOf = (hand: 'right' | 'left') =>
    hand === 'right' ? rightBeer : leftBeer
  function displayFood() {
    snack?.dispose()
    snack = undefined
    if (!meal?.bites) return
    const inLeft = offhand === meal.kind
    snack = serving(meal, m).mesh
    snack.parent = inLeft ? leftGrip : grip
    snack.position.set(inLeft ? 0.141 : -0.141, 0.038, 0)
    snack.rotation.set(meal.down * Math.PI, 0, 0)
  }
  function takeFood(item: Meal) {
    prep = undefined
    meal = item
    pickup(item.kind)
    displayFood()
    if (!offhand) {
      announce(
        item.state === 'Raw'
          ? 'Aim at the grate on either stove'
          : item.state + ' · ' + item.kind,
      )
    }
  }
  function placeFood(index: number, item: Meal, start?: V) {
    item.flight = start ? flipTime : 0
    s.grill[index] = item
    kitchen.place(item, index, start)
    if (!s.cookingPower(index)) announce('Cold grate · light the stove')
    else announce('Listen for the sizzle · E to flip')
  }
  function cut() {
    if (!prep) return
    const hit = prep.cut()
    if (hit === undefined) return
    const isSteak = prep.mode === 'tenderize'
    if (isSteak) {
      // Meaty wooden mallet thump + flaky salt/pepper scatter!
      sound.burst(hit ? 460 : 520, 0.16, hit ? 0.36 : 0.28, 0.08)
      sound.tone(
        hit ? 145 : 167,
        0.2,
        0.11,
        0.09,
        false,
        0.004,
        hit ? 68 : 440,
      )
      if (hit) {
        sound.burst(2800, 0.12, 0.14, 0.13)
        sound.tone(392 * 1.2 ** prep.streak, 0.24, 0.055, 0.16)
      }
      announce(
        !hit
          ? 'Flopped! · try again'
          : prep.meal.cuts === 3
            ? (prep.streak === 3 ? 'Perfectly tenderized!' : 'Tenderized & seasoned!') +
              ' · +25% richer sear'
            : 'Tenderize ×' + prep.streak + ' · salt & pepper',
      )
    } else {
      sound.burst(hit ? 1760 : 520, 0.18, 0.29, 0.09)
      sound.tone(
        hit ? 420 : 167,
        0.24,
        0.085,
        0.11,
        false,
        0.005,
        hit ? 184 : 476,
      )
      if (hit) sound.tone(441 * 1.25 ** prep.streak, 0.27, 0.064, 0.17)
      announce(
        !hit
          ? 'Boing! · try again'
          : prep.meal.cuts === 3
            ? (prep.streak === 3 ? 'Perfect trio!' : 'Scored!') +
              ' · +25% faster grilling'
            : 'Score ×' + prep.streak,
      )
    }
  }
  const reach = new V(0, 0, 0)
  let dosing = -1,
    released = 0,
    pour = 0
  let holding = '',
    offhand = '',
    active = false,
    age = 10,
    leftAge = 10,
    handTime = 0,
    lastYaw = 0,
    tilt = 0,
    tiltSpeed = 0,
    walking = 0,
    beerFill = 1,
    beerSloshX = 0,
    beerSloshZ = 0,
    beerFoam = 0.25,
    beerDrinkHeld = false,
    beerDrinkSide: 'right' | 'left' | '' = '',
    beerQuickSip = 0,
    beerPose = 0,
    beerGlugAcc = 0,
    beerPullAmount = 0,
    beerSpilling = false,
    beerSpillHeld = false,
    beerSpillTap = 0,
    beerSpillPose = 0,
    beerSpillAcc = 0,
    lastSpillNote = -10,
    lastAlcoholStage = '',
    lastTransfer = 0,
    gesture = '',
    gestureAge = 10,
    leftGesture = '',
    leftGestureAge = 10,
    tubExit = V.Zero(),
    match = false,
    doorPass:
      | {
          t: number
          dur: number
          fromX: number
          fromZ: number
          toX: number
          toZ: number
          vented: boolean
        }
      | undefined
  const isConsumable = (k: string) =>
    k === 'beer' ||
    k === 'cigarette' ||
    k === 'matches' ||
    k === 'steak' ||
    k === 'sausage'
  const categoryOf = (k: string) =>
    k === 'beer'
      ? 'beer'
      : k === 'cigarette'
        ? 'cigarette'
        : k === 'matches'
          ? 'matches'
          : k === 'steak' || k === 'sausage'
            ? 'meat'
            : ''
  const hasCat = (cat: 'beer' | 'cigarette' | 'matches' | 'meat') =>
    categoryOf(holding) === cat || categoryOf(offhand) === cat
  // A second beer may join the first (double-fisting); other categories stay one per pair.
  const canPairWith = (cat: 'beer' | 'cigarette' | 'matches' | 'meat') =>
    isConsumable(holding) && !offhand && (cat === 'beer' || !hasCat(cat))
  const hasBeer = () => holding === 'beer' || offhand === 'beer'
  const hasMatches = () => holding === 'matches' || offhand === 'matches'
  let announce = (msg: string) => {},
    sit = (index: number) => {},
    getSeat = () => -1,
    openSpeaker = () => {},
    toggleSpeakerMusic = () => {},
    isVideoActive = () => false
  const gear = () => props?.gear.items.find((i) => i.key === holding)
  const recent = () =>
    s.pourAge < 2.2 || s.woodAge < 1.04 || s.refillAge < 1.5 || dosing >= 0
  const oil = () => (holding.startsWith('oil:') ? holding.slice(4) : '')
  const waterLevel = () => 0.49 + (0.238 * s.water) / 2000
  function wire(
    msg: typeof announce,
    seat: typeof sit,
    which: typeof getSeat,
    speaker?: {
      open: () => void
      toggle: () => void
      playing: () => boolean
    },
  ) {
    announce = msg
    sit = seat
    getSeat = which
    if (speaker) {
      openSpeaker = speaker.open
      toggleSpeakerMusic = speaker.toggle
      isVideoActive = speaker.playing
    }
  }
  function promoteOffhand() {
    if (holding || !offhand) return
    if (offhand === 'beer') {
      rightBeer = leftBeer
      leftBeer = freshBeer()
    }
    holding = offhand
    offhand = ''
    age = 0.22
    gesture = ''
    gestureAge = 10
    leftGesture = ''
    leftGestureAge = 10
    if (meal && holding === meal.kind) displayFood()
  }
  function clearRightOnly() {
    if (holding === 'cigarette') {
      smoking.clear()
      props?.gear.cig.update(0, 0, 0, false)
      effects.emberTip = null
    }
    if (meal && holding === meal.kind) {
      meal = undefined
      displayFood()
    }
    if (holding === 'beer') {
      rightBeer = freshBeer()
      beerSpilling = false
    }
    holding = ''
    gesture = ''
    gestureAge = 10
    promoteOffhand()
    if (!holding && !offhand) {
      armSleeve.setEnabled(false)
      grip.setEnabled(false)
      leftSleeve.setEnabled(false)
      leftGrip.setEnabled(false)
    }
  }
  function clearOffhandOnly() {
    if (meal && offhand === meal.kind) {
      meal = undefined
      displayFood()
    }
    if (offhand === 'beer') leftBeer = freshBeer()
    offhand = ''
    leftGesture = ''
    leftGestureAge = 10
    leftSleeve.setEnabled(false)
    leftGrip.setEnabled(false)
  }
  function release() {
    if (holding === 'pot' && s.pot.location === 'held') s.pot.location = s.outdoors ? 'porch' : 'floor'
    if (holding === 'snowball') s.pot.unpack()
    carrier.stop()
    air.reset()
    endClean()
    contact = dryPose = 0
    drying = false
    towelSoil = 0
    extinguishing = false
    cancelPlacement()
    pourMode.cancel()
    meal = undefined
    prep = undefined
    displayFood()
    smoking.clear()
    props?.gear.cig.update(0, 0, 0, false)
    effects.emberTip = null
    s.unscoop()
    if (holding === 'round') chop.dropHeld(0.4)
    holding = ''
    offhand = ''
    rightBeer = freshBeer()
    leftBeer = freshBeer()
    beerSpilling = false
    chop.cancel()
    gesture = ''
    gestureAge = 10
    leftGesture = ''
    leftGestureAge = 10
    match = false
    dosing = -1
    armSleeve.setEnabled(false)
    grip.setEnabled(false)
    leftSleeve.setEnabled(false)
    leftGrip.setEnabled(false)
  }
  function reset() {
    carrier.reset()
    release()
    wipe = undefined
    strokePoint = undefined
    glass.clear()
    s.clearBeers()
    rightBeer = freshBeer()
    leftBeer = freshBeer()
    beerFill = 1
    beerDrinkHeld = false
    beerDrinkSide = ''
    beerQuickSip = 0
    beerPose = 0
    beerGlugAcc = 0
    beerPullAmount = 0
    beerSpilling = false
    beerSpillPose = 0
    beerSpillAcc = 0
    lastAlcoholStage = ''
    doorPass = undefined
    kitchen.clear()
    drops.length = 0
    reach.setAll(0)
    dropped.splice(0).forEach((o) => o.mesh.dispose())
    chop.reset()
    active = false
    if (s.carried) holding = 'log'
  }
  function setMode(on: boolean) {
    cancelPlacement()
    active = on
    lastYaw = cam.rotation.y
    if (
      !on &&
      holding !== 'log' &&
      holding !== 'round' &&
      !meal &&
      holding !== 'beer' &&
      holding !== 'cigarette' &&
      holding !== 'matches'
    )
      release()
    if (!on) {
      armSleeve.setEnabled(false)
      grip.setEnabled(false)
      leftSleeve.setEnabled(false)
      leftGrip.setEnabled(false)
      glass.end()
      wipe = strokePoint = undefined
    }
  }
  function command(name: Action) {
    if (name === 'pour') pourMode.cancel()
    const msg = s.act(name, c)
    if (!msg) return
    if (
      ['Kindling lit', 'Birch log added', 'Filling bucket'].includes(msg) ||
      (name === 'pour' && s.pourAge === 0)
    )
      sound.cue(name, s)
    if (msg === 'Kindling lit') {
      match = true
      age = 0
    }
    if (name === 'pour' && !s.loaded) holding = ''
    announce(msg)
  }
  function load(dest: 'sauna' | 'tub') {
    if (!s.queueWood(dest)) {
      if (!s.transfer) announce('Firebox full')
      return
    }
    if (dest === 'sauna' && s.lit && s.stones >= 180) {
      const { sx, sz } = dimensions(c)
      const hot = clamp((s.stones - 170) / 140)
      effects.emitSparks(
        new V(sx, 0.52, sz - 0.46),
        Math.round(6 + 12 * hot),
        1.1 + 1.1 * hot,
        0.1,
        1.1 + 0.7 * hot,
      )
    }
    if (!s.carried) holding = ''
  }
  function quickStoke() {
    if (!s.quickLoadSauna(c)) {
      if (!s.transfer) announce('Firebox full')
      return
    }
    if (!s.carried) holding = ''
    // Brisk hatch open -> log slide -> cast-iron latch shut.
    sound.tone(382, 0.22, 0.062, 0, false, 0.015, 277)
    sound.burst(453, 0.12, 0.18, 0.05)
    sound.burst(520, 0.16, 0.22, 0.24)
    sound.tone(360, 0.22, 0.062, 0.48, false, 0.015, 96)
    sound.burst(440, 0.14, 0.2, 0.54)
    const { sx, sz } = dimensions(c)
    const hot = clamp((s.stones - 170) / 140)
    effects.emitSparks(
      new V(sx, 0.52, sz - 0.44),
      Math.round(5 + 10 * hot),
      0.9 + 0.9 * hot,
      0.08,
      0.9 + 0.6 * hot,
    )
    if (c.fireRisk && s.fireboxFlare >= 0.55 && s.stones >= 260) {
      announce(
        c.draft > 0.45
          ? 'Stove blazing · lower air intake before adding more'
          : 'Embers stirred · give it a moment',
      )
    }
  }
  function pickup(item: string, beer?: BeerHand) {
    const adding = holding === 'log' && item === 'log'
    if (item === 'log') {
      if (s.carried >= 4) return announce('Arms full · four logs')
      s.carried++
    }
    if (item === 'towel') props?.gear.cloth?.reset()
    const incoming = item === 'beer' ? { ...(beer ?? freshBeer()) } : undefined
    if (incoming) {
      incoming.emptyNotified = incoming.level <= 0.004
      beerDrinkHeld = false
      beerQuickSip = 0
      beerPose = 0
      beerPullAmount = 0
      beerSpilling = false
    }
    const cat = categoryOf(item)
    if (cat && canPairWith(cat)) {
      // Dual-wielding two consumables! Cigarette always takes right hand so
      // LMB/RMB smoke controls stay unified; the paired beer/meat/matches moves to left hand.
      if (item === 'cigarette') {
        if (holding === 'beer') {
          leftBeer = rightBeer
          rightBeer = freshBeer()
        }
        offhand = holding
        holding = 'cigarette'
        smoking.pickup()
        age = 0
        leftAge = 0.22
        if (meal && offhand === meal.kind) displayFood()
        announce(
          offhand === 'matches'
            ? 'Cigarette + Matches · E or F to light up'
            : 'Unlit cigarette + ' +
                (offhand === 'beer' ? 'Beer' : offhand) +
                ' · Light at matchbox or stove',
        )
      } else {
        offhand = item
        leftAge = 0
        if (incoming) leftBeer = incoming
        if (holding === 'cigarette') {
          announce(
            item === 'matches'
              ? 'Cigarette + Matches · E or F to light up'
              : 'Cigarette + ' +
                  (item === 'beer' ? 'Beer' : item) +
                  ' · LMB/RMB smoke · F ' +
                  (item === 'beer' ? 'sip' : 'bite'),
          )
        } else {
          announce(
            (holding === 'beer' ? 'Beer' : holding) +
              ' + ' +
              (item === 'beer' ? 'Beer' : item) +
              ' · LMB right · RMB/F left',
          )
        }
      }
      match = false
      sound.burst(540, 0.29, 0.26)
      return
    }
    if (item === 'cigarette') {
      smoking.pickup()
      announce('Unlit cigarette · Light with matches or a lit stove')
    }
    if (item === 'matches') {
      announce('Matches · Light stoves or cigarettes · Q put back')
    }
    if (incoming) {
      rightBeer = incoming
      beerFill = incoming.level
    }
    holding = item
    match = false
    if (!adding) age = 0
    sound.burst(540, 0.29, 0.26)
  }
  function consumeLog() {
    s.carried = Math.max(0, s.carried - 1)
    if (!s.carried) holding = ''
  }
  function strikeMatchVisual(pos?: V) {
    match = true
    age = 0
    sound.cigLight()
    const sparkPos =
      pos ?? cam.position.add(cam.getDirection(new V(0.08, -0.06, 0.36)))
    effects.emitSparks(sparkPos, 10, 1.15, 0.08, 1.35)
  }
  function lightCigarette(source: 'matches' | 'stove' | 'tub') {
    if (holding !== 'cigarette' || smoking.lit || smoking.finished) return false
    if (!smoking.light()) return false
    const tip = getCigaretteTipWorld()
    effects.emitSparks(tip, source === 'matches' ? 11 : 14, 1.25, 0.12, 1.35)
    if (source === 'matches') {
      match = true
      age = 0.72
    }
    announce(
      source === 'matches'
        ? 'Lit with matches · Hold LMB / E to inhale · RMB exhale'
        : 'Lit off the stove embers! · Hold LMB / E to inhale',
    )
    return true
  }
  function quickDoor() {
    if (s.paused || s.incapacitated || doorPass) return false
    const { door, rear } = dimensions(c)
    if (getSeat() >= 0) sit(-1)
    s.kneeling = false
    const leaving = cam.position.z >= rear
    doorPass = {
      t: 0,
      dur: 1.08,
      fromX: cam.position.x,
      fromZ: cam.position.z,
      toX: door,
      toZ: leaving ? rear - 0.72 : rear + 0.62,
      vented: false,
    }
    sound.tone(155, 0.24, 0.06, 0, false, 0.015, 285)
    sound.burst(420, 0.14, 0.16, 0.05)
    return true
  }
  function openDoor() {
    if (s.paused || s.incapacitated || doorPass) return
    if (!s.doorOpen) hinge('doorOpen')
  }
  function closeDoor() {
    if (s.doorOpen && !doorPass) hinge('doorOpen')
  }
  function toggleAimedDoor() {
    if (doorPass) return true
    if (holding === 'pot' || holding === 'snowball') return false
    const go = target()?.go
    if (go !== quickDoor && go !== closeDoor) return false
    if (!s.paused && !s.incapacitated) hinge('doorOpen')
    return true
  }
  function hinge(which: 'doorOpen' | 'hatchOpen' | 'tubOpen') {
    const { door, rear } = dimensions(c)
    const p = cam.position
    if (
      which === 'doorOpen' &&
      s.doorOpen &&
      Math.abs(p.x - door) < 0.73 &&
      p.z > rear - 1.11 &&
      p.z < rear + 0.32
    )
      return announce('Step clear of the doorway')
    s[which] = !s[which]
    sound.tone(
      which === 'doorOpen' ? 127 : 382,
      0.32,
      0.073,
      0,
      false,
      0.02,
      s[which] ? 277 : 96,
    )
    sound.burst(453, 0.18, 0.26, 0.18)
    if (which === 'doorOpen')
      announce(
        s.doorOpen
          ? 'Door open · airing the room'
          : 'Door closed · keeping heat in',
      )
  }
  let drying = false, dryPose = 0, dryTime = 0
  function holdDry(down: boolean) {
    drying = false
    if (!down || !active || holding !== 'towel' || s.paused || s.incapacitated || scrub || wipe) return
    if (s.swimming || s.diving || s.bathing) return announce('Step out of the water first')
    if (towelSoil > 0) return announce('Rinse the towel under the tap first')
    if (s.outdoors && sky(c).weather === 3) return announce('Get out of the rain to dry off')
    if (!s.wetSkin) return announce('Already dry')
    air.reset()
    dryTime = 0
    drying = true
  }
  const air = new AirStroke()
  function pushAir(spin: boolean) {
    s.fan(spin ? 1.5 : 1)
    sound.burst(holding === 'fan' ? 1140 : 680, spin ? 0.41 : 0.5, 0.18, 0, 0.11)
  }
  function holdAir(kind: 'wave' | 'spin', down: boolean, tap = false) {
    if (!down) {
      air.release(kind)
      return false
    }
    if (!active || s.paused || s.incapacitated || recent() || match || wipe || scrub || drying ||
        (holding !== 'towel' && holding !== 'fan')) return false
    if (kind === 'wave' ? !target()?.wave : !altLabel().startsWith('Spin ')) return false
    if (air.start(kind, tap)) pushAir(kind === 'spin')
    return true
  }
  function activity(kind: string) {
    if (gestureAge < 1.12) return
    gesture = kind
    gestureAge = 0
    if (kind === 'uncap') {
      sound.tone(760, 0.146, 0.12, 0.34, false, 0.003, 1390)
      sound.burst(3400, 0.68, 0.24, 0.35)
    } else if (kind === 'bite') {
      sound.burst(meal?.state === 'Burnt' ? 2750 : 1450, 0.21, 0.28, 0.46)
      for (let j = 0; j < 3; j++)
        sound.tone(147, 0.093, 0.048, 0.52 + j * 0.154, false, 0.008, 63)
    } else if (kind === 'beer') {
      sound.burst(1200, 0.35, 0.2, 0.26)
      for (let i = 0; i < 3; i++)
        sound.tone(261, 0.16, 0.063, 0.49 + i * 0.13, false, 0.02, 118)
    } else if (kind === 'cigarette' || kind === 'ring') {
      sound.burst(1760, 0.94, 0.13)
      if (kind === 'ring') sound.tone(194, 0.13, 0.034, 0.8, false, 0.02, 106)
    } else {
      s.fan(kind === 'whisk' ? 0.65 : 1)
      sound.burst(kind === 'whisk' ? 2150 : 730, 0.58, 0.29, 0, 0.14)
      announce(kind === 'whisk' ? 'Birch whisk · rustle' : 'Wave · moving air')
    }
  }
  function loose(position: V, velocity: V, spin: number, yaw: number, wood: Firewood) {
    const mesh = log.clone('loose wood', null)
    mesh.parent = null
    const scale = wood.kindling ? 0.7 : 1
    mesh.scaling.set(scale, scale, 1)
    mesh.setEnabled(true)
    mesh.position.copyFrom(position)
    mesh.rotation.set(0.26, yaw, 0)
    const logs = dropped.filter(
      (b) => !b.debris && !b.meal && !b.beer && !b.cigarette && !b.round,
    )
    if (logs.length >= 36) {
      logs[0].mesh.dispose()
      dropped.splice(dropped.indexOf(logs[0]), 1)
    }
    dropped.push({ mesh, velocity, spin, rest: false, wood })
  }
  function leaveTub() {
    if (!s.bathing) return
    beerSpilling = false
    s.bathing = false
    cam.position.copyFrom(tubExit)
    sound.burst(775, 0.84, 0.42)
  }
  function pane(dir: V) {
    if (
      !active ||
      s.paused ||
      s.incapacitated ||
      s.outdoors ||
      (s.condensation < 0.025 && !glass.hasFog()) ||
      s.transfer ||
      match ||
      recent() ||
      (holding && holding !== 'towel')
    )
      return
    return glass.aim(cam.position, dir)
  }
  /** RMB wipe test: foggy glass under the crosshair, within arm's reach, hand empty or towel. */
  /** One place for every cough: smoking, foul air, stale air. Sound plus breath puff and spray. */
  function applyCough(heavy = false) {
    sound.cigCough(heavy)
    const fwd = cam.getDirection(V.Forward())
    const mouth = cam.position.add(new V(0, -0.06, 0)).addInPlace(fwd.scale(0.15))
    effects.emitCough(mouth, fwd, heavy)
  }
  /** Where the crosshair meets a stain, extinguisher foam, soot or active flame within reach. */
  const patchRadius = towelPad.radius - 0.04
  let scrub: ScrubStroke | undefined
  let contact = 0, dragLag = 0, padSpeed = 0, cleanGlow = 0
  const padPoint = new V()
  function endClean() {
    scrub = undefined
  }
  function stainAim(dir: V) {
    if ((!stains && !fire) || s.paused || s.incapacitated || dir.y > -0.03) return
    const eye = cam.position
    const { w, rear } = dimensions(c)
    if (!s.outdoors) {
      for (const h of [0.79, 0.397, 0.03]) {
        const k = (h - eye.y) / dir.y
        if (k <= 0 || k > 2.4) continue
        const x = eye.x + dir.x * k,
          z = eye.z + dir.z * k
        if (Math.abs(x) > w || z < rear || z > 2) continue
        const hasStain = !!stains && stains.field.patch('indoor', x, z, patchRadius, h) > 0
        const fCell = fire ? fire.field.at(x, z) : { fire: 0, char: 0, foam: 0, heat: 0 }
        const hasFireOrFoam = h === 0.03 && (
          (holding === 'water' && fCell.fire > 0.05) ||
          (holding === 'towel' && (fCell.foam > 0.06 || (fCell.char > 0.08 && fCell.fire < 0.05))))
        if (hasStain || hasFireOrFoam) {
          return {
            where: 'indoor' as const,
            x,
            z,
            y: h,
            kind: fCell.fire > 0.05 ? ('fire' as const) : hasStain ? ('stain' as const) : ('soot' as const),
          }
        }
      }
      return
    }
    if (!stains) return
    const land = yard(c.level)
    for (let k = 0.3; k < 3.2; k += 0.12) {
      const x = eye.x + dir.x * k,
        y = eye.y + dir.y * k,
        z = eye.z + dir.z * k
      if (y <= ground(land, x, z) + 0.06) {
        return stains.field.patch('yard', x, z, patchRadius, 0) > 0
          ? { where: 'yard' as const, x, z, y: ground(land, x, z), kind: 'stain' as const }
          : undefined
      }
    }
  }
  const cleanTool = () =>
    holding === 'towel' ? 'towel' : holding === 'water' && s.loaded > 20 ? 'water' : ''
  function canClean(dir: V) {
    const hit = !!cleanTool() ? stainAim(dir) : undefined
    if (!hit) return false
    if (hit.kind === 'fire') return holding === 'water'
    if (hit.kind === 'soot') return holding === 'towel'
    return !!stains && c.vomitCleanup
  }
  /** Scrub (towel) or rinse/douse (ladle water) a stain, soot/foam or flame under the crosshair. */
  function clean(dir: V, dt: number) {
    if (s.paused || s.incapacitated || !dt) return false
    const tool = cleanTool()
    const hit = tool ? stainAim(dir) : undefined
    if (!hit || (hit.kind === 'fire' && tool !== 'water') ||
        (hit.kind === 'stain' && !c.vomitCleanup)) {
      endClean()
      return false
    }
    let removed = 0
    if (hit.kind === 'fire' && tool === 'water' && fire) {
      const res = fire.field.extinguish(hit.x, hit.z, 0.36, dt * 3.1, 'water')
      fire.flush()
      removed = res.suppressed + res.cooled
      if (removed > 0.01) {
        s.fire = Math.max(0, s.fire - dt * 0.32)
        if (Math.random() < dt * 16) {
          effects.emitSmokePuff(
            new V(hit.x, hit.y + 0.05, hit.z),
            new V((Math.random() - 0.5) * 0.22, 0.45 + Math.random() * 0.25, (Math.random() - 0.5) * 0.22),
            0.05,
            0.22,
            0.8,
            0.35,
            0.08,
          )
        }
      }
      const used = Math.min(s.loaded - 20, 110 * dt)
      for (const id in s.loadedMix) s.loadedMix[id] *= 1 - used / Math.max(1, s.loaded)
      s.loaded -= used
      if (s.time - wipeSoundAt > 0.14) {
        wipeSoundAt = s.time
        sound.hiss(0.45, 130)
      }
      return removed > 0
    }
    if (tool === 'towel') {
      drying = false
      if (!scrub) {
        scrub = new ScrubStroke()
        air.reset()
      }
      if (stains) removed = scrub.sweep(stains.field, hit, cam.rotation.y, dt)
      const local = V.TransformCoordinates(new V(hit.x, hit.y, hit.z), cam.getViewMatrix())
      local.scaleInPlace(0.78 / Math.max(0.3, local.z))
      local.x += 0.055 + scrub.offset
      local.y -= 0.041 + 0.014 * Math.cos(handTime * 25)
      padPoint.copyFrom(local)
      padSpeed = scrub.speed
      if (removed && scrub.progress >= 1 && cleanGlow <= 0) {
        cleanGlow = 0.55
        sound.tone(740, 0.14, 0.044, 0, false, 0.012, 988)
        sound.tone(1109, 0.21, 0.03, 0.068)
      }
    } else if (stains) {
      removed = stains.field.scrub(hit.where, hit.x, hit.z, 0.22, Math.min(0.5, dt * 3), hit.y)
    }
    if (stains && removed) {
      if (hit.where === 'indoor') {
        s.indoorStain = stains.field.total('indoor', 'vomit')
        s.peeStain = stains.field.total('indoor', 'pee')
      }
      stains.flush()
    }
    if (fire && hit.where === 'indoor' && tool === 'towel') {
      removed += fire.field.scrub(hit.x, hit.z, 0.22, Math.min(0.5, (1.75 + padSpeed) * dt))
      fire.flush()
    }
    if (tool === 'water') {
      const used = Math.min(s.loaded - 20, 80 * dt)
      for (const id in s.loadedMix) s.loadedMix[id] *= 1 - used / Math.max(1, s.loaded)
      s.loaded -= used
    } else towelSoil = clamp(towelSoil + removed * 0.065)
    if (s.time - wipeSoundAt > 0.12) {
      wipeSoundAt = s.time
      if (tool === 'water') sound.burst(1500, 0.2, 0.09)
      else if (removed > 0) sound.wipe(0.36 + padSpeed * 0.45, 0.62 + towelSoil * 0.32)
    }
    return removed > 0
  }
  /** Raycast foam nozzle against indoor cabin floor/benches/walls/stove and suppress fire. */
  function sprayExtinguisher(dir: V, dt: number) {
    if (holding !== 'extinguisher' || s.paused || s.incapacitated || dt <= 0) {
      extinguishing = false
      return false
    }
    if (s.extinguisherCharge <= 0.005) {
      extinguishing = false
      return false
    }
    extinguishing = true
    s.extinguisherCharge = Math.max(0, s.extinguisherCharge - dt / 14)
    const eye = cam.position
    const fwd = dir.clone().normalize()
    const right = V.Cross(V.Up(), fwd).normalize()
    const nozzle = eye
      .add(fwd.scale(0.52))
      .addInPlace(right.scale(0.16))
      .addInPlaceFromFloats(0, -0.14, 0)
    // Emit pressurized CO2/foam billowing stream!
    extFoamAcc += dt * 44
    const puffs = Math.min(6, Math.floor(extFoamAcc))
    extFoamAcc -= puffs
    for (let i = 0; i < puffs; i++) {
      effects.emitFoam(nozzle, fwd)
    }
    if (!s.outdoors && fire) {
      const { w, rear, sx, sz } = dimensions(c)
      let bestT = 3.8
      let hitX = eye.x + fwd.x * bestT
      let hitZ = eye.z + fwd.z * bestT
      let hitStove = false
      const toStove = new V(sx - eye.x, 0.65 - eye.y, sz - eye.z)
      const proj = V.Dot(toStove, fwd)
      if (proj > 0 && proj < bestT) {
        const perp = toStove.subtract(fwd.scale(proj)).length()
        if (perp < 0.62) {
          hitStove = true
          bestT = proj
          hitX = sx
          hitZ = sz - 0.55
        }
      }
      if (fwd.y < -0.02) {
        for (const h of [0.79, 0.397, 0.03]) {
          const t = (h - eye.y) / fwd.y
          if (t > 0.15 && t < bestT) {
            const x = eye.x + fwd.x * t
            const z = eye.z + fwd.z * t
            if (Math.abs(x) <= w + 0.05 && z >= rear - 0.05 && z <= 2.05) {
              bestT = t
              hitX = x
              hitZ = z
              break
            }
          }
        }
      }
      for (const wallX of [-w, w]) {
        if (Math.abs(fwd.x) > 0.01) {
          const t = (wallX - eye.x) / fwd.x
          if (t > 0.15 && t < bestT) {
            const z = eye.z + fwd.z * t
            const y = eye.y + fwd.y * t
            if (z >= rear && z <= 2 && y >= 0 && y <= 2.65) {
              bestT = t
              hitX = wallX
              hitZ = z
            }
          }
        }
      }
      for (const wallZ of [rear, 2]) {
        if (Math.abs(fwd.z) > 0.01) {
          const t = (wallZ - eye.z) / fwd.z
          if (t > 0.15 && t < bestT) {
            const x = eye.x + fwd.x * t
            const y = eye.y + fwd.y * t
            if (Math.abs(x) <= w && y >= 0 && y <= 2.65) {
              bestT = t
              hitX = x
              hitZ = wallZ
            }
          }
        }
      }
      const res = fire.field.extinguish(hitX, hitZ, 0.54, dt * 3.8, 'foam')
      fire.flush()
      if (res.suppressed > 0.01 || hitStove) {
        s.fire = Math.max(0, s.fire - dt * (hitStove ? 0.58 : 0.35))
        if (hitStove && s.lit && s.hatchOpen) {
          s.burn = Math.max(0, s.burn - dt * 0.55)
          if (s.burn < 0.05) s.lit = false
        }
      }
    }
    return true
  }
  function canWipeAt(dir: V) {
    if (!c.rmbWipe || drying) return false
    const p = pane(dir)
    return !!p && V.Distance(cam.position, p) <= RMB_REACH
  }
  function draw(dir: V, mode: 'finger' | 'palm' = 'finger') {
    const p = pane(dir)
    if (!p) {
      glass.end()
      return false
    }
    wipe = undefined
    const towel = holding === 'towel'
    const brush =
      mode === 'palm'
        ? towel
          ? BRUSH.towel
          : BRUSH.palm
        : towel
          ? { ...BRUSH.towel, radius: 0.166 }
          : BRUSH.finger
    // Seconds since the previous stamp of this stroke (0 starts a new one).
    const sinceLast = strokeAt >= 0 ? s.time - strokeAt : 0
    const dt = sinceLast > 0 && sinceLast < 0.25 ? Math.max(sinceLast, 0.008) : 0
    const speed = strokePoint && dt > 0 ? V.Distance(p, strokePoint) / dt : 0
    if (mode === 'palm') {
      if (s.time - wipeSoundAt > 0.09) {
        wipeSoundAt = s.time
        sound.wipe(speed / 1.2, brush.wet)
      }
    } else if (s.time - strokeAt > 0.18) sound.burst(1380, 0.22, 0.11)
    strokeAt = s.time
    strokePoint = p
    glass.stroke(p, brush, dt)
    return true
  }
  function target() {
    const { w, rear, door, porchTowels, bx, bz, sx, sz, seats } = dimensions(c)
    // Drunk aim: the interaction ray wanders slowly (IDEAS.md A4).
    const jit = aimJitter(s.time, 0.02 * s.impairControl)
    const eye = cam.position,
      dir = jit.yaw || jit.pitch
        ? cam.getDirection(new V(jit.yaw, jit.pitch, 1)).normalize()
        : cam.getDirection(V.Forward())
    type Hit = {
      text: string
      go: () => void
      score: number
      adjust?: (sign: number) => void
      wave?: boolean
      alt?: string
      other?: () => void
    }
    let selected: Hit | undefined
    const add = (
      x: number,
      y: number,
      z: number,
      r: number,
      text: string,
      go: () => void,
      range = 1.95,
      adjust?: (sign: number) => void,
    ) => {
      const d = new V(x, y, z).subtract(eye),
        dist = d.length(),
        along = V.Dot(d, dir)
      if (along < 0) return
      const score = V.Cross(dir, d).length() / r
      if (score > 1 || (selected && selected.score < score)) return
      selected =
        dist > range
          ? {
              text: 'Move closer · ' + text,
              go: () => announce('Walk a little closer'),
              score,
            }
          : { text, go, score, adjust }
    }
    const offer = (text: string, go: () => void): Hit => ({
      text,
      go,
      score: 1,
    })
    const { tub, stove, stump, stack } = yard(c.level)
    const seat = getSeat()
    if (s.transfer)
      return offer(
        s.transfer === 'saunaQuick'
          ? 'Adding log…'
          : s.queued
            ? 'Loading · ' + (s.queued + 1) + ' in line'
            : s.carried
              ? 'Load another piece'
              : 'Loading…',
        () => {
          if (s.transfer && s.transfer !== 'saunaQuick') load(s.transfer)
        },
      )
    const cleanHit = cleanTool() ? stainAim(dir) : undefined
    if (cleanHit && canClean(dir))
      return offer(
        cleanHit.kind === 'fire'
          ? 'Douse flames · hold LMB'
          : cleanHit.kind === 'soot'
            ? 'Wipe foam / soot · hold LMB'
            : holding === 'towel'
              ? 'Hold LMB · scrub side to side'
              : 'Rinse the stain · hold LMB',
        () => announce('Hold LMB to ' + (cleanHit.kind === 'fire' ? 'douse' : 'clean')),
      )
    const panePoint = pane(dir)
    if (panePoint)
      return offer(
        c.rmbWipe
          ? 'Wipe glass · LMB finger · RMB wide wipe'
          : holding === 'towel'
            ? 'Wipe glass · drag for broad strokes'
            : 'Wipe glass · drag to draw',
        () => {
          wipe = panePoint
          glass.end()
          gestureAge = 0
          gesture = 'wipe'
          sound.burst(1124, 0.67, 0.23, 0, 0.24)
        },
      )
    const portable =
      !!meal ||
      holding === 'beer' ||
      holding === 'cigarette' ||
      holding === 'matches'
    const rightMeal = meal && holding === meal.kind ? meal : undefined
    const consume = rightMeal
      ? offer(
          'Bite · ' +
            rightMeal.doneness +
            ' ' +
            rightMeal.kind +
            ' · ' +
            rightMeal.bites,
          () => activity('bite'),
        )
      : holding === 'beer'
        ? offer(
            !rightBeer.opened
              ? 'Pop bottle cap'
              : rightBeer.level > 0.004
                ? beerDrinkHeld || beerQuickSip > 0
                  ? 'Drinking · ' + pct(rightBeer.level)
                  : 'Hold LMB / E to drink · ' + pct(rightBeer.level)
                : 'Empty · G set down · Q throw',
            () => {
              if (!rightBeer.opened) activity('uncap')
              else if (rightBeer.level > 0.004) beerQuickDrink('right')
              else toss()
            },
          )
        : holding === 'cigarette'
          ? offer(
              smoking.finished
                ? 'Filter burnt · Q to snap'
                : !smoking.lit
                  ? offhand === 'matches'
                    ? 'Light cigarette (matches)'
                    : 'Unlit cigarette · Light with matches or stove'
                  : smoking.coughing > 0
                    ? '*Cough!* Catching breath…'
                    : smoking.throwCharge >= 0
                      ? 'Snap cigarette · ' + Math.round(smoking.throwCharge * 100) + '%'
                      : smoking.inhaling
                        ? 'Inhaling… · ' + Math.round(smoking.lung * 100) + '%'
                        : smoking.lung > 0.14
                          ? 'Take a puff · RMB exhale · R/O ring'
                          : 'Take a puff · Hold LMB / E',
              () => {
                if (!smoking.lit && !smoking.finished) {
                  if (offhand === 'matches') lightCigarette('matches')
                  else announce('Light with matches or a lit stove')
                  return
                }
                smoking.quickPuff()
              },
            )
          : holding === 'matches'
            ? offer('Strike a match', () => strikeMatchVisual())
            : undefined
    const beerLabel = (b: { opened: boolean; level: number }) =>
      b.opened
        ? b.level > 0.004
          ? 'Take Beer · ' + pct(b.level)
          : 'Take empty bottle'
        : 'Take Beer'
    // Every placed bottle on this side of the cabin wall can be picked back up.
    const offerPlacedBeers = (r: number, range: number, lift: number) => {
      if (holding && !canPairWith('beer')) return
      for (const b of s.placedBeers) {
        if (b.outdoors !== s.outdoors) continue
        add(b.x, b.y + lift, b.z, r, beerLabel(b), () => {
          const i = s.placedBeers.indexOf(b)
          const taken = s.takePlacedBeer(i)
          if (taken)
            pickup('beer', {
              opened: taken.opened,
              level: taken.level,
              emptyNotified: false,
            })
        }, range)
      }
    }
    if (s.bathing) {
      offerPlacedBeers(0.28, 2.6, 0.05)
      if (selected) return selected
      if (hasBeer() && dir.y < -0.16) {
        return offer('Set beer on tub rim', () => putBeerDown())
      }
      return consume ?? offer('Step out of the tub', leaveTub)
    }
    if (s.swimming && !s.diving && s.body.shock > 0.3 && s.impair <= 0.6)
      return offer('Catch your breath…', () =>
        announce('Cold shock · breathe, then dive'),
      )
    if (s.swimming)
      return offer(s.diving ? 'Surface' : 'Dive under the ice water', () => {
        s.diving = !s.diving
        sound.burst(s.diving ? 320 : 1020, 0.71, 0.39)
      })
    const chopBusy = chop.busyOffer()
    if (chopBusy) return offer(chopBusy.text, chopBusy.go)
    const setMusicVol = (v: number) => {
      c.music = clamp(v)
      sound.tone(540 + c.music * 280, 0.06, 0.03, 0, false, 0.004)
      announce('Speaker volume · ' + pct(c.music))
    }
    const checkSpeaker = (range = 2.4) => {
      if (!c.speaker || s.outdoors) return
      const sp = speakerSpot(c)
      const playing = sound.track >= 0 || isVideoActive()
      const label = playing
        ? 'JBL Speaker · Music & YouTube'
        : 'JBL Speaker · Set up music'
      add(
        sp.x,
        sp.y + 0.08,
        sp.z,
        0.27,
        label,
        () => {
          sound.tone(620, 0.08, 0.038, 0, false, 0.004, 880)
          openSpeaker()
        },
        range,
        (sign) => setMusicVol(Math.round((c.music + sign * 0.05) * 20) / 20),
      )
      if (selected && selected.text === label) {
        selected.alt = playing ? 'Stop music' : 'Quick play'
        selected.other = () => {
          sound.tone(
            playing ? 520 : 440,
            0.12,
            0.04,
            0,
            false,
            0.006,
            playing ? 310 : 660,
          )
          toggleSpeakerMusic()
        }
      }
    }
    if (seat >= 0 && !s.outdoors && (!holding || portable)) {
      checkSpeaker(2.25)
      if (selected) return selected
    }
    if (seat >= 0 && consume) return consume
    if (prep) {
      return {
        ...offer(
          (prep.mode === 'tenderize' ? 'Strike in gold · ' : 'Score in gold · ') +
            prep.meal.cuts +
            '/3',
          cut,
        ),
        alt: 'Take now',
        other: () => {
          if (prep) takeFood(prep.meal)
        },
      }
    }
    const land = yard(c.level)
    if (s.outdoors && (!holding || canPairWith('meat'))) {
      for (const kind of foods) {
        const p = board(land, kind)
        const prepLabel =
          kind === 'steak' ? 'Tenderize & season steak' : 'Score sausage'
        if (!holding) {
          add(
            p.x,
            p.y,
            p.z,
            0.134,
            prepLabel,
            () => {
              prep = new Prep(kind)
              announce(
                kind === 'steak'
                  ? 'Strike three times in the gold zone to tenderize & season'
                  : 'Score three diagonal cuts in the gold zone',
              )
            },
            1.95,
          )
          if (selected && selected.text === prepLabel) {
            selected.alt = 'Take ' + kind
            selected.other = () => takeFood(new Meal(kind))
          }
        } else {
          // One hand is already holding beer or cigarette: grab food straight into offhand!
          add(
            p.x,
            p.y,
            p.z,
            0.134,
            'Take ' + kind,
            () => takeFood(new Meal(kind)),
            1.95,
          )
        }
      }
    }
    const slot = s.outdoors ? 1 : 0
    const hot = grate(c, slot),
      onTop = s.grill[slot]
    const d = hot.subtract(eye)
    if (
      (s.outdoors || c.saunaGrate) &&
      (!holding || meal || canPairWith('meat')) &&
      d.length() < 2.17 &&
      V.Dot(d, dir) > 0 &&
      V.Cross(d, dir).length() < (s.outdoors ? 0.235 : 0.283)
    ) {
      const cold = !s.cookingPower(slot)
      if (meal?.bites === 0) return offer('Last bite', () => {})
      if (meal)
        return offer(
          onTop
            ? 'Grate occupied'
            : 'Toss onto ' + (cold ? 'cold ' : '') + 'grate',
          () => {
            if (!meal || onTop) return
            const wasOffhand = offhand === meal.kind
            placeFood(
              slot,
              meal,
              eye.add(
                cam.getDirection(new V(wasOffhand ? -0.083 : 0.083, -0.15, 0.42)),
              ),
            )
            if (wasOffhand) clearOffhandOnly()
            else clearRightOnly()
            sound.burst(622, 0.3, 0.19)
          },
        )
      if (onTop) {
        if (onTop.flight) return offer('Airborne!', () => {})
        if (canPairWith('meat')) {
          return offer('Take ' + onTop.state + ' ' + onTop.kind, () => {
            s.grill[slot] = null
            takeFood(onTop)
          })
        }
        return {
          ...offer(
            'Flip · ' +
              onTop.doneness +
              ' ' +
              onTop.kind +
              ' · ' +
              (cold ? 'cold' : onTop.side),
            () => {
              if (onTop.flip()) sound.burst(937, 0.32, 0.21)
            },
          ),
          alt: 'Take ' + onTop.kind,
          other: () => {
            s.grill[slot] = null
            takeFood(onTop)
          },
        }
      }
    }
    if (seat >= 0 && !gear()) return offer('Stand up', () => sit(-1))
    if (seat < 0) {
      if (s.doorOpen) {
        for (const z of [rear - 0.18, rear - 0.53, rear - 0.92])
          add(
            door + 0.5,
            1.16,
            z,
            0.57,
            'Close cabin door',
            closeDoor,
            2.55,
          )
        add(
          door,
          1.22,
          rear,
          0.54,
          'Close cabin door',
          closeDoor,
          2.35,
        )
      } else {
        for (const y of [0.68, 1.22, 1.77])
          add(
            door,
            y,
            rear,
            0.597,
            s.outdoors ? 'Quick enter' : 'Quick exit',
            quickDoor,
            2.4,
          )
      }
    }
    const pot = s.pot
    if (holding === 'snowball') {
      const scent = describe(pot.heldBall?.mix ?? {}, true)
      const label = (scent ? scent + ' ' : '') + 'snowball'
      if (!s.outdoors) {
        add(sx, 1.13, sz, 0.55, 'Place ' + label + ' on stones', () => {
          const slot = pot.placeBall()
          if (slot < 0) return announce('Stones full · let the snow melt')
          carrier.placeBall(slot)
          holding = ''
          sound.burst(580, 0.16, 0.19)
          if (s.stones > 100) {
            announce(
              pot.balls[slot]?.mix.pee
                ? scent + ' · foul yellow steam!'
                : scent
                  ? scent + ' · fragrant steam'
                  : 'Snow melting into steam',
            )
          } else announce('Snowball on stones · heat above 100°C for steam')
        }, 2.25)
      }
      return selected ?? offer('Aim at hot stones · Q to return ' + label, () => {})
    }
    const contents = pot.volume
      ? pot.stage + ' · ' + Math.round(pot.volume) + ' ml' +
        (pot.snow ? '' : ' · ' + Math.round(pot.temp) + '°C') +
        (describe(pot.mix) ? ' · ' + describe(pot.mix) : '')
      : 'Empty'
    if (holding === 'pot') {
      if (!s.outdoors) {
        add(sx, 1.14, sz, 0.54, 'Set bucket on stove · ' + contents, () => {
          holding = ''
          pot.location = 'stove'
          sound.burst(580, 0.18, 0.22)
          announce(pot.volume ? 'Simmer · add oil or beer to the pot' : 'Empty bucket on stove')
        }, 2.25)
        if (pot.water >= 1) {
          const roomMl = Math.max(0, 2000 - s.water)
          const pourMl = Math.round(Math.min(pot.water, roomMl))
          const scent = describe(pot.mix)
          add(
            bx,
            0.716,
            bz,
            0.36,
            roomMl >= 1
              ? 'Pour melted water into bucket · ' + pourMl + ' ml' + (scent ? ' · ' + scent : '')
              : 'Water bucket full',
            () => {
              const n = s.pourPotToBucket()
              if (!n) return announce('Water bucket full · pour on stones first')
              sound.cue('refill', s)
              const blend = describe(s.bucketMix)
              announce(
                'Poured ' + Math.round(n) + ' ml into water bucket' + (blend ? ' · ' + blend : ''),
              )
            },
            2.15,
          )
        } else if (pot.snow > 0) {
          add(
            bx,
            0.716,
            bz,
            0.36,
            'Melt snow on stove first',
            () => announce('Set bucket on stove to melt snow into water'),
            2.15,
          )
        }
      } else {
        const p = cover >= 0.15 && carrier.snowTarget()
        if (p) {
          const yellow = peekSnowPee(p.x, p.z) > 0.08
          return offer(
            (yellow ? 'Scoop yellow snow' : 'Scoop') +
              ' · hold LMB and sweep or tap E · ' +
              pct(pot.volume / pot.capacity),
            () => carrier.scoop(p, 150),
          )
        }
      }
      if (!s.outdoors)
        return selected ?? offer(
          contents +
            (pot.water >= 1
              ? ' · E at bucket to pour · E at stove to simmer · Q for floor'
              : ' · Q for floor · E at stove to simmer'),
          () => {},
        )
      return selected ?? offer(pot.water || pot.full ? contents + ' · take inside'
        : cover < 0.15 ? 'No snow cover · Q to return' : 'Look down at snow beyond the porch', () => {})
    }
    if (pot.location !== 'held' && (pot.location === 'porch') === s.outdoors) {
      const p = potSpot(dimensions(c), pot.location)
      const lift = () => { pot.location = 'held'; pickup('pot') }
      if (!holding) {
        const pack = () => {
          if (!pot.pack()) return
          pickup('snowball')
          sound.burst(620, 0.21, 0.14)
          sound.burst(2100, 0.1, 0.08, 0.09)
        }
        const canPack = pot.location === 'floor' && pot.snow > 0
        add(p.x, p.y, p.z, 0.225, (canPack ? 'Pack snowball · ' : 'Take snow bucket · ') + contents,
          canPack ? pack : lift, 2.15)
        if (selected?.go === pack) {
          selected.alt = 'Take snow bucket'
          selected.other = lift
        } else if (selected?.go === lift && !s.outdoors && !pot.snow && pot.water) {
          selected.alt = 'Ladle ' + Math.round(Math.min(c.dose, pot.water)) + ' ml'
          selected.other = () => {
            if (s.scoopPot(c)) { pickup('water'); sound.burst(1120, 0.36, 0.18) }
          }
        }
      } else if (pot.volume && oil()) {
        const oilName = ingredient(oil())?.name
        const existing = describe(pot.mix)
        add(
          p.x,
          p.y,
          p.z,
          0.215,
          existing
            ? 'Blend ' + oilName + ' into ' + pot.stage.toLowerCase() + ' · ' + existing
            : 'Infuse ' + pot.stage.toLowerCase() + ' · ' + oilName,
          () => startDose(true),
          1.95,
        )
      } else if (pot.volume && holding === 'beer' && rightBeer.opened && rightBeer.level > 0.004) {
        add(p.x, p.y, p.z, 0.215, 'Add a splash of beer to snow bucket', () => {
          const amount = Math.min(0.1, rightBeer.level)
          if (!pot.infuse('beer', amount * 3)) return announce('Blend full')
          rightBeer.level -= amount
          beerSfx('splash')
          announce('Snow bucket · ' + describe(pot.mix))
        }, 1.95)
      }
    }
    const count = s.basket.length + '/' + s.basketSize
    if (s.outdoors && (!holding || holding === 'log')) {
      const bp = basketSpot(c)
      const store = () => {
        if (!s.storeLog()) return announce('Basket full')
        if (!s.carried) holding = ''
        basketSound()
      }
      const lift = () => pickup('basket')
      const action = holding ? store : lift
      const label = !holding ? 'Take wood basket'
        : s.basket.length === s.basketSize ? 'Basket full' : 'Put log in basket'
      add(bp.x, bp.y, bp.z, 0.36, label + ' · ' + count, action, 2.25)
      if (selected?.go === action && s.basket.length && s.carried < 4) {
        selected.alt = 'Take log from basket'
        selected.other = () => {
          if (!s.takeBasketLog()) return
          if (!holding) age = 0
          holding = 'log'
          basketSound()
        }
      }
    }
    if (holding === 'basket') {
      if (!s.outdoors)
        add(w - 0.465, 0.49, rear + 0.556, 0.55, 'Stack basket on rack · ' + count, () => stackWood(true), 2.2)
      return selected ?? offer(count + (s.basket.length ? ' · take to the indoor rack' : ' · Q to set down before loading'), () => {})
    }
    if (!holding || holding === 'axe')
      for (const body of dropped) {
        const r = body.round ?? (holding === 'axe' && !chop.billet && s.outdoors ? body.wood?.half : undefined)
        if (!r || !body.rest) continue
        const p = body.mesh.position
        add(p.x, p.y, p.z, 0.3, r.half ? 'Take half for kindling' : 'Pick up round', () => {
          body.mesh.dispose()
          dropped.splice(dropped.indexOf(body), 1)
          chop.pickRound(r)
        }, 2.2)
      }
    if (!holding || s.carried || canPairWith('meat')) {
      for (const body of dropped) {
        if (
          body.round ||
          body.debris ||
          body.beer ||
          body.cigarette ||
          (body.meal && holding && !canPairWith('meat')) ||
          (!body.meal && holding && !s.carried)
        )
          continue
        const p = body.mesh.position
        if ((p.z < rear || Math.abs(p.x) > w || p.z > 2) !== s.outdoors)
          continue
        add(
          p.x,
          p.y,
          p.z,
          0.32,
          body.meal
            ? 'Pick up ' + body.meal.kind
            : s.carried >= 4
              ? 'Arms full'
              : body.wood?.kindling ? 'Pick up kindling' : 'Pick up split wood',
          () => {
            if (s.carried >= 4) return
            body.mesh.dispose()
            dropped.splice(dropped.indexOf(body), 1)
            if (body.meal) takeFood(body.meal)
            else {
              pickup('log')
              if (body.wood) s.carryGrade(body.wood)
            }
          },
          2.24,
        )
      }
    }
    if (!holding || (isConsumable(holding) && !offhand)) {
      offerPlacedBeers(0.209, 2.27, 0)
      // Endless crate on the outside table, plus the optional indoor shelf bottle.
      if (!holding || canPairWith('beer')) {
        const source = s.outdoors
          ? c.peaceful ? undefined : props?.gear.tableBeer.mesh.position
          : c.saunaBeer
            ? props?.gear.beerIndoor
            : undefined
        if (source)
          add(source.x, source.y, source.z, 0.209, 'Take Beer', () =>
            pickup('beer'),
          2.27)
      }
      for (const item of props?.gear.items ?? []) {
        if (item.key === 'beer') continue
        if (item.key === 'cigarette' && c.peaceful) continue
        const pairable =
          (item.key === 'cigarette' && canPairWith('cigarette')) ||
          (item.key === 'matches' && canPairWith('matches'))
        if (holding && !pairable) continue
        const outside = ['axe', 'cigarette', 'matches'].includes(item.key)
        if (outside !== s.outdoors || item.key === 'towel') continue
        const p = item.home
        const hanging = item.key === 'fan' || item.key === 'whisk'
        const lightDirectly =
          item.key === 'matches' &&
          holding === 'cigarette' &&
          !smoking.lit &&
          !smoking.finished
        add(
          p.x,
          p.y + (hanging ? 0.17 : 0),
          p.z,
          item.key === 'cigarette' || item.key === 'matches'
            ? 0.145
            : hanging
              ? 0.3
              : 0.209,
          lightDirectly
            ? 'Light cigarette (matches)'
            : item.key === 'hat'
              ? s.hat
                ? 'Hang up hat'
                : 'Wear sauna hat'
              : item.key === 'cigarette'
                ? 'Take ' + getCigaretteBrand(c.cigaretteBrand).name
                : 'Take ' + names[item.key],
          () => {
            if (lightDirectly) {
              lightCigarette('matches')
            } else if (item.key === 'hat') {
              s.hat = !s.hat
              sound.burst(824, 0.45, 0.2)
              announce(s.hat ? 'Hat on · slower warming' : 'Hat off')
            } else pickup(item.key)
          },
          2.27,
        )
      }
      // Indoor sauna matchbox on the log-rack shelf
      if (!s.outdoors && props?.gear.matchIndoor && !hasMatches()) {
        const mp = props.gear.matchIndoor
        const lightDirectly =
          holding === 'cigarette' && !smoking.lit && !smoking.finished
        if (!holding || lightDirectly || canPairWith('matches')) {
          add(
            mp.x,
            mp.y,
            mp.z,
            0.145,
            lightDirectly ? 'Light cigarette (matches)' : 'Take Matches',
            () => {
              if (lightDirectly) lightCigarette('matches')
              else pickup('matches')
            },
            2.25,
          )
        }
      }
      // Optional indoor cigarette pack on the log-rack shelf (toggled in Sauna Configurator)
      if (
        !s.outdoors &&
        props?.gear.cigIndoor &&
        (!holding || canPairWith('cigarette'))
      ) {
        const cp = props.gear.cigIndoor
        add(
          cp.x,
          cp.y + 0.015,
          cp.z,
          0.145,
          'Take ' + getCigaretteBrand(c.cigaretteBrand).name,
          () => pickup('cigarette'),
          2.25,
        )
      }
    }
    // Light an unlit cigarette directly off a lit sauna stove or hot tub stove!
    if (holding === 'cigarette' && !smoking.lit && !smoking.finished) {
      if (s.outdoors && (s.tubLit || s.tubHeat > 0.35)) {
        add(
          stove.x,
          0.62,
          stove.z + 0.25,
          0.48,
          'Light cigarette on tub stove',
          () => lightCigarette('tub'),
          2.25,
        )
      }
      if (!s.outdoors && (s.lit || s.stones > 150)) {
        add(
          sx,
          0.56,
          sz - 0.41,
          0.44,
          'Light cigarette on stove',
          () => lightCigarette('stove'),
          2.16,
        )
        add(
          sx,
          1.08,
          sz,
          0.48,
          'Light cigarette on hot stones',
          () => lightCigarette('stove'),
          2.15,
        )
      }
    }
    const tool = gear()
    const fallback =
      consume ??
      (tool && tool.key !== 'axe'
        ? tool.key === 'fan' || tool.key === 'towel'
          ? { ...offer('Wave ' + names[tool.key].toLowerCase() + ' · hold LMB', () => holdAir('wave', true, true)), wave: true }
          : offer(
            tool.key === 'whisk'
              ? 'Whisk'
              : 'Wave ' + names[tool.key].toLowerCase(),
            () => activity(tool.key),
          )
        : undefined)
    if (seat >= 0) {
      if (!s.outdoors) {
        checkSpeaker(2.25)
        if (selected) return selected
      }
      return fallback
    }
    if (s.outdoors) {
      if (c.towels && !holding && eye.z < rear) {
        const { x, y, z } = porchTowels
        add(x, y, z, 0.39, 'Take clean towel', () => pickup('towel'))
      }
      if (rules(c).gatherWater && !holding)
        add(
          -1.16,
          0.33,
          rear - 0.78,
          0.39,
          c.season === 0 || c.weather === 2
            ? 'Scoop snow for the melting pot'
            : 'Gather fresh water',
          () => {
            if (s.collect(c)) {
              sound.burst(1875, 0.47, 0.29)
              announce(
                s.snow
                  ? 'Snow in stove pot · heat to melt'
                  : 'Fresh water ready at tap',
              )
            } else announce('Reserve full · use the tap')
          },
          2.38,
        )
      chop.offers(add)
      if (rules(c).stockedRack && s.carried < 4) {
        const carrySplit = () => {
          const n = s.carryFromPile(c)
          if (!n) return
          if (!holding) {
            age = 0
            holding = 'log'
          }
          sound.burst(540, 0.29, 0.26)
          announce('Carrying ' + s.carried + ' logs · stock the rack')
        }
        if (holding === 'log') {
          add(
            stack.x,
            0.62,
            stack.z + 0.36,
            0.75,
            'Carry split logs from woodpile',
            carrySplit,
            2.05,
          )
        } else if (!holding && selected?.text.startsWith('Take a round')) {
          selected.alt = 'Carry 4 split logs'
          selected.other = carrySplit
        }
      }
      if (!holding || s.carried || hasMatches()) {
        const needsMatch = c.requireMatches && !hasMatches()
        add(
          stove.x,
          0.51,
          stove.z + 0.33,
          0.52,
          !s.tubOpen
            ? 'Open tub stove'
            : s.carried
              ? 'Load tub stove'
              : s.tubFuel && !s.tubLit
                ? needsMatch
                  ? 'Need matches · Grab from table or rack'
                  : 'Strike match · tub'
                : 'Close tub stove',
          () => {
            if (!s.tubOpen) return hinge('tubOpen')
            if (s.carried) return load('tub')
            if (s.tubFuel && !s.tubLit) {
              if (needsMatch) {
                announce('Pick up matches from the table or log rack first')
                return
              }
              if (s.lightTub()) {
                match = true
                age = 0
                effects.emitSparks(
                  new V(stove.x, 0.52, stove.z + 0.33),
                  11,
                  1.25,
                  0.1,
                  1.3,
                )
                sound.cue('light', s)
              }
              return
            }
            hinge('tubOpen')
          },
          2.37,
        )
      }
      if (!s.carried)
        add(
          tub.x,
          0.91,
          tub.z,
          1.01,
          'Bathe in hot tub',
          () => {
            tubExit.copyFrom(cam.position)
            cam.position.set(tub.x, 1.27, tub.z - 0.51)
            cam.rotation.set(0.23, 0, 0)
            s.bathing = true
            sound.burst(736, 0.97, 0.45)
          },
          2.67,
        )
      return fallback && (!selected || selected.score > 0.68)
        ? fallback
        : selected
    }
    const vent = ventSpot(c)
    const setVent = (v: number) => {
      c.vent = clamp(v)
      sound.burst(780, 0.2, 0.13)
      sound.tone(210, 0.12, 0.04, 0, false, 0.01, 160)
      announce('Ventilation · ' + pct(c.vent))
    }
    const setDraft = (v: number) => {
      c.draft = clamp(v, 0.05, 1)
      sound.burst(1250, 0.19, 0.16)
      sound.tone(320, 0.09, 0.05, 0, false, 0.005, 190)
      announce('Air intake · ' + pct(c.draft))
    }
    const controls = () => {
      add(
        vent.x,
        vent.y,
        vent.z,
        0.3,
        'Ventilation · ' +
          pct(c.vent) +
          (c.vent > 0.99 ? ' · close' : ' · open more'),
        () => setVent(nextStep(c.vent)),
        2.35,
        (sign) => setVent(Math.round((c.vent + sign * 0.05) * 20) / 20),
      )
      add(
        sx,
        0.262,
        sz - 0.49,
        0.2,
        'Air intake · ' + pct(c.draft),
        () => setDraft(c.draft >= 0.99 ? 0.25 : nextStep(c.draft)),
        2.1,
        (sign) => setDraft(Math.round((c.draft + sign * 0.05) * 20) / 20),
      )
    }
    const shelf = shelfSpot(c)
    // Resolve the actual board under the reticle, including the space
    // between adjacent seat centres. Upper boards occlude the lower tier.
    if ((!holding || portable || holding === 'towel') && dir.y < -0.01) {
      for (const height of [0.79, 0.397]) {
        const distance = (height - eye.y) / dir.y
        if (distance > 2.17) continue
        const hit = eye.add(dir.scale(distance))
        const i = seats.findIndex((q) => {
          if (q.height !== height) return false
          const x = hit.x - q.x,
            z = hit.z - q.z
          const west = q.id.endsWith('west') || q.id.includes('west-')
          return (
            Math.abs(west ? x : z) < (height > 0.5 ? 0.34 : 0.22) &&
            Math.abs(west ? z : x) < 0.415
          )
        })
        if (i < 0) continue
        const q = seats[i],
          tier = height > 0.5 ? 'upper' : 'lower'
        if (holding === 'towel')
          return offer(
            s.hasTowel(i)
              ? 'Smooth towel on ' + tier + ' seat'
              : 'Lay towel on ' + tier + ' seat',
            () => {
              const res = s.placeTowel(i)
              release()
              sound.burst(873, 0.385, 0.24)
              if (res === 'moved')
                announce(
                  'Moved oldest towel · ' +
                    s.towelSeats.length +
                    '/' +
                    MAX_BENCH_TOWELS,
                )
            },
          )
        if (!selected || selected.score > 0.66)
          selected = {
            ...offer(
              'Sit · ' + tier + (s.hasTowel(i) ? ' · on towel' : ''),
              () => sit(i),
            ),
            score: 0.45,
          }
        break
      }
    }
    if (!holding || s.carried || hasMatches()) {
      const needsMatch = c.requireMatches && !hasMatches()
      if (!holding || s.carried)
        add(
          w - 0.465,
          0.49,
          rear + 0.556,
          0.535,
          rules(c).finiteWood && !s.rack
            ? rules(c).stockedRack
              ? 'Empty rack · fetch logs from the woodpile'
              : 'Empty rack · split wood outside'
            : s.carried >= 4
              ? 'Arms full · aim at stove'
              : 'Take split wood',
          () => {
            if (!s.takeWood(c))
              return announce(
                s.carried === 4
                  ? 'Arms full'
                  : rules(c).stockedRack
                    ? 'Fetch logs from the woodpile'
                    : 'Split wood outside',
              )
            if (!holding) {
              age = 0
              holding = 'log'
            }
            sound.burst(540, 0.29, 0.26)
          },
        )
      const canQuickAdd = !s.hatchOpen && s.lit && s.carried > 0 && s.fuel <= 4.01
      const fireboxText = !s.hatchOpen
        ? canQuickAdd
          ? 'Quick-add log'
          : 'Open firebox door'
        : s.carried && s.fuel <= 4.01
          ? 'Load the firebox'
          : !s.lit && s.fuel
            ? needsMatch
              ? 'Need matches · Grab from rack or table'
              : 'Strike a match'
            : 'Close firebox door'
      add(
        sx,
        0.54,
        sz - 0.41,
        0.46,
        fireboxText,
        () => {
          if (!s.hatchOpen) {
            if (canQuickAdd) return quickStoke()
            return hinge('hatchOpen')
          }
          if (s.carried && s.fuel <= 4.01) return load('sauna')
          if (!s.lit && s.fuel) {
            if (needsMatch) {
              announce('Pick up matches from the log rack or table first')
              return
            }
            effects.emitSparks(new V(sx, 0.54, sz - 0.41), 11, 1.25, 0.1, 1.3)
            return command('light')
          }
          hinge('hatchOpen')
        },
        2.16,
      )
      if (canQuickAdd && selected && selected.text === fireboxText) {
        selected.alt = 'Open firebox door'
        selected.other = () => hinge('hatchOpen')
      }
      if (s.hatchOpen)
        add(
          sx - 0.29,
          0.54,
          sz - 0.99,
          0.195,
          'Close firebox door',
          () => hinge('hatchOpen'),
          2.2,
        )
    }
    if (holding === 'extinguisher') {
      const extItem = props?.gear.items.find((i) => i.key === 'extinguisher')
      if (extItem && !s.outdoors) {
        const ep = extItem.home
        const needsRefill = s.extinguisherCharge < 0.99
        add(
          ep.x,
          ep.y,
          ep.z,
          0.34,
          needsRefill ? 'Hang up & refill extinguisher' : 'Hang up extinguisher',
          () => {
            if (needsRefill) s.refillExtinguisher()
            release()
            sound.burst(920, 0.16, 0.18)
            announce(needsRefill ? 'Extinguisher refilled & mounted' : 'Extinguisher mounted')
          },
          2.2,
        )
      }
      if (selected) return selected
      return offer(
        s.extinguisherCharge > 0.01
          ? `Fire extinguisher (${Math.round(s.extinguisherCharge * 100)}%) · Hold LMB to spray · Q put back`
          : 'Extinguisher empty · Mount on wall bracket to refill',
        () => announce(s.extinguisherCharge > 0.01 ? 'Hold LMB to spray foam' : 'Return to wall bracket by door to refill'),
      )
    }
    if (c.towels && !holding) {
      add(
        -w + 0.4,
        0.96,
        0.14,
        0.302,
        'Take towel',
        () => pickup('towel'),
        2.13,
      )
    }
    if (!match && (!holding || portable)) checkSpeaker(2.45)
    const bottle = oil()
    if (holding === 'towel' && towelSoil > 0) {
      add(bx + .186, 1.23, bz + .051, .32, 'Rinse towel under tap', () => {
        towelSoil = 0
        sound.tapSplash(0.7, 0.65)
        announce('Towel rinsed')
      })
    } else if (bottle) {
      const name = ingredient(bottle)?.name ?? bottle
      add(
        bx,
        0.716,
        bz,
        0.33,
        s.water
          ? 'Add ' + DROPS + ' drops of ' + name
          : 'Fill the bucket before adding oil',
        () => (s.water ? startDose() : announce('The bucket is empty')),
        1.9,
      )
      add(shelf.x, shelf.y + 0.06, shelf.z, 0.42, 'Put back ' + name, putBack)
      add(sx, 1.09, sz, 0.5, 'Oils go in the bucket, not on the stones', () =>
        announce('Mix oils into the bucket water first'),
      )
      controls()
    } else if (holding === 'water') {
      if (!s.loaded) return offer('Ladle empty', () => {})
      add(
        sx,
        1.09,
        sz,
        0.59,
        'Pour ' + Math.round(s.loaded) + ' ml' +
          (c.hints && pourMode.canSteer() ? ' · Click to pour all · Hold LMB to steer' : ''),
        () => command('pour'),
        2.1,
      )
      add(bx, 0.71, bz, 0.33, 'Return water', release)
    } else if (!match && !holding) {
      controls()
      for (const item of props?.bottles ?? []) {
        const p = item.home
        add(
          p.x,
          p.y,
          p.z,
          0.072,
          'Take ' + ingredient(item.id)?.name + ' oil',
          () => pickup('oil:' + item.id),
        )
      }
      add(
        bx,
        0.716,
        bz,
        0.354,
        s.water
          ? 'Scoop ' +
              Math.round(Math.min(c.dose, s.water)) +
              ' ml' +
              (s.water < c.dose ? ' (' + c.dose + ' ml selected)' : '') +
              (c.hints ? ' · Scroll for size' : '') +
              (describe(s.bucketMix) ? ' · ' + describe(s.bucketMix) : '')
          : 'Fill bucket',
        () => {
          if (!s.water) return command('refill')
          s.scoop(c)
          pickup('water')
          sound.burst(1170, 0.52, 0.24)
          for (let i = 0; i < 7; i++)
            sound.tone(
              470 + i * 63,
              0.11,
              0.027,
              i * 0.046,
              false,
              0.01,
              760 + i * 86,
            )
        },
        1.95,
        s.water > 0 ? adjustScoop : undefined,
      )
      add(bx + 0.186, 1.23, bz + 0.051, 0.246, 'Refill bucket', () =>
        command('refill'),
      )
      if (rules(c).gatherWater) {
        const meltMl = Math.floor(s.melted)
        const snowMl = Math.ceil(s.snow)
        const roomMl = Math.max(0, 2000 - s.water)
        const canPour = meltMl >= 1 && roomMl >= 1
        const stovePotLabel =
          canPour
            ? 'Pour melted water into bucket · ' + Math.floor(Math.min(s.melted, roomMl)) + ' ml'
            : meltMl >= 1
              ? 'Snow melting pot · ' + meltMl + ' ml melted (bucket full)'
              : snowMl > 0
                ? 'Snow melting pot · ' + snowMl + ' ml snow' + (s.stones > 46 ? ' · melting…' : ' · heat stove to melt')
                : 'Snow melting pot · empty · gather snow on porch'
        const stovePotAction = () => {
          if (canPour) return command('refill')
          if (meltMl >= 1) return announce('Water bucket full · press R to ladle directly or pour on stones')
          if (snowMl > 0)
            return announce(s.stones > 46 ? 'Snow melting into water · wait a moment' : 'Heat the stove above 46°C to melt the snow')
          announce('Gather snow or fresh water on the porch')
        }
        add(sx + 0.27, 1.184, sz + 0.14, 0.24, stovePotLabel, stovePotAction, 2.25)
        if (selected?.go === stovePotAction && meltMl >= 1) {
          selected.alt = 'Ladle ' + Math.round(Math.min(c.dose, s.melted)) + ' ml'
          selected.other = () => {
            if (s.scoopMelted(c)) {
              pickup('water')
              sound.burst(1120, 0.36, 0.18)
            }
          }
        }
      }
      for (const sign of [-1, 1])
        for (const z of [1.46, rear + 0.5])
          add(sign * (w - 0.2), 1.75, z, 0.38, 'Toggle lighting', () => {
            c.lamps = c.lamps > 0.1 ? 0.05 : 0.94
            sound.burst(2600, 0.09, 0.19)
          })
      seats.forEach((q, i) =>
        add(
          q.x,
          q.height,
          q.z,
          0.305,
          'Sit · ' +
            (q.height < 0.6 ? 'lower' : 'upper') +
            (s.hasTowel(i) ? ' · on towel' : ''),
          () => sit(i),
        ),
      )
    }
    if (selected && !selected.text.startsWith('Move closer · ')) {
      if (consume || !fallback || selected.score <= 0.85) return selected
    }
    return fallback ?? selected
  }
  function aimedTowelSeat() {
    if (!s.towelSeats.length) return -1
    const seats = dimensions(c).seats
    const dir = cam.getDirection(V.Forward())
    let bestSeat = -1,
      bestDist = 0.39
    for (const seatIdx of s.towelSeats) {
      const q = seats[seatIdx]
      if (!q) continue
      const d = new V(q.x, q.height, q.z).subtract(cam.position)
      if (d.length() >= 2.25 || V.Dot(dir, d) <= 0) continue
      const perp = V.Cross(dir, d).length()
      if (perp < bestDist) {
        bestDist = perp
        bestSeat = seatIdx
      }
    }
    return bestSeat
  }
  function altLabel() {
    if (s.swimming || s.transfer || s.paused || s.incapacitated) return ''
    // Rings and spills work anywhere — standing, seated on a bench or soaking in the tub.
    if (holding === 'cigarette')
      return smoking.lung >= 0.12 ? 'Smoke ring' : 'Blow smoke ring'
    if (canSpill()) return 'Spill beer'
    if (s.bathing) return holding ? 'Step out of tub' : ''
    if (getSeat() >= 0 && (meal || holding === 'beer')) return 'Stand up'
    if (!holding || holding === 'log') {
      const option = target()?.alt
      if (option) return option
    }
    if (!holding && aimedTowelSeat() >= 0) return 'Lift towel'
    if (s.carried && !s.outdoors) {
      const { w, rear } = dimensions(c)
      const d = new V(w - 0.465, 0.49, rear + 0.556).subtract(cam.position)
      const dir = cam.getDirection(V.Forward())
      if (
        d.length() < 2.1 &&
        V.Dot(dir, d) > 0 &&
        V.Cross(dir, d).length() < 0.64
      )
        return 'Return wood to rack'
    }
    if (holding === 'towel') return 'Spin towel'
    if (holding === 'fan') return 'Spin fan'
    if (s.bathing || getSeat() >= 0) return ''
    if (s.outdoors && s.tubOpen) {
      const o = yard(c.level).stove
      if (Math.hypot(cam.position.x - o.x, cam.position.z - o.z) < 2.5)
        return 'Close tub stove'
    }
    const { sx, sz } = dimensions(c)
    if (
      !s.outdoors &&
      s.hatchOpen &&
      Math.hypot(cam.position.x - sx, cam.position.z - sz) < 2.65
    )
      return 'Close firebox'
    return ''
  }
  function basketSound() {
    sound.burst(320 + s.basket.length * 22, 0.14, 0.18)
    sound.burst(190, 0.09, 0.09, 0.046)
    announce('Wood basket · ' + s.basket.length + '/' + s.basketSize)
  }
  function stackWood(basket: boolean) {
    if (carrier.pending) return
    const pieces = basket ? carrier.sticks.slice(0, s.basket.length) : bundle.slice(0, s.carried)
    const count = s.returnWood(basket)
    if (!count) return announce(pieces.length ? 'Rack full' : 'Basket empty')
    carrier.stack(pieces, count)
    if (!basket && !s.carried) holding = ''
    announce('Stacked ' + count + (basket && s.basket.length ? ' · ' + s.basket.length + ' left' : ' on rack'))
  }
  function alternate() {
    if (!active || s.paused || s.incapacitated || recent() || match) return
    const action = altLabel()
    if (!action) return
    if (action === 'Step out of tub') return leaveTub()
    if (action === 'Stand up') return sit(-1)
    if (action === 'Blow smoke ring' || action === 'Smoke ring') {
      smokeRing()
      return
    }
    if (action === 'Spill beer') {
      // A tap pours a short splash; holding R (beerSpill) keeps pouring.
      beerSpilling = true
      beerSpillTap = Math.max(beerSpillTap, 0.45)
      return
    }
    const hit = target()
    if (hit?.alt === action && hit.other) return hit.other()
    if (action.startsWith('Take ')) return hit?.other?.()
    if (action === 'Lift towel') {
      const seatIdx = aimedTowelSeat()
      if (seatIdx >= 0) {
        s.removeTowel(seatIdx)
        pickup('towel')
      }
      return
    }
    if (action === 'Return wood to rack') {
      stackWood(false)
    } else if (holding === 'towel' || holding === 'fan') holdAir('spin', true, true)
    else hinge(s.outdoors ? 'tubOpen' : 'hatchOpen')
  }
  function use(key?: string) {
    if (
      !active ||
      s.paused ||
      s.incapacitated ||
      (recent() && !s.transfer) ||
      match
    )
      return
    const hit = target()
    if (hit && key && chop.keyDown(key, hit.go)) return
    if (hit) hit.go()
    else
      announce(
        holding === 'log'
          ? 'Aim at the stove door'
          : holding === 'water'
            ? 'Aim at the hot stones'
            : oil()
              ? 'Aim at the bucket'
              : 'Look at the stove, vent, oils, bucket or bench',
      )
  }
  let lastScoopTick = -Infinity
  function adjustScoop(sign: number) {
    // Ignore closely spaced trackpad inertia. A wheel notch changes one size.
    const now = performance.now()
    if (now - lastScoopTick < 75) return
    const i = clamp(scoopSizes.indexOf(c.dose) + sign, 0, scoopSizes.length - 1)
    if (c.dose === scoopSizes[i]) return
    c.dose = scoopSizes[i]
    lastScoopTick = now
    sound.tone(550 + 165 * i, 0.065, 0.032, 0, false, 0.003, 440 + 115 * i)
  }
  function adjust(sign: number) {
    if (!active || s.paused || s.incapacitated || !sign) return false
    if (pourMode.adjust(sign, holding === 'water')) return true
    const hit = target()
    if (!hit?.adjust) return false
    hit.adjust(sign)
    return true
  }
  function putBack() {
    const name = ingredient(oil())?.name
    release()
    sound.burst(2300, 0.06, 0.12)
    sound.tone(1900, 0.08, 0.03, 0.02, false, 0.003, 1700)
    announce(name + ' back on the shelf')
  }
  function startDose(pot = false) {
    dosePot = pot
    dosing = 0
    released = 0
    sound.tone(2600, 0.05, 0.02, 0, false, 0.002, 2200)
  }
  function drip(dt: number) {
    if (!drops.length) return
    const room = dimensions(c), { bx, bz } = room,
      level = waterLevel()
    for (const d of drops.slice()) {
      d.vel.y -= 9.81 * dt
      d.pos.addInPlace(d.vel.scale(dt))
      if (d.id === 'beer') {
        if (beerDropLands(d) || d.pos.y < -2) drops.splice(drops.indexOf(d), 1)
        continue
      }
      const spot = potSpot(room, s.pot.location)
      if (s.pot.location !== 'held' && d.pos.y <= spot.y + 0.1 && d.pos.y > spot.y - 0.13 &&
          Math.hypot(d.pos.x - spot.x, d.pos.z - spot.z) < 0.155) {
        if (s.pot.infuse(d.id, 1)) sound.burst(1600, 0.065, 0.07)
        drops.splice(drops.indexOf(d), 1)
        continue
      }
      const r = Math.hypot(d.pos.x - bx, d.pos.z - bz)
      if (d.pos.y <= level && r < 0.19 && s.water > 0) {
        drops.splice(drops.indexOf(d), 1)
        s.dose(d.id)
        const hz = 1250 + Math.random() * 500
        sound.tone(hz, 0.11, 0.05, 0, false, 0.002, hz * 0.55)
        sound.burst(3400, 0.05, 0.03)
      } else if (r < 0.235 && r > 0.18 && d.pos.y < 0.77 && d.pos.y > 0.7) {
        // Hit the rim: bounce outwards and lose the drop.
        d.vel.set((d.pos.x - bx) * 4, 0.4, (d.pos.z - bz) * 4)
        d.pos.y = 0.77
      } else if (d.pos.y < 0.03) {
        drops.splice(drops.indexOf(d), 1)
        sound.tone(900, 0.04, 0.012, 0, false, 0.002, 600)
      }
    }
  }
  function getCigaretteTipWorld() {
    if (!props) return cam.position.add(cam.getDirection(new V(0.14, -0.1, 0.44)))
    const cig = props.gear.cig
    cam.computeWorldMatrix()
    grip.computeWorldMatrix(true)
    cig.mesh.computeWorldMatrix(true)
    return V.TransformCoordinates(cig.tipLocal(), cig.mesh.getWorldMatrix())
  }
  function leftActivity(kind: string) {
    if (leftGestureAge < 1.12) return
    leftGesture = kind
    leftGestureAge = 0
    if (kind === 'uncap') {
      sound.tone(760, 0.146, 0.12, 0.34, false, 0.003, 1390)
      sound.burst(3400, 0.68, 0.24, 0.35)
    } else if (kind === 'bite') {
      sound.burst(meal?.state === 'Burnt' ? 2750 : 1450, 0.21, 0.28, 0.46)
      for (let j = 0; j < 3; j++)
        sound.tone(147, 0.093, 0.048, 0.52 + j * 0.154, false, 0.008, 63)
    } else if (kind === 'beer') {
      sound.burst(1200, 0.35, 0.2, 0.26)
      for (let i = 0; i < 3; i++)
        sound.tone(261, 0.16, 0.063, 0.49 + i * 0.13, false, 0.02, 118)
    }
  }
  function offhandLabel() {
    if (!offhand || s.paused || s.incapacitated) return ''
    if (offhand === 'matches') {
      return holding === 'cigarette' && !smoking.lit && !smoking.finished
        ? 'Light cigarette'
        : 'Strike match'
    }
    if (offhand === 'beer') {
      return !leftBeer.opened
        ? 'Pop bottle cap'
        : leftBeer.level > 0.004
          ? 'Drink beer · ' + pct(leftBeer.level)
          : 'Put empty down'
    }
    if (meal && offhand === meal.kind) {
      return 'Bite · ' + meal.doneness + ' ' + meal.kind + ' · ' + meal.bites
    }
    return ''
  }
  function beerHandOf(side?: 'right' | 'left'): 'right' | 'left' | '' {
    if (side === 'right') return holding === 'beer' ? 'right' : ''
    if (side === 'left') return offhand === 'beer' ? 'left' : ''
    return holding === 'beer' ? 'right' : offhand === 'beer' ? 'left' : ''
  }
  function beerDrink(down: boolean, side?: 'right' | 'left') {
    const hand = beerHandOf(side)
    if (!down) {
      if (beerDrinkHeld && (!side || beerDrinkSide === side)) {
        beerDrinkHeld = false
        const level = beerDrinkSide ? beerOf(beerDrinkSide).level : 0
        if (beerPullAmount > 0.16 && level > 0.005) {
          sound.burst(720, 0.24, 0.085)
          if (beerPullAmount > 0.32 && s.alcohol > 0.24) {
            sound.tone(118, 0.22, 0.042, 0.14, false, 0.04, 82)
          }
        }
        beerPullAmount = 0
      }
      return
    }
    if (!active || s.paused || s.incapacitated || !hand) return
    if (!beerOf(hand).opened) {
      if (hand === 'right') activity('uncap')
      else leftActivity('uncap')
      return
    }
    if (beerOf(hand).level <= 0.004) {
      announce('Empty · G set down · Q throw')
      return
    }
    beerSpilling = false
    beerDrinkHeld = true
    beerDrinkSide = hand
    beerPullAmount = 0
    beerGlugAcc = 0.24
  }
  function beerQuickDrink(side?: 'right' | 'left') {
    const hand = beerHandOf(side)
    if (!active || s.paused || s.incapacitated || !hand) return
    if (!beerOf(hand).opened) {
      if (hand === 'right') activity('uncap')
      else leftActivity('uncap')
      return
    }
    if (beerOf(hand).level <= 0.004) {
      if (hand === 'left') putBeerDown('left')
      else announce('Empty · G set down · Q throw')
      return
    }
    beerSpilling = false
    beerDrinkSide = hand
    beerQuickSip = Math.max(beerQuickSip, 0.42)
    beerGlugAcc = Math.max(beerGlugAcc, 0.26)
  }
  function useOffhand() {
    if (!active || s.paused || s.incapacitated || !offhand) return
    if (offhand === 'matches') {
      if (holding === 'cigarette' && !smoking.lit && !smoking.finished) {
        lightCigarette('matches')
      } else {
        strikeMatchVisual()
      }
      return
    }
    if (offhand === 'beer') {
      if (!leftBeer.opened) leftActivity('uncap')
      else if (leftBeer.level > 0.004) beerQuickDrink('left')
      else putBeerDown('left')
    } else if (meal && offhand === meal.kind) {
      leftActivity('bite')
    }
  }
  /** Right-hand bottle is open and still has beer to pour out. */
  function canSpill() {
    return (
      holding === 'beer' &&
      rightBeer.opened &&
      rightBeer.level > 0.004 &&
      !s.swimming &&
      !s.paused &&
      !s.incapacitated
    )
  }
  /** Hold R: tip the right-hand bottle forward and pour beer out (onto stones, snow, bucket…). */
  function beerSpill(down: boolean) {
    if (!down) {
      beerSpillHeld = false
      return
    }
    if (!active || !canSpill()) return
    beerDrinkHeld = false
    beerQuickSip = 0
    beerSpillHeld = true
    beerSpilling = true
    beerSpillTap = Math.max(beerSpillTap, 0.3)
  }
  /** Throttled one-line toast for spill impacts (drops arrive ~20 per second). */
  let lastSpillMsg = ''
  function spillNote(msg: string) {
    // Repeat the same line rarely; a new surface (e.g. stones after boards) takes over quickly.
    const wait = msg === lastSpillMsg ? 2.6 : 0.9
    if (s.time - lastSpillNote < wait) return
    lastSpillNote = s.time
    lastSpillMsg = msg
    announce(msg)
  }
  let beerSfxAt = -10
  function beerSfx(kind: 'sizzle' | 'splash' | 'patter') {
    if (s.time - beerSfxAt < (kind === 'sizzle' ? 0.3 : 0.12)) return
    beerSfxAt = s.time
    if (kind === 'sizzle') sound.cigSizzle()
    else if (kind === 'splash') {
      const hz = 1100 + Math.random() * 500
      sound.tone(hz, 0.09, 0.04, 0, false, 0.002, hz * 0.55)
      sound.burst(3000, 0.05, 0.04)
    } else sound.burst(2300 + Math.random() * 900, 0.04, 0.035)
  }
  /** Resolve one beer drop against the world; returns true when it landed (and is consumed). */
  function beerDropLands(d: Drop) {
    const p = d.pos
    if (d.vel.y > 0) return false
    const { sx, sz, bx, bz } = dimensions(c)
    const land = yard(c.level)
    const surf = surfaceAt(p.x, p.z)
    if (!surf.outside) {
      const r = Math.hypot(p.x - bx, p.z - bz)
      if (r < 0.2 && p.y <= waterLevel() + 0.01 && p.y > 0.3) {
        s.spillBeerInBucket(0.03)
        beerSfx('splash')
        spillNote('Beer in the bucket · malty löyly water')
        return true
      }
      if (Math.abs(p.x - sx) < 0.5 && Math.abs(p.z - sz) < 0.46 && p.y <= 1.12) {
        const hot = s.spillBeerOnStones(0.032, c)
        if (hot > 0.04) {
          effects.emitSmokePuff(
            p.clone(),
            new V((Math.random() - 0.5) * 0.2, 0.55 + hot * 0.4, (Math.random() - 0.5) * 0.2),
            0.026,
            0.2,
            1.5,
            0.36,
            0.3,
          )
          beerSfx('sizzle')
          spillNote('Tsssh! · Beer löyly · Steamed beer')
        } else {
          beerSfx('patter')
          spillNote('Beer on cold stones')
        }
        return true
      }
      if (p.y > surf.y) return false
      s.spillBeerIndoors(0.028, c)
      beerSfx('patter')
      spillNote('Beer soaks the boards · malty aroma')
      return true
    }
    const { stove } = land
    if (
      Math.abs(p.x - stove.x) < 0.317 &&
      Math.abs(p.z - stove.z) < 0.318 &&
      p.y <= 0.946
    ) {
      const hot = s.tubLit || s.tubHeat > 0.3
      beerSfx(hot ? 'sizzle' : 'patter')
      if (hot)
        effects.emitSmokePuff(p.clone(), new V(0, 0.5, 0), 0.022, 0.16, 1.2, 0.3, 0.3)
      return true
    }
    if (p.y > surf.y) return false
    if (surf.kind === 'tub' || surf.kind === 'lake') beerSfx('splash')
    else {
      beerSfx('patter')
      if (surf.kind === 'ground' && paintSnow) {
        paintSnow(p.x, p.z, 1.35, 0.135)
        if (c.season === 0 || c.weather === 2)
          spillNote('Golden beer stain in the snow')
      }
    }
    return true
  }
  type SurfaceKind =
    | 'table'
    | 'rim'
    | 'stump'
    | 'tub'
    | 'porch'
    | 'ground'
    | 'lake'
    | 'bench'
    | 'step'
    | 'shelf'
    | 'floor'
  /** Top of whatever horizontal surface lies under (x, z): tables, rims, benches, snow. */
  function surfaceAt(
    x: number,
    z: number,
  ): { y: number; outside: boolean; kind: SurfaceKind } {
    const { w, rear, southLength } = dimensions(c)
    const land = yard(c.level)
    const { table, tub, stump } = land
    const outside = z < rear || z > 2 || Math.abs(x) > w
    const porch = z < rear && z >= rear - 1.98 && Math.abs(x) < w + 0.21
    if (outside) {
      if (Math.abs(x - table.x) <= 0.74 && Math.abs(z - table.z) <= 0.31)
        return { y: 0.8735, outside: true, kind: 'table' }
      const distTub = Math.hypot(x - tub.x, z - tub.z)
      if (distTub >= 0.88 && distTub <= 1.12)
        return { y: 1.02, outside: true, kind: 'rim' }
      if (distTub < 0.88) return { y: 0.85, outside: true, kind: 'tub' }
      if (!chop.billet && Math.hypot(x - stump.x, z - stump.z) < 0.25)
        return { y: 0.57, outside: true, kind: 'stump' }
      if (porch) return { y: 0, outside: true, kind: 'porch' }
      const h = ground(land, x, z)
      return h > waterline
        ? { y: h, outside: true, kind: 'ground' }
        : { y: waterline + 0.02, outside: true, kind: 'lake' }
    }
    // Front ledge of the indoor log rack, where the matches (and optional beer) live.
    if (Math.abs(x - (w - 0.29)) <= 0.3 && Math.abs(z - (rear + 0.556)) <= 0.408)
      return { y: 0.872, outside: false, kind: 'shelf' }
    // Indoor sauna benches & floor
    if (
      x < -w + 0.76 ||
      (c.layout > 0 && x < w - 1.7 && z > 1.24) ||
      (c.layout > 1 &&
        x > -w + 0.73 &&
        x < -w + 0.73 + southLength &&
        z < rear + 0.76)
    )
      return { y: 0.79, outside: false, kind: 'bench' }
    if (x < -w + 1.14 || (c.layout > 0 && x < w - 1.7 && z > 0.81))
      return { y: 0.397, outside: false, kind: 'step' }
    return { y: 0, outside: false, kind: 'floor' }
  }
  type Spot = { x: number; y: number; z: number; yaw: number; outdoors: boolean }
  function spotAt(x: number, z: number): Spot {
    const surf = surfaceAt(x, z)
    return { x, y: surf.y + 0.095, z, yaw: cam.rotation.y, outdoors: surf.outside }
  }
  function clearSpot(p: Spot) {
    const { w, rear, sx, sz, bx, bz } = dimensions(c)
    const surf = surfaceAt(p.x, p.z)
    if (p.outdoors !== s.outdoors || surf.kind === 'lake' || surf.kind === 'tub') return false
    if (!p.outdoors && (Math.abs(p.x) > w - 0.07 || p.z < rear + 0.07 || p.z > 1.93 ||
        (Math.abs(p.x - sx) < .57 && Math.abs(p.z - sz) < .56) ||
        Math.hypot(p.x - bx, p.z - bz) < .29)) return false
    if (p.outdoors) {
      const { table, stove, stack, stump } = yard(c.level)
      if (
        (Math.abs(p.x - stove.x) < 0.44 && Math.abs(p.z - stove.z) < 0.46) || // hot tub stove
        (Math.abs(p.x - stack.x) < 1.15 && Math.abs(p.z - stack.z) < 0.52) || // outdoor woodpile
        (chop.billet && Math.hypot(p.x - stump.x, p.z - stump.z) < 0.3) // occupied chopping stump
      )
        return false
      if (surf.kind === 'table') {
        const dx = p.x - table.x,
          dz = p.z - table.z
        if (
          (Math.abs(dx + 0.59) < 0.175 && Math.abs(dz - 0.18) < 0.13) || // first-aid kit
          (Math.abs(dx - 0.025) < 0.415 && Math.abs(dz - 0.17) < 0.185) || // cutting board
          Math.hypot(dx - 0.59, dz + 0.11) < 0.16 || // lantern
          Math.hypot(dx + 0.36, dz + 0.07) < 0.08 // table beer bottle
        )
          return false
      }
    }
    return !s.placedBeers.some(b => Math.abs(b.y - p.y) < .3 && Math.hypot(b.x - p.x, b.z - p.z) < .09)
  }
  /** Safe short-press spot: tub rim when soaking, bench beside you when seated, or safely at your feet. */
  function safeFootSpot(hand: 'left' | 'right'): Spot | undefined {
    const { seats } = dimensions(c)
    const { tub } = yard(c.level)
    const eye = cam.position
    const dir = cam.getDirection(V.Forward())
    const flat = new V(dir.x, 0, dir.z)
    if (flat.length() < 0.01) flat.set(0, 0, 1)
    else flat.normalize()
    const right = new V(flat.z, 0, -flat.x)
    const side = hand === 'left' ? -1 : 1
    if (s.bathing) {
      const a0 = Math.atan2(flat.z, flat.x)
      for (const da of [0, 0.24, -0.24, 0.48, -0.48, 0.78, -0.78, 1.15, -1.15, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
        const cand: Spot = {
          x: tub.x + Math.cos(a0 + da) * 1.01,
          y: 1.02 + 0.095,
          z: tub.z + Math.sin(a0 + da) * 1.01,
          yaw: cam.rotation.y,
          outdoors: true,
        }
        if (clearSpot(cand)) return cand
      }
      return undefined
    }
    const seat = getSeat()
    if (seat >= 0 && seats[seat]) {
      const q = seats[seat]
      const sRight = new V(Math.cos(q.yaw), 0, -Math.sin(q.yaw))
      const sFwd = new V(Math.sin(q.yaw), 0, Math.cos(q.yaw))
      const seatOffsets: [number, number][] = [
        [0, side * 0.3],
        [0, -side * 0.3],
        [0, side * 0.44],
        [0, -side * 0.44],
        [0.34, 0],
        [0.34, side * 0.14],
        [0.34, -side * 0.14],
        [0.46, 0],
      ]
      for (const [f, r] of seatOffsets) {
        const cand = spotAt(q.x + sFwd.x * f + sRight.x * r, q.z + sFwd.z * f + sRight.z * r)
        if (clearSpot(cand)) return cand
      }
      return undefined
    }
    const baseY = surfaceAt(eye.x, eye.z).y
    const offsets: [number, number][] = [
      [0.24, side * 0.08],
      [0.24, -side * 0.08],
      [0.14, 0],
      [0, 0],
      [0.34, 0],
      [0.32, side * 0.16],
      [0.32, -side * 0.16],
      [0.14, side * 0.22],
      [0.14, -side * 0.22],
      [-0.14, side * 0.22],
      [-0.14, -side * 0.22],
      [-0.24, 0],
      [0.44, 0],
      [0.42, side * 0.22],
      [0.42, -side * 0.22],
    ]
    let fallback: Spot | undefined
    for (const [f, r] of offsets) {
      const px = eye.x + flat.x * f + right.x * r
      const pz = eye.z + flat.z * f + right.z * r
      const surf = surfaceAt(px, pz)
      const cand: Spot = { x: px, y: surf.y + 0.095, z: pz, yaw: cam.rotation.y, outdoors: surf.outside }
      if (!clearSpot(cand)) continue
      if (Math.abs(surf.y - baseY) < 0.25) return cand
      fallback ??= cand
    }
    return fallback
  }
  /** Precise raycasted spot under the crosshair for hold-G ghost placement. */
  function aimedBeerSpot(): Spot {
    const { tub } = yard(c.level)
    const eye = cam.position
    const dir = cam.getDirection(V.Forward())
    const flat = new V(dir.x, 0, dir.z)
    if (flat.length() < 0.01) flat.set(0, 0, 1)
    else flat.normalize()
    if (s.bathing) {
      return {
        x: tub.x + flat.x * 1.01,
        y: 1.02 + 0.095,
        z: tub.z + flat.z * 1.01,
        yaw: cam.rotation.y,
        outdoors: true,
      }
    }
    let bestDist = Infinity
    let best: Spot | undefined
    const minDist = 0.28, maxDist = 2.35
    if (dir.y < -0.02) {
      const planes: [number, SurfaceKind][] = s.outdoors
        ? [
            [1.02, 'rim'],
            [0.8735, 'table'],
            [0.57, 'stump'],
            [0, 'porch'],
          ]
        : [
            [0.872, 'shelf'],
            [0.79, 'bench'],
            [0.397, 'step'],
            [0, 'floor'],
          ]
      for (const [h, kind] of planes) {
        const dist = (h - eye.y) / dir.y
        if (dist < minDist || dist > maxDist || dist >= bestDist) continue
        const hx = eye.x + dir.x * dist
        const hz = eye.z + dir.z * dist
        const surf = surfaceAt(hx, hz)
        if (surf.kind === kind && Math.abs(surf.y - h) < 0.05) {
          bestDist = dist
          best = { x: hx, y: surf.y + 0.095, z: hz, yaw: cam.rotation.y, outdoors: surf.outside }
        }
      }
      // Ray-march curved outdoor terrain/snow/shoreline so outdoor aiming lands directly under the reticle.
      if (s.outdoors) {
        const steps = 24
        const limit = Math.min(maxDist, bestDist)
        let prevT = minDist
        let prevDiff = eye.y + dir.y * prevT - surfaceAt(eye.x + dir.x * prevT, eye.z + dir.z * prevT).y
        for (let i = 1; i <= steps; i++) {
          const t = minDist + ((limit - minDist) * i) / steps
          const hx = eye.x + dir.x * t
          const hz = eye.z + dir.z * t
          const surf = surfaceAt(hx, hz)
          const diff = eye.y + dir.y * t - surf.y
          if (diff <= 0 && prevDiff >= 0) {
            let lo = prevT, hi = t
            for (let b = 0; b < 6; b++) {
              const mid = (lo + hi) * 0.5
              const ms = surfaceAt(eye.x + dir.x * mid, eye.z + dir.z * mid)
              if (eye.y + dir.y * mid - ms.y <= 0) hi = mid
              else lo = mid
            }
            const fx = eye.x + dir.x * hi
            const fz = eye.z + dir.z * hi
            const fs = surfaceAt(fx, fz)
            if (fs.kind === 'ground' || fs.kind === 'lake' || fs.kind === 'porch') {
              bestDist = hi
              best = { x: fx, y: fs.y + 0.095, z: fz, yaw: cam.rotation.y, outdoors: fs.outside }
            }
            break
          }
          prevT = t
          prevDiff = diff
        }
      }
    }
    if (best) return best
    let px = eye.x + flat.x * 0.82
    let pz = eye.z + flat.z * 0.82
    let surf = surfaceAt(px, pz)
    if (surf.kind === 'tub') {
      const out = new V(px - tub.x, 0, pz - tub.z)
      if (out.length() < 0.01) out.set(0, 0, 1)
      out.normalize().scaleInPlace(1.01)
      px = tub.x + out.x
      pz = tub.z + out.z
      surf = surfaceAt(px, pz)
    }
    return { x: px, y: surf.y + 0.095, z: pz, yaw: cam.rotation.y, outdoors: surf.outside }
  }
  let preview: ReturnType<typeof bottlePreview> | undefined
  let placement: { hand: 'left' | 'right'; start: number; spot?: Spot; valid: boolean } | undefined
  function beginPlacement() {
    if (!active || !hasBeer() || s.paused || s.incapacitated) return
    placement = { hand: offhand === 'beer' ? 'left' : 'right', start: performance.now(), valid: false }
  }
  function cancelPlacement() {
    placement = undefined
    preview?.mesh.setEnabled(false)
  }
  function updatePlacement() {
    if (!placement) return
    if (!active || s.paused || s.incapacitated || !beerHandOf(placement.hand)) return cancelPlacement()
    if (performance.now() - placement.start < 180) return
    preview ??= bottlePreview(m.getScene())
    const p = placement.spot = aimedBeerSpot()
    placement.valid = clearSpot(p)
    preview.mat.setVector3('eye', cam.position).setFloat('valid', Number(placement.valid))
    preview.mesh.position.set(p.x, p.y, p.z)
    preview.mesh.rotation.y = p.yaw
    preview.mesh.setEnabled(true)
  }
  function finishPlacement() {
    if (!placement) return
    const { spot, hand, valid } = placement
    cancelPlacement()
    if (!beerHandOf(hand) || (spot && !valid)) return
    putBeerDown(hand, spot)
  }
  function putBeerDown(side?: 'right' | 'left', spot?: Spot) {
    cancelPlacement()
    if (!active || s.paused || s.incapacitated || !hasBeer()) return
    const hand = side && beerHandOf(side) ? side : offhand === 'beer' ? 'left' : 'right'
    const targetSpot = spot ?? safeFootSpot(hand)
    if (!targetSpot) {
      announce('No dry spot to set beer down')
      return
    }
    const placing = beerOf(hand)
    beerDrinkHeld = false
    beerQuickSip = 0
    beerPose = 0
    beerPullAmount = 0
    if (hand === 'right') beerSpilling = false
    const placed = s.placeBeer({
      ...targetSpot,
      opened: placing.opened,
      level: placing.level,
    })
    if (hand === 'left') clearOffhandOnly()
    else clearRightOnly()
    sound.tone(1160, 0.09, 0.032, 0, false, 0.003, 880)
    sound.burst(540, 0.085, 0.14)
    announce(
      (s.bathing
        ? 'Set beer on tub rim'
        : spot
          ? 'Placed beer'
          : getSeat() >= 0
            ? 'Set beer beside you'
            : 'Set beer at your feet') +
        (placed === 'evicted' ? ' · oldest bottle cleared' : ''),
    )
  }
  function snapCigarette(charge: number) {
    if (holding !== 'cigarette') return
    const p = clamp(charge)
    const visual = new CigaretteVisual('thrown cigarette', m, Math.random() * 10)
    visual.update(smoking.burn, smoking.ash, smoking.cherry, smoking.lit)
    const mesh = visual.mesh
    mesh.parent = null
    mesh.setEnabled(true)
    const startPos = cam.position.add(
      cam.getDirection(new V(0.11, -0.085, 0.31)),
    )
    mesh.position.copyFrom(startPos)
    mesh.rotation.set(cam.rotation.x * 0.4, cam.rotation.y + 0.35, 0.2)
    const fwd = cam.getDirection(V.Forward())
    const velocity = fwd
      .scale(8.2 + p * 7.6)
      .addInPlaceFromFloats(0, 1.55 + p * 2.0, 0)
    const butts = dropped.filter((b) => b.cigarette)
    if (butts.length >= 12) {
      butts[0].mesh.dispose()
      dropped.splice(dropped.indexOf(butts[0]), 1)
    }
    // Include residual warm glow on a freshly finished butt so snapping it still sheds realistic dying embers!
    const wasLit = smoking.lit && smoking.cherry > 0.06
    const warmButt = !wasLit && smoking.finished && smoking.cherry > 0.02
    const glowing = wasLit || warmButt
    dropped.push({
      mesh,
      velocity,
      spin: 24 + p * 16,
      rest: false,
      cigarette: {
        burn: smoking.burn,
        ash: smoking.ash * 0.7,
        cherry: wasLit
          ? Math.max(smoking.cherry, 0.58)
          : warmButt
            ? 0.36
            : 0,
        lit: glowing,
        smolder: wasLit ? 12 : warmButt ? 4.5 : 0,
        visual,
        wispAcc: 0,
      },
    })
    if (glowing) {
      effects.emitSparks(
        startPos,
        (warmButt ? 5 : 8) + Math.round(p * 8),
        1.45 + p * 1.15,
        warmButt ? 0.45 : 0.28,
        1.45,
      )
      effects.emitSmokePuff(
        startPos,
        fwd.scale(0.8).addInPlaceFromFloats(0, 0.22, 0),
        0.012,
        0.09,
        1.1,
        0.24,
        0.25,
      )
    }
    sound.cigSnap(p)
    const snapAnim = 1
    clearRightOnly()
    smoking.throwSnapAnim = snapAnim
    announce(p > 0.55 ? 'Snapped it far!' : 'Flicked cigarette')
  }
  function startThrow() {
    if (s.paused || s.transfer || s.incapacitated || wipe) return
    if (holding === 'cigarette') {
      smoking.startThrowCharge()
      return
    }
    toss()
  }
  function releaseThrow() {
    if (holding !== 'cigarette' || smoking.throwCharge < 0) return
    const charge = smoking.releaseThrowCharge()
    if (charge !== null) snapCigarette(charge)
  }
  function smokeInhale(down: boolean) {
    if (!active || s.paused || s.incapacitated || holding !== 'cigarette') {
      if (!down) smoking.setInhale(false)
      return
    }
    if (down && !smoking.lit && !smoking.finished) {
      if (offhand === 'matches') {
        lightCigarette('matches')
      } else {
        announce('Unlit · Light with matches or a lit stove')
      }
      return
    }
    smoking.setInhale(down)
  }
  function smokeExhale(down: boolean) {
    if (!active || s.paused || s.incapacitated || holding !== 'cigarette') {
      if (!down) smoking.setExhale(false)
      return
    }
    smoking.setExhale(down)
  }
  function smokeRing() {
    if (!active || s.paused || s.incapacitated || holding !== 'cigarette') return
    if (!smoking.lit && smoking.lung < 0.12) {
      if (offhand === 'matches') lightCigarette('matches')
      else announce('Light your cigarette first')
      return
    }
    smoking.blowRing()
  }
  function smokeFlickAsh() {
    if (!active || s.paused || s.incapacitated || holding !== 'cigarette') return
    if (smoking.flickAsh()) announce('Flicked ash')
  }
  function aimingWorld() {
    if (holding !== 'cigarette' && holding !== 'beer') return false
    const hit = target()
    if (!hit) return false
    if (holding === 'beer') {
      return !(
        hit.text.startsWith('Pop bottle cap') ||
        hit.text.startsWith('Hold LMB / E to drink') ||
        hit.text.startsWith('Drinking ·') ||
        hit.text.startsWith('Empty · G set down')
      )
    }
    return !(
      hit.text.startsWith('Take a puff') ||
      hit.text.startsWith('Inhaling') ||
      hit.text.startsWith('Filter burnt') ||
      hit.text.startsWith('*Cough!*') ||
      hit.text.startsWith('Snap cigarette') ||
      hit.text.startsWith('Unlit cigarette')
    )
  }
  function aimingClosedDoor() {
    if (!active || s.paused || s.incapacitated || s.doorOpen || doorPass)
      return false
    return target()?.go === quickDoor
  }
  function smokeState() {
    return {
      active: holding === 'cigarette',
      lit: smoking.lit,
      burn: smoking.burn,
      ash: smoking.ash,
      cherry: smoking.cherry,
      lung: smoking.lung,
      holdDanger: smoking.holdDanger,
      inhaling: smoking.inhaling,
      exhaling: smoking.exhaling,
      coughing: smoking.coughing,
      coughPulse: smoking.coughPulse,
      buzz: smoking.buzz,
      ringCombo: smoking.ringCombo,
      throwCharge: smoking.throwCharge,
      ashReady: smoking.ashReady,
      finished: smoking.finished,
      inhalePose: smoking.inhalePose,
    }
  }
  function toss() {
    if (s.paused || s.transfer || s.incapacitated || wipe) return
    if (holding === 'pot' || holding === 'basket' || holding === 'snowball') {
      announce(holding === 'basket' ? 'Basket returned to the block'
        : holding === 'snowball' ? 'Snow returned to bucket'
        : s.outdoors ? 'Bucket returned to the porch'
        : s.pot.snow ? 'Beside the water bucket · add oil or pack a snowball'
        : 'Snow bucket beside the water bucket')
      release()
      return
    }
    if (prep) {
      prep = undefined
      return
    }
    if (!holding) return
    if (holding === 'round') {
      chop.dropHeld(2.2)
      sound.burst(430, 0.163, 0.16)
      return
    }
    if (holding === 'cigarette') {
      snapCigarette(0.32)
      return
    }
    if (holding === 'beer' || (meal && holding === meal.kind)) {
      const rightFood = meal && holding === meal.kind ? meal : undefined
      if (!rightFood?.bites && holding !== 'beer') return
      const beer = holding === 'beer'
      const mesh = beer ? gear()!.mesh.clone('flying bottle', null) : snack
      if (!mesh) return
      mesh.parent = null
      mesh.setEnabled(true)
      mesh.position.copyFrom(
        cam.position.add(cam.getDirection(new V(0.094, -0.086, 0.223))),
      )
      mesh.rotation.set(0, cam.rotation.y, 0)
      const velocity = cam
        .getDirection(V.Forward())
        .scale(beer ? 5.4 : 3.74)
        .addInPlaceFromFloats(0, 1.53, 0)
      const old = dropped.filter((b) => b.meal)
      if (old.length >= 16) {
        old[0].mesh.dispose()
        dropped.splice(dropped.indexOf(old[0]), 1)
      }
      dropped.push({
        mesh,
        velocity,
        meal: rightFood,
        beer,
        beerLevel: beer ? rightBeer.level : undefined,
        spin: beer ? -10 : 8,
        rest: false,
      })
      if (!beer) snack = undefined
      clearRightOnly()
      sound.burst(580, 0.27, 0.26)
      return
    }
    if (gear()) {
      release()
      sound.burst(417, 0.22, 0.15)
      return
    }
    if (oil()) {
      if (dosing < 0) putBack()
      return
    }
    if (holding === 'water') {
      release()
      sound.burst(1150, 0.38, 0.31)
      announce('Water returned')
      return
    }
    const dir = cam.getDirection(V.Forward())
    loose(
      cam.position.add(dir.scale(0.26)),
      dir.scale(3.35).addInPlaceFromFloats(0, 1, 0),
      7,
      cam.rotation.y,
      s.carriedPiece(),
    )
    consumeLog()
    sound.burst(430, 0.163, 0.16)
  }
  function shatter(body: Dropped, water: boolean) {
    const p = body.mesh.position.clone()
    body.mesh.dispose()
    dropped.splice(dropped.indexOf(body), 1)
    if (water) {
      sound.burst(790, 0.51, 0.59)
      return
    }
    sound.glassBreak()
    // Whatever beer was left splashes out: snow stain, stone löyly or indoor aroma.
    const spilt = clamp(body.beerLevel ?? 0)
    if (spilt > 0.01) {
      const surf = surfaceAt(p.x, p.z)
      if (surf.outside) {
        if (surf.kind === 'ground')
          paintSnow?.(p.x, p.z, 1.1 + 0.9 * spilt, 0.12 + 0.14 * spilt)
      } else {
        const { sx, sz } = dimensions(c)
        if (Math.abs(p.x - sx) <= 0.571 && Math.abs(p.z - sz) <= 0.531 && p.y > 0.9) {
          const temp = s.stones
          const heat = s.spillBeerOnStones(spilt, c)
          if (heat > 0.04) {
            sound.hiss(Math.sqrt(spilt) * heat, temp)
            effects.beerBurst(p, spilt, heat, temp, c.steamQuality)
            announce('Smashed on the stones! · Beer löyly')
          }
        } else s.spillBeerIndoors(0.26 * spilt, c)
      }
    }
    for (let j = 0; j < 18; j++) {
      const g = new Batch()
      const liquid = j > 10
      const r = 0.012 + Math.random() * 0.023
      if (liquid) g.oval(0, 0, 0, 0.007, r * 0.52, 0.007, S.Tint, 1, 0, 0, 0, 6)
      else g.box(0, 0, 0, 0.016, 0.004, r, S.Tint, 1, 0.001)
      g.paint(0, liquid ? [1, 0.65, 0.09] : [0.63, 0.27, 0.077])
      const mesh = g.build(liquid ? 'splash' : 'amber shard', m)
      mesh.position.copyFrom(p)
      mesh.rotation.y = j
      dropped.push({
        mesh,
        velocity: new V(
          Math.sin(j * 4) * 1.48,
          0.44 + Math.random() * 2,
          Math.cos(j * 4) * 1.48,
        ),
        spin: 12 + j,
        rest: false,
        debris: liquid ? 0.48 : 4.7,
      })
    }
  }
  function physics(dt: number) {
    if (!dropped.length) return
    const { w, rear, door, southLength, sx, sz, bx, bz } = dimensions(c)
    const land = yard(c.level)
    const basket = holding !== 'basket' ? basketSpot(c) : undefined
    for (const body of dropped.slice()) {
      if (body.debris !== undefined) {
        body.debris -= dt
        if (body.debris <= 0) {
          body.mesh.dispose()
          dropped.splice(dropped.indexOf(body), 1)
          continue
        }
        body.mesh.scaling.setAll(Math.min(1, body.debris * 3))
      }
      if (body.cigarette) {
        const cig = body.cigarette
        if (cig.lit && cig.smolder > 0) {
          cig.smolder = Math.max(0, cig.smolder - dt * (body.rest ? 1 : 0.45))
          cig.cherry =
            cig.smolder > 0
              ? (body.rest ? 0.34 : 0.72) * clamp(cig.smolder / 11 + 0.15)
              : 0
          if (cig.smolder <= 0) cig.lit = false
          cig.wispAcc += dt
          const wispPeriod = body.rest ? 0.28 : 0.045
          if (cig.wispAcc >= wispPeriod) {
            cig.wispAcc = 0
            cig.visual.update(cig.burn, cig.ash, cig.cherry, cig.lit)
            const tip = body.mesh.position
            effects.emitSmokePuff(
              tip,
              new V(
                (Math.random() - 0.5) * 0.06,
                body.rest ? 0.14 : 0.08,
                (Math.random() - 0.5) * 0.06,
              ),
              body.rest ? 0.008 : 0.011,
              body.rest ? 0.085 : 0.075,
              body.rest ? 1.5 : 1.0,
              body.rest ? 0.16 : 0.22,
              0.25,
            )
            if (!body.rest && Math.random() < 0.62) {
              effects.emitSparks(tip, 1, 0.85, 0.15, 1.35)
            }
          }
          // Unwanted fire: a dropped lit cigarette butt smoldering on dry warm indoor cedar.
          if (
            body.rest &&
            fire &&
            c.fireRisk &&
            c.fireSpread &&
            c.fireIntensity >= 1 &&
            (s.air >= 46 || c.fireIntensity === 2)
          ) {
            const tp = body.mesh.position
            const inCabin = tp.z >= rear + 0.05 && tp.z <= 1.95 && Math.abs(tp.x) <= w - 0.05
            const nearBucket = Math.hypot(tp.x - bx, tp.z - bz) < 0.34
            if (inCabin && !nearBucket) {
              const rate = (c.fireIntensity === 2 ? 0.34 : 0.21) * (0.75 + 0.55 * clamp((s.air - 45) / 50))
              cig.scorch = (cig.scorch ?? 0) + dt * rate
              if (cig.scorch > 0.45 && Math.random() < dt * 4.5) {
                effects.emitSparks(tp, 1, 0.55, 0.06, 0.9)
              }
              if (cig.scorch >= 1) {
                cig.lit = false
                cig.smolder = 0
                cig.cherry = 0
                cig.visual.update(cig.burn, cig.ash, 0, false)
                if (fire.field.ignite(tp.x, tp.z, 0.23, 0.56, c) > 0) {
                  fire.flush()
                  s.fire = Math.max(s.fire, 0.18)
                  effects.emitSparks(tp, 11, 1.4, 0.1, 1.2)
                  announce('A dropped cigarette butt caught the dry cedar!')
                }
              }
            }
          }
        }
      }
      if (body.rest) continue
      const p = body.mesh.position,
        v = body.velocity
      v.y -= 9.81 * dt
      p.addInPlace(v.scale(dt))
      if (body.wood && basket && hitsBasket(body.mesh, basket, body.wood.kindling ? 0.04 : 0.056)
          && s.basketLog(body.wood)) {
        body.mesh.dispose()
        dropped.splice(dropped.indexOf(body), 1)
        basketSound()
        continue
      }
      if (body.cigarette) {
        const cig = body.cigarette
        // Trick shots: flicking a lit butt into open firebox, hot stones, or hot tub stove!
        if (
          s.hatchOpen &&
          Math.abs(p.x - sx) < 0.34 &&
          Math.abs(p.y - 0.52) < 0.26 &&
          Math.abs(p.z - sz + 0.476) < 0.22
        ) {
          effects.emitSparks(p, 16, 2.2, 0.15)
          sound.cigSizzle()
          body.mesh.dispose()
          dropped.splice(dropped.indexOf(body), 1)
          announce('Bullseye! · Flicked straight into the stove')
          continue
        }
        if (
          s.tubOpen &&
          Math.abs(p.x - land.stove.x) < 0.35 &&
          Math.abs(p.y - 0.48) < 0.26 &&
          Math.abs(p.z - land.stove.z - 0.33) < 0.22
        ) {
          effects.emitSparks(p, 16, 2.2, 0.15)
          sound.cigSizzle()
          body.mesh.dispose()
          dropped.splice(dropped.indexOf(body), 1)
          announce('Bullseye! · Flicked into the tub stove')
          continue
        }
      }
      if (
        !body.meal &&
        !body.beer &&
        !body.debris &&
        !body.cigarette &&
        !body.round &&
        Math.abs(p.x - sx) < 0.31 &&
        Math.abs(p.y - 0.52) < 0.24 &&
        Math.abs(p.z - sz + 0.476) < 0.15 &&
        s.hatchOpen &&
        s.fuel <= 4 &&
        s.woodAge > 1.1
      ) {
        body.mesh.dispose()
        dropped.splice(dropped.indexOf(body), 1)
        s.loadFuel(body.wood ?? stockLog)
        sound.cue('wood', s)
        s.woodAge = 1.04
        announce(body.wood?.kindling ? 'Perfect toss · kindling' : 'Perfect toss · +1 log')
        continue
      }
      const outside = p.z < rear || p.z > 2 || Math.abs(p.x) > w
      const porch = p.z < rear && p.z >= rear - 1.98 && Math.abs(p.x) < w + 0.21
      let floor =
        outside && !porch ? Math.max(waterline, ground(land, p.x, p.z)) : 0.025
      if (Math.abs(p.x) > 10.25) {
        p.x = Math.sign(p.x) * 10.25
        v.x *= -0.39
      }
      if (p.z > 3.1 || p.z < -12.43) {
        p.z = clamp(p.z, -12.43, 3.1)
        v.z *= -0.39
      }
      let collision = false
      const solid = (
        cx: number,
        cz: number,
        hx: number,
        hz: number,
        top: number,
      ) => {
        const dx = p.x - cx,
          dz = p.z - cz
        if (Math.abs(dx) >= hx || Math.abs(dz) >= hz) return
        if (p.y - v.y * dt > top - 0.04) {
          floor = Math.max(floor, top)
          return
        }
        collision = true
        if (hx - Math.abs(dx) < hz - Math.abs(dz)) {
          p.x = cx + Math.sign(dx) * hx
          v.x *= -0.39
        } else {
          p.z = cz + Math.sign(dz) * hz
          v.z *= -0.39
        }
      }
      // The rear wall has a real opening while the door is swung out.
      if (!(s.doorOpen && Math.abs(p.x - door) < 0.41 && p.y < 2.06))
        solid(0, rear, w + 0.18, 0.17, 3.82)
      solid(0, 2, w + 0.18, 0.18, 3.82)
      for (const sign of [-1, 1])
        solid(sign * w, (rear + 2) / 2, 0.18, c.depth / 2, 3.82)
      if (outside) {
        const { stump, stack, tub, table } = land
        if (body.wood && basket) solid(basket.x, basket.z, 0.29, 0.25, basket.y + 0.12)
        solid(stump.x, stump.z, 0.32, 0.32, 0.57)
        solid(stack.x, stack.z, 1.08, 0.46, 1.44)
        solid(table.x, table.z, 0.81, 0.41, 0.88)
        solid(land.stove.x, land.stove.z, 0.317, 0.318, 0.946)
        const dist = Math.hypot(p.x - tub.x, p.z - tub.z)
        if (dist < 0.92) floor = 0.85
        else if (dist < 1.09) floor = 1.02
      } else {
        solid(sx, sz, 0.57, 0.53, 1.12)
        solid(bx, bz, 0.3, 0.3, 0.82)
        solid(w - 0.29, rear + 0.556, 0.3, 0.408, 0.89)
        solid(-w + 0.4, 0, 0.39, 10, 0.79)
        if (c.layout > 0) solid(-0.5, 1.61, w - 1.22, 0.39, 0.79)
        if (c.layout > 1)
          solid(
            -w + 0.73 + southLength / 2,
            rear + 0.39,
            southLength / 2,
            0.39,
            0.79,
          )
        if (p.x < -w + 1.14 || (c.layout > 0 && p.x < w - 1.7 && p.z > 0.81))
          floor = Math.max(floor, 0.408)
      }
      body.mesh.rotation.x += dt * body.spin
      const radius = body.round
        ? body.round.radius
        : body.meal
        ? 0.03
        : body.cigarette
          ? 0.008
          : body.debris
            ? 0.005
            : body.beer
              ? 0.079
              : body.wood?.kindling ? 0.04 : 0.056
      if (body.cigarette && collision && body.cigarette.lit) {
        const speed = v.length()
        if (speed > 1.1) {
          effects.emitSparks(
            p,
            Math.min(16, Math.floor(6 + speed * 1.1)),
            1.1 + speed * 0.24,
            0.22,
            1.45,
          )
          body.cigarette.ash *= 0.2
          body.cigarette.visual.update(
            body.cigarette.burn,
            body.cigarette.ash,
            body.cigarette.cherry,
            true,
          )
          sound.burst(2200, 0.045, 0.08)
        }
      }
      if (body.beer && (collision || p.y < floor + radius)) {
        shatter(body, !collision && (floor === 0.85 || floor === waterline))
        continue
      }
      if (body.meal && v.y < 0) {
        const index = outside ? 1 : 0
        if (
          (outside || c.saunaGrate) &&
          !s.grill[index] &&
          V.Distance(p, grate(c, index)) < 0.19
        ) {
          placeFood(index, body.meal)
          body.mesh.dispose()
          dropped.splice(dropped.indexOf(body), 1)
          announce('Trick shot! · straight onto the grate')
          continue
        }
      }
      if (p.y < floor + radius) {
        p.y = floor + radius
        if (body.cigarette) {
          const cig = body.cigarette
          const inWater =
            floor === waterline ||
            (outside &&
              Math.hypot(p.x - land.tub.x, p.z - land.tub.z) < 0.92 &&
              floor === 0.85) ||
            (!outside &&
              Math.hypot(p.x - bx, p.z - bz) < 0.24 &&
              s.water > 0)
          const onStones =
            !outside &&
            s.stones > 110 &&
            Math.abs(p.x - sx) < 0.56 &&
            Math.abs(p.z - sz) < 0.52 &&
            floor >= 1.1
          if (inWater && cig.lit) {
            cig.lit = false
            cig.cherry = 0
            cig.smolder = 0
            cig.visual.update(cig.burn, 0, 0, false)
            sound.cigSizzle()
            effects.emitSmokePuff(p, new V(0, 0.45, 0), 0.025, 0.16, 1.3, 0.42, 0.35)
            v.scaleInPlace(0.25)
            body.rest = true
          } else if (cig.lit && v.length() > 1.15) {
            const sp = v.length()
            effects.emitSparks(
              p,
              Math.min(18, Math.floor(7 + sp * 1.25)),
              1.05 + sp * 0.24,
              onStones ? 0.1 : 0.24,
              1.45,
            )
            cig.ash *= 0.18
            cig.visual.update(cig.burn, cig.ash, cig.cherry, true)
            if (onStones) {
              sound.cigSizzle()
              announce('Sizzled on the hot stones!')
            } else {
              sound.burst(2100, 0.048, Math.min(0.14, sp * 0.02))
            }
          }
          v.y *= -0.34
          v.x *= 0.65
          v.z *= 0.65
          body.spin *= 0.52
          body.mesh.rotation.x = 0
          body.mesh.rotation.z += dt * v.x * 4
          if (v.length() < 0.14) {
            body.rest = true
            body.mesh.rotation.z = 0
          }
          continue
        }
        if (!body.debris && v.y < -1.08) {
          sound.burst(420, 0.193, Math.min(0.36, -v.y * 0.061))
          sound.tone(129, 0.11, 0.056, 0, false, 0.01, 68)
        }
        v.y *= body.meal?.kind === 'sausage' ? -0.58 : -0.31
        v.x *= 0.8
        v.z *= 0.8
        body.spin *= 0.52
        body.mesh.rotation.x = body.round ? Math.PI / 2 : 0
        body.mesh.rotation.z += dt * v.x * 3
        if (v.length() < 0.14) {
          body.rest = true
          body.mesh.rotation.z = 0
        }
      }
    }
  }
  type Props = ReturnType<typeof furnish>
  let props: Props | undefined
  function update(dt: number, moving: boolean, current: Props, snowCover: number) {
    props = current
    updatePlacement()
    if (s.paused) dt = 0
    cover = snowCover
    carrier.update(dt, holding, cover)
    // Steered ladle: physics first, the cup is posed after the hand below.
    if (pourMode.step(dt, holding === 'water', active) && holding === 'water' && !s.loaded)
      holding = ''
    for (let left = dt; left > 0; left -= 1 / 100) {
      physics(Math.min(left, 0.01))
      drip(Math.min(left, 0.01))
    }
    if (prep) {
      if (V.Distance(board(yard(c.level), prep.meal.kind), cam.position) > 2.24)
        prep = undefined
      else {
        prep.step(dt)
        if (prep.meal.cuts === 3 && prep.stroke > 0.34) takeFood(prep.meal)
      }
    }
    current.gear.prepare(prep)
    kitchen.update(
      c,
      s.grill,
      dt,
      () => {
        sound.burst(557, 0.21, 0.24)
        // Small sizzling grease sparks when landing on a hot grate!
        s.grill.forEach((food, idx) => {
          if (food && !food.flight && s.cookingPower(idx) > 0.2) {
            effects.emitSparks(grate(c, idx), 4, 0.65, 0.2, 0.8)
          }
        })
      },
      (idx) => s.cookingPower(idx),
    )
    sizzle -= dt
    if (dt && sizzle <= 0) {
      sizzle = 0.12 + Math.random() * 0.18
      s.grill.forEach((food, index) => {
        if (!food || food.flight) return
        const dist = V.Distance(cam.position, grate(c, index))
        const vol = s.cookingPower(index) * clamp(1 - dist / 5) * 0.27
        if (!vol) return
        sound.burst(4200, 0.52, vol, 0, 0.075)
        sound.burst(1750 + Math.random() * 1300, 0.079, vol * 1.4, 0.084)
      })
    }
    if (holding === 'log' && !s.carried) holding = ''
    if (s.transfer && lastTransfer !== s.transferId) {
      lastTransfer = s.transferId
      sound.burst(521, 0.14, 0.29, 0.16)
      sound.tone(173, 0.14, 0.088, 0.21, false, 0.008, 83)
    }
    const held = oil()
    for (const b of current.bottles) {
      if (b.id === held) {
        if (b.mesh.parent !== grip) b.mesh.parent = grip
        b.mesh.position.set(-0.016, -0.006, 0.004)
        b.mesh.rotation.set(0.95, 0, 0.05)
      } else if (b.mesh.parent) {
        b.mesh.parent = null
        b.mesh.position.copyFrom(b.home)
        b.mesh.rotation.setAll(0)
      }
    }
    const { mats, items, cap, liquid, foam } = current.gear
    const inHand = hasBeer()
    if (!inHand) {
      beerDrinkHeld = false
      beerQuickSip = 0
      beerPullAmount = 0
    }
    // The shared 'bottle' mesh sits in the right hand when it holds beer, else the left.
    const primaryHand: 'right' | 'left' = holding === 'beer' ? 'right' : 'left'
    const primary = beerOf(primaryHand)
    const doubleBeer = holding === 'beer' && offhand === 'beer'
    const beerOpen = inHand && primary.opened
    cap.setEnabled(!beerOpen)
    liquid.setEnabled(false)
    foam.setEnabled(false)
    // Placed bottles (oldest first) each keep their own static fill and cap.
    current.gear.placedBottles.forEach((bottle, i) => {
      const b = s.placedBeers[i]
      bottle.mesh.setEnabled(!!b)
      if (!b) return
      bottle.mesh.position.set(b.x, b.y, b.z)
      bottle.mesh.rotation.set(0, b.yaw, 0)
      bottle.setFill(b.level)
      bottle.cap.setEnabled(!b.opened)
    })
    const leftBottle = current.gear.leftBeerBottle
    leftBottle.mesh.setEnabled(doubleBeer && active)
    if (doubleBeer) {
      if (leftBottle.mesh.parent !== leftGrip) leftBottle.mesh.parent = leftGrip
      leftBottle.mesh.position.set(0.042, 0, 0)
      leftBottle.mesh.rotation.set(0, 0, 0)
      leftBottle.setFill(leftBeer.level)
      leftBottle.cap.setEnabled(!leftBeer.opened)
    }
    if (beerQuickSip > 0 && !s.paused) beerQuickSip = Math.max(0, beerQuickSip - dt)
    // Spilling (Hold R) keeps pouring while held, or for a short tap after a click.
    if (beerSpillTap > 0 && !s.paused) beerSpillTap = Math.max(0, beerSpillTap - dt)
    if (beerSpilling && (!canSpill() || (!beerSpillHeld && beerSpillTap <= 0)))
      beerSpilling = false
    const drinkHand: 'right' | 'left' | '' =
      beerDrinkSide && beerHandOf(beerDrinkSide) ? beerDrinkSide : beerHandOf()
    const drinking = drinkHand ? beerOf(drinkHand) : undefined
    const activelyDrinking =
      !!drinking &&
      drinking.opened &&
      drinking.level > 0.004 &&
      !beerSpilling &&
      !s.paused &&
      !s.incapacitated &&
      (beerDrinkHeld || beerQuickSip > 0)
    beerPose +=
      ((activelyDrinking ? 1 : 0) - beerPose) *
      (1 - Math.exp(-dt * (activelyDrinking ? 9.5 : 7.5)))
    beerSpillPose +=
      ((beerSpilling ? 1 : 0) - beerSpillPose) *
      (1 - Math.exp(-dt * (beerSpilling ? 8 : 6)))
    if (beerSpilling && beerSpillPose > 0.55 && dt > 0) {
      const pourRate = 0.3 * clamp((beerSpillPose - 0.55) / 0.3)
      rightBeer.level = Math.max(0, rightBeer.level - dt * pourRate)
      beerSpillAcc += dt
      const mesh = gear()?.mesh
      if (mesh && beerSpillAcc >= 0.05) {
        beerSpillAcc = 0
        if (drops.length < 140) {
          mesh.computeWorldMatrix(true)
          const world = mesh.getWorldMatrix()
          const mouth = V.TransformCoordinates(new V(0, 0.21, 0), world)
          const neck = V.TransformNormal(new V(0, 1, 0), world).normalize()
          const fwd = cam.getDirection(V.Forward())
          drops.push({
            pos: mouth,
            // Splashed out like a löyly throw: the stream follows where you look, so
            // aiming at the stones, bucket or snow from arm's length actually lands there.
            vel: fwd
              .scale(2.2 + Math.random() * 0.5)
              .addInPlace(neck.scale(0.25))
              .addInPlaceFromFloats(0, 0.55, 0)
              .addInPlaceFromFloats(
                (Math.random() - 0.5) * 0.12,
                0,
                (Math.random() - 0.5) * 0.12,
              ),
            id: 'beer',
            color: [0.92, 0.62, 0.1],
          })
        }
        if (Math.random() < 0.35) sound.burst(900 + Math.random() * 500, 0.07, 0.03)
      }
      if (rightBeer.level <= 0.004) {
        rightBeer.level = 0
        rightBeer.emptyNotified = true
        beerSpilling = false
        announce('Poured it all out · G set down · Q throw')
      }
    }
    if (activelyDrinking && drinking && beerPose > 0.42) {
      const drain = Math.min(drinking.level, dt * 0.235)
      drinking.level = Math.max(0, drinking.level - drain)
      beerPullAmount += drain
      const abv = parseFloat(getBeerBrand(c.beerBrand).abv) || 5.5
      s.drinkBeer(drain, abv, c.peeEnabled, c.absorptionDelay)
      beerGlugAcc += dt
      if (beerGlugAcc >= 0.33) {
        beerGlugAcc = 0
        sound.tone(
          245 + Math.sin(handTime * 11) * 28,
          0.12,
          0.055,
          0,
          false,
          0.014,
          115,
        )
        sound.burst(640, 0.08, 0.06, 0.03)
      }
      const stage = s.alcoholStage
      if (stage && stage !== lastAlcoholStage) {
        lastAlcoholStage = stage
        if (stage === 'Warm buzz') announce('Feeling a warm buzz…')
        else if (stage === 'Tipsy') announce('Getting nicely tipsy')
        else if (stage === 'Drunk') announce('Whoa, that hits the spot!')
      }
      if (drinking.level <= 0.004 && !drinking.emptyNotified) {
        drinking.level = 0
        drinking.emptyNotified = true
        beerDrinkHeld = false
        beerQuickSip = 0
        sound.burst(780, 0.28, 0.095)
        announce('Bottle empty! · G set down · Q throw')
      }
    } else if (!activelyDrinking && s.alcohol < 0.08) {
      lastAlcoholStage = ''
    }
    // Live slosh/foam uniform follows the primary bottle; poses only move the hand that acts.
    const primaryPose = drinkHand === primaryHand ? beerPose : 0
    const primarySpill = primaryHand === 'right' ? beerSpillPose : 0
    const targetFill = inHand ? primary.level : 1
    beerFill += (targetFill - beerFill) * (1 - Math.exp(-dt * 12))
    const targetSloshX = inHand
      ? clamp(tilt * 1.45 + Math.sin(handTime * 6.2) * walking * 0.12, -0.85, 0.85)
      : 0
    const uncappingNow =
      primaryHand === 'right'
        ? holding === 'beer' && gesture === 'uncap' && gestureAge < 1.12
        : offhand === 'beer' && leftGesture === 'uncap' && leftGestureAge < 1.12
    const targetSloshZ = inHand
      ? clamp(
          primaryPose * 0.85 -
            primarySpill * 0.85 +
            Math.cos(handTime * 4.8) * walking * 0.08,
          -0.85,
          0.85,
        )
      : 0
    beerSloshX += (targetSloshX - beerSloshX) * (1 - Math.exp(-dt * 9))
    beerSloshZ += (targetSloshZ - beerSloshZ) * (1 - Math.exp(-dt * 9))
    const targetFoam =
      targetFill <= 0.004
        ? 0
        : uncappingNow
          ? 1
          : primaryPose > 0.2 || primarySpill > 0.2
            ? 0.85
            : beerOpen
              ? 0.42
              : 0.22
    beerFoam += (targetFoam - beerFoam) * (1 - Math.exp(-dt * 2.4))
    const benchSeats = dimensions(c).seats
    for (let i = 0; i < mats.length; i++) {
      const seatIdx = s.towelSeats[i]
      const pad = seatIdx !== undefined ? benchSeats[seatIdx] : undefined
      mats[i].setEnabled(!!pad)
      if (pad) {
        mats[i].position.set(pad.x, pad.height + 0.014, pad.z)
        mats[i].rotation.y = pad.yaw
      }
    }
    chop.update(dt, current.exterior.round, active)
    current.gear.indoorMatches.setEnabled(!(hasMatches() && !s.outdoors))
    for (const { key, mesh, home, rotation } of items) {
      if (holding === key) {
        mesh.setEnabled(true)
        mesh.parent = grip
        if (key === 'cigarette') {
          // Held at a cool natural angle between fingers.
          mesh.position.set(-0.02, 0.032, 0.032)
          mesh.rotation.set(0.08, -0.18, 0.12)
        } else if (key === 'matches') {
          mesh.position.set(-0.022, 0.015, 0.025)
          mesh.rotation.set(0.24, 0.35, -0.12)
        } else {
          mesh.position.set(key === 'beer' ? -0.042 : -0.018, 0, 0)
          mesh.rotation.set(0, 0, 0)
        }
      } else if (offhand === key) {
        mesh.setEnabled(true)
        mesh.parent = leftGrip
        if (key === 'matches') {
          mesh.position.set(0.022, 0.015, 0.025)
          mesh.rotation.set(0.24, -0.35, 0.12)
        } else {
          mesh.position.set(key === 'beer' ? 0.042 : 0.018, 0, 0)
          mesh.rotation.set(0, 0, 0)
        }
      } else {
        mesh.parent = null
        // The held bottle only exists in a hand; placed/table bottles have their own meshes.
        mesh.setEnabled(
          key !== 'towel' && key !== 'beer' && (key !== 'hat' || !s.hat) &&
          (key !== 'cigarette' || !c.peaceful),
        )
        mesh.position.copyFrom(home)
        mesh.rotation.copyFrom(rotation)
      }
    }
    // Step live smoking simulation (works smoothly indoors, outdoors, seated & in hot tub).
    if (holding === 'cigarette' && s.diving && smoking.lit) {
      smoking.extinguish()
      sound.cigSizzle()
      effects.emitSmokePuff(
        cam.position.add(cam.getDirection(new V(0.1, -0.08, 0.3))),
        new V(0, 0.45, 0),
        0.028,
        0.15,
        1.1,
        0.4,
        0.4,
      )
      announce('Cigarette soaked!')
    }
    const smokeEv = smoking.step(dt, c.immuneSmoke || c.immuneAir)
    if (holding === 'cigarette') {
      current.gear.cig.update(
        smoking.burn,
        smoking.ash,
        smoking.cherry,
        smoking.lit,
      )
    } else {
      current.gear.cig.update(0, 0, 0, false)
      effects.emberTip = null
    }
    if (smokeEv.lit) {
      sound.cigLight()
    }
    if (smokeEv.crackle > 0) {
      sound.cigCrackle(smokeEv.crackle)
    }
    if (smokeEv.exhaleWhoosh) {
      sound.cigExhale(clamp(0.45 + smoking.lung * 0.7))
    }
    const fogWindow = (strength: number) => {
      if (s.outdoors) return
      const hit = glass.aim(cam.position, cam.getDirection(V.Forward()), 2.25)
      if (!hit) return
      const dist = V.Distance(cam.position, hit)
      const radius = clamp(0.11 + dist * 0.14, 0.13, 0.38)
      glass.fog(hit, radius, strength)
    }
    if (smokeEv.exhalePuff > 0) {
      s.smoke = Math.max(s.smoke, 0.92)
      s.addSmoke(0.14 * smokeEv.exhalePuff, c)
      fogWindow(0.62 * smokeEv.exhalePuff)
      const fwd = cam.getDirection(V.Forward())
      const mouth = cam.position
        .add(new V(0, -0.058, 0))
        .addInPlace(fwd.scale(0.16))
      const count = smokeEv.exhalePuff > 0.7 ? 2 : 1
      for (let i = 0; i < count; i++) {
        const vel = fwd
          .scale(1.15 + Math.random() * 0.65)
          .addInPlaceFromFloats(
            (Math.random() - 0.5) * 0.22,
            (Math.random() - 0.35) * 0.18,
            (Math.random() - 0.5) * 0.22,
          )
        effects.emitSmokePuff(
          mouth,
          vel,
          0.024 + Math.random() * 0.012,
          0.22 + Math.random() * 0.14,
          2.3 + Math.random() * 1.1,
          0.34 * smokeEv.exhalePuff,
          0.24,
        )
      }
    }
    if (smokeEv.ring) {
      s.smoke = 1
      s.addSmoke(0.32, c)
      fogWindow(0.95)
      sound.cigRing(smokeEv.ring.combo)
      effects.emitRing(
        cam.position,
        cam.getDirection(V.Forward()),
        smokeEv.ring.size,
        smokeEv.ring.combo,
      )
      if (smokeEv.ring.combo >= 2) {
        const labels = [
          '',
          '',
          'Double O!',
          'Triple O!',
          'Ghost Train ×4!',
        ]
        announce(
          labels[smokeEv.ring.combo] ?? 'Smoke Wizard ×' + smokeEv.ring.combo + '!',
        )
      }
    }
    if (smokeEv.coughStarted) {
      announce(
        smokeEv.coughReason === 'hold'
          ? '*Cough!* Held it too long!'
          : smokeEv.coughReason === 'drag'
            ? '*Hack!* Easy on the drag!'
            : '*Cough!* Down to the filter · Q to snap',
      )
    }
    if (smokeEv.coughBurst) {
      s.smoke = Math.max(s.smoke, 0.85)
      s.addSmoke(0.36, c)
      fogWindow(1.25)
      applyCough(smoking.lung > 0.3)
    }
    if (smokeEv.ashFlickSound) sound.cigAshFlick()
    if (smokeEv.filterReached) {
      announce('Down to the filter · Q to snap')
    }
    if (!active) return
    if (drying && (s.swimming || s.bathing || s.diving || s.paused || s.incapacitated ||
        holding !== 'towel' || (s.outdoors && sky(c).weather === 3))) drying = false
    dryPose += (Number(drying) - dryPose) * (1 - Math.exp(-dt * 10))
    if (drying) {
      dryTime += dt
      s.towelDry(dt * dryPose)
      if (s.time - wipeSoundAt > 0.26) {
        wipeSoundAt = s.time
        sound.burst(880 + 420 * s.wetSkin, 0.26, 0.085, 0, 0.06)
      }
      if (!s.wetSkin) {
        drying = false
        announce('Towelled off · skin dry')
        sound.tone(620, 0.25, 0.036, 0, false, 0.025, 920)
      }
    }
    cleanGlow = Math.max(0, cleanGlow - dt)
    contact += (Number(!!scrub) - contact) * (1 - Math.exp(-dt * (scrub ? 19 : 11)))
    dragLag += ((scrub?.offset ?? 0) - dragLag) * (1 - Math.exp(-dt * 11))
    if (s.paused || s.incapacitated || (holding !== 'towel' && holding !== 'fan')) air.reset()
    if (air.step(dt, holding === 'fan')) pushAir(air.spinning)
    const lastGesture = gestureAge
    gestureAge += dt
    const crossed = (at: number) => lastGesture < at && gestureAge >= at
    const lastLeftGesture = leftGestureAge
    leftGestureAge += dt
    const leftCrossed = (at: number) =>
      lastLeftGesture < at && leftGestureAge >= at
    const finishUncap = (side: 'right' | 'left') => {
      if (!beerHandOf(side)) return
      beerOf(side).opened = true
      // In double-fisting the left bottle is its own mesh with its own cap.
      const capMesh =
        side === 'left' && holding === 'beer'
          ? current.gear.leftBeerBottle.cap
          : cap
      const mesh = capMesh.clone('popped cap', null)
      mesh.parent = null
      mesh.position.copyFrom(capMesh.getAbsolutePosition())
      capMesh.setEnabled(false)
      dropped.push({
        mesh,
        velocity: cam.getDirection(new V(-0.88, 1.96, 1.43)),
        spin: 22,
        rest: false,
        debris: 6,
      })
      announce('Pop! · Hold LMB / E to drink')
    }
    const finishBite = () => {
      if (!meal) return
      s.bite(meal, c)
      displayFood()
      announce(
        rules(c).hunger && meal.state !== 'Ready'
          ? 'Food poisoning · ' + meal.state
          : meal.bites
            ? meal.bites + ' bites left'
            : 'Last bite!',
      )
    }
    if (gesture === 'uncap' && crossed(0.35)) finishUncap('right')
    if (gesture === 'bite' && meal && crossed(0.54)) finishBite()
    if (leftGesture === 'uncap' && leftCrossed(0.35)) finishUncap('left')
    if (leftGesture === 'bite' && meal && leftCrossed(0.54)) finishBite()
    if (gestureAge >= 1.12 && meal?.bites === 0 && holding === meal.kind)
      clearRightOnly()
    if (leftGestureAge >= 1.12 && meal?.bites === 0 && offhand === meal.kind)
      clearOffhandOnly()
    age += dt
    leftAge += dt
    handTime += dt
    walking += ((moving ? 1 : 0) - walking) * (1 - Math.exp(-dt * 12))
    if (c.motion) cam.position.y += walking * Math.sin(handTime * 13.66) * 0.018
    if (match && age > 1.32) match = false
    const water = holding === 'water'
    props.ladle.setEnabled(!water)
    if (wipe) {
      const f = clamp(gestureAge / 0.7)
      const point = wipe.add(
        new V((smooth(f) - 0.5) * 0.99, 0.162 * Math.sin(f * Math.PI), 0),
      )
      glass.stroke(
        point,
        holding === 'towel' ? BRUSH.gestureTowel : BRUSH.gesture,
        0.016,
      )
      strokePoint = point
      strokeAt = s.time
      if (f >= 1) {
        glass.end()
        wipe = undefined
      }
    }
    const touching = !!strokePoint && s.time - strokeAt < 0.15
    const paddling = s.swimming && !holding && moving
    const snapFollow = smoking.throwSnapAnim > 0.01 && !holding
    const enabled = !!holding || match || touching || paddling || snapFollow
    const leftEnabled = !!offhand || holding === 'round' || holding === 'basket' || holding === 'pot'
    armSleeve.setEnabled(enabled)
    grip.setEnabled(enabled)
    leftSleeve.setEnabled(leftEnabled)
    leftGrip.setEnabled(leftEnabled)
    if (!enabled && !leftEnabled) return
    bowl.setEnabled(water)
    surface.setEnabled(water)
    bundle.forEach((piece, i) => {
      piece.setEnabled(holding === 'log' && i < s.carried)
      const scale = s.carriedPiece(i).kindling ? 0.7 : 1
      piece.scaling.set(scale, scale, 1)
    })
    stick.setEnabled(match)
    const yaw = cam.rotation.y,
      delta = clamp(yaw - lastYaw, -0.25, 0.25)
    lastYaw = yaw
    tiltSpeed += delta * 1.64
    for (let left = dt; left > 0; left -= 0.01) {
      const step = Math.min(left, 0.01)
      tiltSpeed -= (tilt * 64 + tiltSpeed * 4.8) * step
      tilt += tiltSpeed * step
    }
    const bob = c.motion ? walking * 0.022 * Math.sin(handTime * 13.66) : 0
    const strike = match ? Math.sin(smooth(age / 1.3) * Math.PI) : 0
    // Oil: reach over the bucket, tip the bottle forward and let drops fall.
    pour = 0
    if (dosing >= 0 && held) {
      dosing += dt
      pour = smooth(dosing / 0.5) * (1 - smooth((dosing - 1.9) / 0.5))
      const bottle = current.bottles.find((b) => b.id === held)!
      const tip = bottle.tip.getAbsolutePosition()
      const room = dimensions(c), { bx, bz } = room
      // Steer the dropper over the middle of the bucket.
      const at = potSpot(room, s.pot.location)
      const err = (dosePot ? new V(at.x, at.y + 0.31, at.z) : new V(bx, waterLevel() + 0.2, bz)).subtract(tip)
      const local = V.TransformNormal(
        err,
        cam.getWorldMatrix().clone().invert(),
      )
      reach.addInPlace(local.scale(Math.min(1, dt * 7) * pour))
      if (reach.length() > 1.5) reach.normalize().scaleInPlace(1.5)
      const times = [0.85, 1.12, 1.4]
      if (released < DROPS && dosing > times[released] && pour > 0.8) {
        drops.push({
          pos: tip.clone(),
          vel: new V(
            (Math.random() - 0.5) * 0.06,
            -0.12,
            (Math.random() - 0.5) * 0.06,
          ),
          id: held,
          color: ingredient(held)!.color,
        })
        released++
        tiltSpeed += 0.6
      }
      if (dosing > 2.45) {
        dosing = -1
        const blend = describe(dosePot ? s.pot.mix : s.bucketMix, true)
        if (blend) announce((dosePot ? 'Snow bucket · ' : 'Bucket · ') + blend)
      }
    } else reach.scaleInPlace(Math.exp(-dt * 5))
    grip.position.set(
      0.182 + 0.027 * Math.sin(handTime * 6.83) * walking - 0.26 * strike,
      -0.23 - 0.26 * (1 - smooth(age / 0.47)) + bob + 0.07 * strike,
      0.437 + 0.245 * strike,
    )
    grip.position.addInPlace(reach)
    grip.rotation.set(
      0.085 + bob * 2 + 1.35 * pour,
      -0.05,
      -tilt * 0.46 + 0.04 * Math.sin(dosing * 9) * pour,
    )
    const pulse = Math.sin(Math.PI * smooth(gestureAge / 1.12))
    if (holding === 'snowball') {
      const scoop = 1 - smooth(age / 0.52)
      grip.position.set(0.18 - 0.11 * scoop, -0.21 + bob - 0.12 * scoop, 0.44 + 0.32 * scoop)
      grip.rotation.set(-0.15, 0, 0.42 + 0.4 * scoop)
    } else if (holding === 'basket' || holding === 'pot') {
      const scoop = holding === 'pot' ? carrier.kick : 0
      grip.position.set(holding === 'pot' ? 0.175 : 0.253, -0.215 + bob - 0.044 * scoop, 0.59 + scoop * 0.16)
      grip.rotation.set(holding === 'pot' ? -0.22 - scoop * 0.25 : -0.06, 0, -tilt * 0.22)
    } else if (holding === 'axe') {
      const { lift, hit, shake } = chop.axePose()
      grip.position.addInPlaceFromFloats(
        -0.14 * hit + shake * 0.4,
        0.29 * lift - 0.11 * hit,
        0.21 * hit,
      )
      grip.rotation.x += 0.43 - 1.25 * lift + 1.18 * hit
      grip.rotation.z += shake * 2
    } else if (holding === 'round') {
      grip.position.set((chop.inHand?.length ?? 0.4) / 2, -0.29, 0.54)
      grip.rotation.set(0.08, -0.35, -0.62)
    } else if (meal && holding === meal.kind) {
      grip.position.addInPlaceFromFloats(
        0.079 + (0.049 * meal.bites - 0.239) * pulse,
        0.085 + 0.071 * pulse,
        -0.205 * pulse,
      )
      grip.rotation.z = -0.335 + 0.246 * pulse
      grip.rotation.y = -0.23 - 0.27 * pulse
      grip.rotation.x += 0.1 * Math.sin(gestureAge * 33) * pulse
    } else if (gear()) {
      if (holding === 'beer' && gesture === 'uncap' && gestureAge < 1.12) {
        const kick = Math.exp(-Math.abs(gestureAge - 0.35) * 19)
        grip.position.addInPlaceFromFloats(
          -0.037 * pulse,
          0.077 * pulse - 0.065 * kick,
          0,
        )
        grip.rotation.z += 0.18 * pulse - 0.32 * kick
      } else if (holding === 'cigarette') {
        const inh = smooth(smoking.inhalePose)
        const exh = smooth(smoking.exhalePose)
        const lightPop =
          smoking.lightAge < 0.45
            ? Math.sin(smooth(smoking.lightAge / 0.45) * Math.PI)
            : 0
        const ashFlick =
          smoking.flickAshAnim > 0
            ? Math.sin(smoking.flickAshAnim * Math.PI * 2) * smoking.flickAshAnim
            : 0
        const ringPop =
          smoking.ringAnim > 0
            ? Math.sin(smoking.ringAnim * Math.PI)
            : 0
        const charge = smoking.throwCharge >= 0 ? smooth(smoking.throwCharge) : 0
        const cough = smoking.coughPulse
        const swayX = 0.008 * Math.sin(handTime * 1.7)
        const swayY = 0.006 * Math.cos(handTime * 1.35)
        const drawTremor = inh > 0.65 ? 0.0018 * Math.sin(handTime * 31) : 0
        const chargeTremor =
          charge > 0.6 ? 0.003 * Math.sin(handTime * 44) * charge : 0
        grip.position.addInPlaceFromFloats(
          0.025 +
            swayX -
            0.105 * inh +
            0.032 * exh +
            0.018 * ashFlick -
            0.04 * charge +
            0.035 * cough * Math.sin(handTime * 27) +
            drawTremor +
            chargeTremor,
          0.045 +
            swayY +
            0.068 * inh -
            0.032 * exh +
            0.038 * lightPop -
            0.026 * Math.abs(ashFlick) +
            0.018 * ringPop +
            0.075 * charge -
            0.078 * cough,
          -0.01 -
            0.175 * inh +
            0.035 * exh +
            0.022 * ringPop -
            0.095 * charge -
            0.04 * cough,
        )
        grip.rotation.x +=
          -0.06 +
          0.11 * inh -
          0.14 * exh -
          0.18 * lightPop +
          0.32 * ashFlick -
          0.55 * charge -
          0.36 * cough
        grip.rotation.y += 0.14 + 0.12 * inh - 0.12 * exh + 0.25 * charge
        grip.rotation.z +=
          -0.12 -
          0.16 * inh +
          0.16 * exh +
          0.38 * ashFlick +
          0.28 * charge +
          0.24 * cough
      } else if (holding === 'beer') {
        const dp = smooth(drinkHand === 'right' ? beerPose : 0)
        const sp = smooth(beerSpillPose)
        const glugBob =
          activelyDrinking && dp > 0.4 ? Math.sin(handTime * 19) * 0.012 * dp : 0
        const drunkSway =
          smooth((s.alcohol - 0.25) / 0.75) *
          (1 - dp * 0.7) *
          (c.motion ? c.fxSway : 0)
        const extraTilt = (1 - rightBeer.level) * 0.44
        // Pouring: reach forward and tip the neck down, wobbling slightly as it glugs out.
        const pourWobble = sp > 0.5 ? Math.sin(handTime * 23) * 0.025 * sp : 0
        grip.position.addInPlaceFromFloats(
          -0.132 * dp - 0.04 * sp + Math.sin(handTime * 1.7) * 0.012 * drunkSway,
          0.056 + 0.088 * dp + 0.05 * sp + glugBob + Math.cos(handTime * 1.3) * 0.008 * drunkSway,
          -0.184 * dp + 0.11 * sp,
        )
        grip.rotation.x -= (1.58 + extraTilt) * dp + glugBob * 2.2
        grip.rotation.x += (1.75 + extraTilt * 0.6) * sp + pourWobble
        grip.rotation.z += Math.sin(handTime * 1.5) * 0.04 * drunkSway - 0.22 * sp
      } else if (holding === 'extinguisher') {
        const jitter = extinguishing ? 1 : 0
        grip.position.addInPlaceFromFloats(
          0.035 + (Math.random() - 0.5) * 0.008 * jitter,
          -0.065 + (Math.random() - 0.5) * 0.008 * jitter,
          0.11 - 0.025 * jitter,
        )
        grip.rotation.x += 0.12 - 0.06 * jitter
        grip.rotation.z += -0.1
        const prop = gear()!.mesh
        prop.rotation.set(0.08, 0.12, -0.05)
      } else {
        const towel = holding === 'towel'
        const fanning = towel || holding === 'fan'
        const power = fanning ? air.power : pulse
        const phase = fanning ? air.phase : gestureAge * 14
        const swing = Math.sin(phase), lift = Math.cos(phase)
        const spin = fanning ? air.spin : 0
        const wave = power * (1 - spin)
        grip.position.addInPlaceFromFloats(
          (towel ? 0.043 : 0.082) - 0.115 * power +
            0.087 * (wave * swing + power * spin * lift),
          (towel ? 0.104 : 0.009) + 0.097 * power +
            0.076 * (power * spin * swing + wave * Math.sin(phase * 2 - 0.7)),
          0.1 + 0.076 * power - 0.068 * wave * lift,
        )
        grip.rotation.z = clamp(-tilt * 0.27, -0.29, 0.29) + power * 0.31 * swing
        grip.rotation.x += 0.17 + 0.24 * power * Math.sin(phase - 0.8)
        grip.rotation.y += 0.22 * wave * lift
        if (towel) {
          gear()!.mesh.rotation.z = air.turn
        } else {
          const prop = gear()!.mesh
          prop.rotation.z = -0.31 + (fanning ? air.turn : 0) + 0.76 * wave * Math.sin(phase - 0.42)
          prop.rotation.x = 0.19 + 0.55 * wave * Math.sin(phase - 1.1)
        }
      }
    } else if (s.carried) {
      grip.position.addInPlaceFromFloats(0.018, -0.015, 0.104)
    } else if (snapFollow) {
      // Crisp follow-through wrist flick right after snapping a cigarette far!
      const f = smooth(smoking.throwSnapAnim)
      const kick = Math.sin(f * Math.PI)
      grip.position.addInPlaceFromFloats(
        -0.05 * kick,
        0.04 + 0.08 * kick,
        0.19 * kick,
      )
      grip.rotation.x += 0.68 * kick
      grip.rotation.z -= 0.35 * kick
    }
    if (paddling) {
      const phase = handTime * 4.6
      grip.position.set(
        0.16 + 0.16 * Math.cos(phase),
        -0.196 + 0.069 * Math.sin(phase),
        0.34 + 0.31 * (0.5 + 0.5 * Math.sin(phase)),
      )
      grip.rotation.set(-0.31, -0.27 * Math.sin(phase), 0.72)
    }
    if (touching && strokePoint) {
      const local = V.TransformCoordinates(strokePoint, cam.getViewMatrix())
      const factor = 0.57 / Math.max(0.26, local.z)
      grip.position.set(
        local.x * factor + 0.032,
        local.y * factor - 0.064,
        0.57,
      )
      grip.rotation.set(0.05, 0.16, -0.28)
    }
    if (holding === 'towel' && dryPose > 0.001) {
      // Draw the cloth across the chest and up each shoulder in turn.
      const sweep = Math.sin(dryTime * 5.9)
      const lift = Math.sin(dryTime * 11.8 - 0.6)
      const pose = new V(0.103 + 0.126 * sweep, -0.122 + 0.056 * lift, 0.35 + 0.026 * lift)
      V.LerpToRef(grip.position, pose, dryPose, grip.position)
      grip.rotation.scaleInPlace(1 - dryPose)
      grip.rotation.z += dryPose * (0.32 * sweep - 0.42)
    }
    if (holding === 'towel' && contact > 0.001 && !touching) {
      V.LerpToRef(grip.position, padPoint, contact, grip.position)
      grip.rotation.scaleInPlace(1 - contact)
      grip.rotation.addInPlaceFromFloats(
        (Math.PI / 2 - cam.rotation.x) * contact, 0, (0.12 + dragLag * 3) * contact,
      )
    }
    if (holding === 'towel')
      current.gear.cloth?.drape(
        dt,
        air.power,
        air.phase,
        air.spin,
        tilt + bob * 7,
        touching,
        touching ? 0 : contact,
        dragLag - (scrub?.offset ?? 0),
        dryPose,
        dryTime,
      )
    anchorSleeve()
    if (leftEnabled) {
      const leftPulse = Math.sin(Math.PI * smooth(leftGestureAge / 1.12))
      leftGrip.position.set(
        -0.182 - 0.027 * Math.sin(handTime * 6.83) * walking,
        -0.23 - 0.26 * (1 - smooth(leftAge / 0.47)) + bob,
        0.437,
      )
      leftGrip.rotation.set(0.085 + bob * 2, 0.05, -tilt * 0.46)
      if (holding === 'basket' || holding === 'pot') {
        leftGrip.position.set(-grip.position.x, grip.position.y, grip.position.z)
        leftGrip.rotation.copyFrom(grip.rotation)
      } else if (holding === 'round') {
        leftGrip.position.set(-grip.position.x, -0.31, 0.54)
        leftGrip.rotation.set(0.08, 0.35, 0.62)
      } else if (meal && offhand === meal.kind) {
        leftGrip.position.addInPlaceFromFloats(
          -0.079 - (0.049 * meal.bites - 0.239) * leftPulse,
          0.085 + 0.071 * leftPulse,
          -0.205 * leftPulse,
        )
        leftGrip.rotation.z = 0.335 - 0.246 * leftPulse
        leftGrip.rotation.y = 0.23 + 0.27 * leftPulse
        leftGrip.rotation.x += 0.1 * Math.sin(leftGestureAge * 33) * leftPulse
      } else if (offhand === 'beer') {
        if (leftGesture === 'uncap' && leftGestureAge < 1.12) {
          const kick = Math.exp(-Math.abs(leftGestureAge - 0.35) * 19)
          leftGrip.position.addInPlaceFromFloats(
            0.037 * leftPulse,
            0.077 * leftPulse - 0.065 * kick,
            0,
          )
          leftGrip.rotation.z -= 0.18 * leftPulse - 0.32 * kick
        } else {
          const dp = smooth(drinkHand === 'left' ? beerPose : 0)
          const glugBob =
            activelyDrinking && dp > 0.4 ? Math.sin(handTime * 19) * 0.012 * dp : 0
          const drunkSway =
          smooth((s.alcohol - 0.25) / 0.75) *
          (1 - dp * 0.7) *
          (c.motion ? c.fxSway : 0)
          const extraTilt = (1 - leftBeer.level) * 0.44
          leftGrip.position.addInPlaceFromFloats(
            0.132 * dp + Math.cos(handTime * 1.6) * 0.012 * drunkSway,
            0.056 + 0.088 * dp + glugBob + Math.sin(handTime * 1.2) * 0.008 * drunkSway,
            -0.184 * dp,
          )
          leftGrip.rotation.x -= (1.58 + extraTilt) * dp + glugBob * 2.2
          leftGrip.rotation.z -= Math.cos(handTime * 1.4) * 0.04 * drunkSway
        }
      }
      anchorLeftSleeve()
    }
    if (holding === 'cigarette') {
      const tipWorld = getCigaretteTipWorld()
      effects.emberTip =
        smoking.lit && smoking.cherry > 0.08
          ? { pos: tipWorld, heat: smoking.cherry }
          : null
      if (smokeEv.lit) {
        effects.emitSparks(tipWorld, 9, 1.15, 0)
      }
      if (smokeEv.crackle > 0 && Math.random() < 0.3) {
        effects.emitSparks(tipWorld, 1, 0.55, 0)
      }
      if (smokeEv.ashDrop > 0) {
        effects.emitSparks(
          tipWorld,
          Math.max(4, Math.round(smokeEv.ashDrop * 10)),
          0.52,
          0.72,
        )
      }
      if (smokeEv.tipWisp && smoking.lit) {
        s.addSmoke(0.018, c)
        effects.emitSmokePuff(
          tipWorld,
          new V(
            (Math.random() - 0.5) * 0.04,
            0.14 + Math.random() * 0.06,
            (Math.random() - 0.5) * 0.04,
          ),
          0.0075,
          0.082,
          1.75,
          0.22,
          0.31,
        )
      }
    }
    surface.position.set(-0.165, 0.111 + (0.009 * s.loaded) / 350, 0.392)
    surface.rotation.set(-0.34 + bob * 2.7, 0, clamp(tilt * 1.4, -0.17, 0.17))
    if (water) {
      pourMode.pose(handTime, dt)
      anchorSleeve()
    }
  }
  let atDoor = false
  function prompt() {
    atDoor = false
    if (s.paused) return 'Paused'
    if (drying) return 'Drying off…'
    if (scrub) return 'Scrubbing · sweep side to side'
    if (placement?.spot) return placement.valid
      ? 'Aim to place · Release G to set down · Esc cancels'
      : 'Choose a clear spot · Esc cancels'
    if (s.incapacitated) return 'Recovering…'
    if (dosing >= 0) return 'Dripping ' + ingredient(oil())?.name + ' oil'
    if ((recent() && !s.transfer) || match) return ''
    if (pourMode.active)
      return !s.loaded
        ? 'Ladle empty'
        : pourMode.flowing
          ? 'Pouring · ' + Math.round(s.loaded) + ' ml left · Scroll for speed'
          : 'Move to steer · Scroll height & speed · Release to stop'
    const hit = target()
    atDoor = holding !== 'pot' && holding !== 'snowball' && (hit?.go === quickDoor || hit?.go === closeDoor)
    return (
      hit?.text ||
      (holding === 'log'
        ? 'Aim at the firebox'
        : holding === 'water'
          ? 'Aim at the stones'
          : oil()
            ? 'Aim at the bucket'
            : holding === 'axe'
              ? chop.billet ? 'Aim at the round · Q to put away' : 'Take a round or half · Q to gather wood'
              : holding === 'round'
                ? 'Set it on the chopping block'
                : holding === 'extinguisher'
                  ? 'Hold LMB to spray foam · Q return'
              : s.outdoors
                ? 'Walk to the creek, tub or block'
                : 'Look at an object')
    )
  }
  /** List interactive props & stations for Radar / Sense mode HUD projection. */
  function radarInteractables() {
    const { w, rear, door, porchTowels, sx, sz, bx, bz } = dimensions(c)
    const land = yard(c.level)
    const out: {
      x: number
      y: number
      z: number
      label: string
      kind: 'clean' | 'safety' | 'station' | 'item'
      urgent?: boolean
    }[] = []
    if (!s.outdoors) {
      out.push({ x: sx, y: 0.95, z: sz, label: s.lit ? 'Stove (lit)' : 'Stove', kind: 'station' })
      out.push({ x: bx, y: 0.72, z: bz, label: 'Bucket & Ladle', kind: 'clean' })
      out.push({ x: bx + 0.19, y: 1.23, z: bz + 0.05, label: 'Water Tap', kind: 'clean' })
      if (c.towels) out.push({ x: -w + 0.4, y: 0.96, z: 0.14, label: 'Towels', kind: 'clean' })
      const extItem = props?.gear.items.find((i) => i.key === 'extinguisher')
      if (extItem && holding !== 'extinguisher') {
        out.push({
          x: extItem.home.x,
          y: extItem.home.y,
          z: extItem.home.z,
          label: 'Fire Extinguisher',
          kind: 'safety',
          urgent: s.fire > 0.12,
        })
      }
      out.push({ x: w - 0.46, y: 0.55, z: rear + 0.55, label: 'Wood Rack', kind: 'station' })
      out.push({ x: door, y: 1.15, z: rear + 0.06, label: 'Exit Door', kind: 'safety', urgent: s.bodyHeat > 0.88 || s.fire > 0.45 })
      const sh = shelfSpot(c)
      out.push({ x: sh.x, y: sh.y + 0.08, z: sh.z, label: 'Aroma Oils', kind: 'item' })
      if (c.speaker) {
        const sp = speakerSpot(c)
        out.push({ x: sp.x, y: sp.y + 0.06, z: sp.z, label: 'Speaker', kind: 'item' })
      }
      if (props?.gear.beerIndoor) {
        const bp = props.gear.beerIndoor
        out.push({ x: bp.x, y: bp.y, z: bp.z, label: 'Beer', kind: 'item' })
      }
      for (const item of props?.gear.items ?? []) {
        if (['fan', 'whisk', 'hat'].includes(item.key) && holding !== item.key) {
          out.push({ x: item.home.x, y: item.home.y + 0.12, z: item.home.z, label: names[item.key], kind: 'item' })
        }
      }
    } else {
      if (c.towels) out.push({ ...porchTowels, label: 'Porch Towels', kind: 'clean' })
      if (holding !== 'basket') out.push({ ...basketSpot(c), label: 'Wood Basket', kind: 'item' })
      out.push({ x: door, y: 1.15, z: rear - 0.15, label: 'Sauna Door', kind: 'station' })
      out.push({ x: land.tub.x, y: 0.85, z: land.tub.z, label: 'Hot Tub', kind: 'station' })
      out.push({ x: land.stump.x, y: 0.65, z: land.stump.z, label: 'Chopping Block', kind: 'station' })
      out.push({ x: land.table.x, y: 0.96, z: land.table.z, label: 'Food & Drinks', kind: 'item' })
      out.push({ x: 0, y: waterline + 0.15, z: land.creek + 0.8, label: 'Cold Creek', kind: 'safety' })
    }
    if (s.pot.location !== 'held' && s.outdoors === (s.pot.location === 'porch')) {
      out.push({ ...potSpot(dimensions(c), s.pot.location), label: 'Snow Bucket', kind: 'item' })
    }
    return out
  }
  return {
    target,
    carrier,
    beginSnow: () => active && !s.paused && !s.incapacitated && cover >= 0.15 && carrier.begin(),
    prompt,
    use,
    alternate,
    altLabel,
    draw,
    canWipeAt,
    applyCough,
    holdDry,
    get drying() { return drying },
    holdAir,
    cancelAir: () => air.reset(),
    endClean,
    get scrubProgress() {
      return cleanGlow > 0 ? 1 : scrub?.progress || 0
    },
    canClean,
    clean,
    sprayExtinguisher,
    setExtinguishing(on: boolean) {
      extinguishing = on && holding === 'extinguisher' && s.extinguisherCharge > 0.005
    },
    get extinguishing() {
      return extinguishing
    },
    radarInteractables,
    get prep() {
      return prep
    },
    get logs() {
      return s.carried
    },
    /** Wind-up charge 0..1.25, or -1 when not winding up (legacy consumers). */
    get swing() {
      return chop.charge
    },
    chop,
    /** LMB/E hold on the block: true when the press was taken by the axe. */
    chopHold(down: boolean) {
      if (!active) return false
      return chop.hold(down)
    },
    chopWiggle(dx: number, dy = 0, leverage = false) {
      chop.noteLook(dx, dy)
      chop.feedWiggle(dx, leverage)
    },
    chopLook() {
      return chop.lookScale()
    },
    get chopKick() {
      return chop.kick
    },
    toss,
    putBeerDown,
    beginPlacement,
    finishPlacement,
    cancelPlacement,
    get placingBeer() { return !!placement },
    get placingPreview() { return !!placement?.spot },
    get placingValid() { return !!placement?.valid },
    beerDrink,
    beerQuickDrink,
    offhandLabel,
    useOffhand,
    hasBeer,
    startThrow,
    releaseThrow,
    smokeInhale,
    smokeExhale,
    smokeRing,
    smokeFlickAsh,
    aimingWorld,
    aimingClosedDoor,
    toggleAimedDoor,
    get atDoor() { return atDoor },
    get towelSoil() { return towelSoil },
    quickDoor,
    openDoor,
    get doorPass() {
      return doorPass
    },
    clearDoorPass() {
      doorPass = undefined
    },
    smokeState,
    leaveTub,
    beerSpill,
    canSpill,
    beerState() {
      const primary = beerOf(holding === 'beer' ? 'right' : 'left')
      return {
        active: hasBeer(),
        fill: beerFill,
        level: primary.level,
        opened: primary.opened,
        count: (holding === 'beer' ? 1 : 0) + (offhand === 'beer' ? 1 : 0),
        leftLevel: holding === 'beer' && offhand === 'beer' ? leftBeer.level : -1,
        spilling: beerSpilling,
        drinking:
          hasBeer() &&
          primary.opened &&
          primary.level > 0.004 &&
          (beerDrinkHeld || beerQuickSip > 0),
        pose: beerPose,
        sloshX: beerSloshX,
        sloshZ: beerSloshZ,
        foam: beerFoam,
        side: holding === 'beer' ? 'right' : offhand === 'beer' ? 'left' : '',
      }
    },
    update,
    wire,
    reset,
    setMode,
    adjust,
    pourMode,
    drops,
    get active() {
      return active
    },
    get holding() {
      return holding
    },
    get offhand() {
      return offhand
    },
  }
}
