import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Material } from '@babylonjs/core/Materials/material'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Batch, V, Surface as S } from './geometry'
import {
  dimensions,
  clamp,
  smooth,
  type Config,
  type Sauna,
  type Action,
} from './model'
import type { Sound } from './audio'
import { ventSpot, shelfSpot } from './room'
import { ingredient, describe, type RGB } from './infusions'
import type { Glass } from './glass'
import { names } from './gear'
import { yard, ground, waterline } from './levels'
import type { furnish } from './room'
import { DROPS, splitImpact } from './model'

export type Drop = { pos: V; vel: V; id: string; color: RGB }
const STEPS = [0, 0.25, 0.5, 0.75, 1]
const nextStep = (v: number) => STEPS.find((x) => x > v + 0.01) ?? 0
const pct = (v: number) => Math.round(v * 100) + '%'

function rig(m: Material, cam: FreeCamera) {
  const grip = new TransformNode('grip', m.getScene())
  grip.parent = cam
  const hand = new Batch(),
    skin = S.Skin
  hand.rod(
    new V(0.224, -0.255, -0.38),
    new V(0.053, -0.048, -0.04),
    0.079,
    S.Fabric,
    0.36,
    0.056,
  )
  hand.rod(
    new V(0.084, -0.085, -0.102),
    new V(0.056, -0.054, -0.057),
    0.061,
    S.Fabric,
    0.56,
    0.056,
  )
  hand.rod(
    new V(0.063, -0.059, -0.07),
    new V(0.022, -0.007, 0.003),
    0.047,
    skin,
    0.84,
    0.042,
  )
  hand.oval(0.021, -0.014, 0.002, 0.048, 0.045, 0.065, skin, 1, 0, 0.4)
  for (let i = 0; i < 4; i++) {
    const z = 0.037 - 0.024 * i,
      r = 0.0126 - i * 0.00066
    const a = new V(0.002, -0.033, z),
      b = new V(-0.026, -0.019, z),
      c = new V(-0.031, 0.008 - i * 0.002, z + 0.002)
    hand.rod(a, b, r, skin, 0.93, r)
    hand.oval(b.x, b.y, b.z, r, r, r, skin, 0.94)
    hand.rod(b, c, r, skin, 0.94, r * 0.86)
    hand.oval(c.x, c.y, c.z, r * 0.87, r * 0.87, r * 0.87, skin)
  }
  hand.rod(
    new V(0.035, 0.005, -0.047),
    new V(0.018, 0.034, 0.002),
    0.021,
    skin,
    1,
    0.016,
  )
  hand.rod(
    new V(0.018, 0.034, 0.002),
    new V(-0.012, 0.03, 0.021),
    0.016,
    skin,
    0.99,
    0.014,
  )
  hand.oval(-0.012, 0.03, 0.021, 0.014, 0.014, 0.014, skin)
  const arm = hand.build('right hand', m)
  arm.parent = grip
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
  return { grip, bowl, surface, log, bundle, stick }
}
type Dropped = { mesh: Mesh; velocity: V; spin: number; rest: boolean }
export function createHands(
  cam: FreeCamera,
  m: Material,
  s: Sauna,
  c: Config,
  sound: Sound,
  glass: Glass,
) {
  const { grip, bowl, surface, log, bundle, stick } = rig(m, cam)
  let wipe: V | undefined,
    strokeAt = -1,
    strokePoint: V | undefined
  const dropped: Dropped[] = []
  const drops: Drop[] = []
  const reach = new V(0, 0, 0)
  let dosing = -1,
    released = 0,
    pour = 0
  let holding = '',
    active = false,
    age = 10,
    handTime = 0,
    lastYaw = 0,
    tilt = 0,
    tiltSpeed = 0,
    walking = 0,
    lastTransfer = 0,
    swing = -1,
    strikeAge = 5,
    roundReady = true,
    impact: (() => void) | undefined,
    gesture = '',
    gestureAge = 10,
    servings = 0,
    tubExit = V.Zero(),
    match = false
  let announce = (msg: string) => {},
    sit = (index: number) => {},
    getSeat = () => -1
  const gear = () => props?.gear.items.find((i) => i.key === holding)
  const recent = () =>
    s.pourAge < 2.2 || s.woodAge < 1.04 || s.refillAge < 1.5 || dosing >= 0
  const oil = () => (holding.startsWith('oil:') ? holding.slice(4) : '')
  const waterLevel = () => 0.49 + (0.238 * s.water) / 2000
  function wire(msg: typeof announce, seat: typeof sit, which: typeof getSeat) {
    announce = msg
    sit = seat
    getSeat = which
  }
  function release() {
    s.unscoop()
    holding = ''
    swing = -1
    gesture = ''
    gestureAge = 10
    match = false
    dosing = -1
    grip.setEnabled(false)
  }
  function reset() {
    release()
    wipe = undefined
    strokePoint = undefined
    glass.clear()
    roundReady = true
    strikeAge = 5
    impact = undefined
    drops.length = 0
    reach.setAll(0)
    dropped.splice(0).forEach((o) => o.mesh.dispose())
    active = false
    if (s.carried) holding = 'log'
  }
  function setMode(on: boolean) {
    active = on
    lastYaw = cam.rotation.y
    if (!on && holding !== 'log') release()
    if (!on) {
      grip.setEnabled(false)
      glass.end()
      wipe = strokePoint = undefined
    }
  }
  function command(name: Action) {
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
    if (!s.carried) holding = ''
  }
  function pickup(item: string) {
    const adding = holding === 'log' && item === 'log'
    if (item === 'log') {
      if (s.carried >= 4) return announce('Arms full · four logs')
      s.carried++
    }
    if (item === 'beer') servings = 4
    if (item === 'cigarette') servings = 6
    holding = item
    match = false
    if (!adding) age = 0
    sound.burst(540, 0.29, 0.26)
  }
  function consumeLog() {
    s.carried = Math.max(0, s.carried - 1)
    if (!s.carried) holding = ''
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
  function activity(kind: string) {
    if (gestureAge < 1.12) return
    gesture = kind
    gestureAge = 0
    if (kind === 'beer' || kind === 'cigarette') {
      if (!servings) return
      servings--
      if (kind === 'beer') {
        sound.burst(1200, 0.35, 0.2, 0.26)
        for (let i = 0; i < 3; i++)
          sound.tone(261, 0.16, 0.063, 0.49 + i * 0.13, false, 0.02, 118)
        s.bodyHeat = Math.max(0, s.bodyHeat - 0.042)
      } else {
        sound.burst(1760, 0.94, 0.13)
      }
      announce(
        servings
          ? servings + (kind === 'beer' ? ' sips left' : ' pulls left')
          : 'Finished',
      )
    } else {
      const power = kind === 'spin' ? 1.5 : kind === 'whisk' ? 0.65 : 1
      s.fan(power)
      for (let i = 0; i < (kind === 'spin' ? 3 : 1); i++)
        sound.burst(kind === 'whisk' ? 2150 : 730, 0.58, 0.29, i * 0.28, 0.14)
      announce(
        kind === 'spin'
          ? 'Aufguss · rolling steam'
          : kind === 'whisk'
            ? 'Birch whisk · rustle'
            : 'Wave · moving air',
      )
    }
  }
  function loose(position: V, velocity: V, spin: number, yaw: number) {
    const mesh = log.clone('loose wood', null)
    mesh.parent = null
    mesh.setEnabled(true)
    mesh.position.copyFrom(position)
    mesh.rotation.set(0.26, yaw, 0)
    if (dropped.length >= 36) dropped.shift()!.mesh.dispose()
    dropped.push({ mesh, velocity, spin, rest: false })
  }
  function chop() {
    if (strikeAge < 0.42) return
    if (!roundReady) {
      roundReady = true
      sound.burst(350, 0.27, 0.39)
      return
    }
    if (swing < 0) {
      swing = 0
      return
    }
    const { stump } = yard(c.level)
    const p = new V(stump.x, 1.014, stump.z)
    const dir = cam.getDirection(V.Forward())
    const offset = V.Cross(dir, p.subtract(cam.position)).length()
    const hit = splitImpact(swing, offset)
    swing = -1
    strikeAge = 0
    sound.burst(310, 0.236, 0.53, 0.15)
    sound.tone(176, 0.19, 0.16, 0.15, false, 0.006, 63)
    if (
      hit < 9 ||
      V.Distance(p, cam.position) > 2.02 ||
      V.Dot(dir, p.subtract(cam.position)) < 0
    ) {
      announce(
        offset > 0.15
          ? 'Miss · aim at the centre'
          : 'Too light · strike in the gold zone',
      )
      return
    }
    const yaw = cam.rotation.y
    impact = () => {
      roundReady = false
      s.record('split')
      sound.burst(1760, 0.34, 0.56, 0.14)
      for (const sign of [-1, 1]) {
        const lateral = new V(dir.z, 0, -dir.x)
          .normalize()
          .scale(sign * (0.78 + hit * 0.027))
        loose(
          p.add(new V(sign * 0.067, -0.17, 0)),
          lateral.add(new V(0, 1.13, -0.17)),
          sign * 6,
          yaw,
        )
      }
      announce('Split · Q to put the axe back, E to gather')
    }
  }
  function leaveTub() {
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
      s.condensation < 0.025 ||
      s.transfer ||
      match ||
      recent() ||
      (holding && holding !== 'towel')
    )
      return
    return glass.aim(cam.position, dir)
  }
  function draw(dir: V) {
    const p = pane(dir)
    if (!p) {
      glass.end()
      return false
    }
    wipe = undefined
    if (s.time - strokeAt > 0.18) sound.burst(1380, 0.22, 0.11)
    strokeAt = s.time
    strokePoint = p
    glass.stroke(p, holding === 'towel' ? 0.166 : 0.032)
    return true
  }
  function target() {
    const { w, rear, door, bx, bz, sx, sz, seats } = dimensions(c)
    const eye = cam.position,
      dir = cam.getDirection(V.Forward())
    type Hit = {
      text: string
      go: () => void
      score: number
      adjust?: (sign: number) => void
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
    const { tub, stove, stump } = yard(c.level)
    const seat = getSeat()
    if (s.transfer)
      return offer(
        s.queued
          ? 'Loading · ' + (s.queued + 1) + ' in line'
          : s.carried
            ? 'Load another piece'
            : 'Loading…',
        () => {
          if (s.transfer) load(s.transfer)
        },
      )
    const panePoint = pane(dir)
    if (panePoint)
      return offer(
        holding === 'towel'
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
    if (s.bathing) return offer('Step out of the tub', leaveTub)
    if (s.swimming)
      return offer(s.diving ? 'Surface' : 'Dive under the ice water', () => {
        s.diving = !s.diving
        sound.burst(s.diving ? 320 : 1020, 0.71, 0.39)
      })
    if (swing >= 0)
      return offer(
        'Strike · ' + Math.round((splitImpact(swing, 0) / 25.43) * 100) + '%',
        chop,
      )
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
            () => hinge('doorOpen'),
            2.55,
          )
        add(
          door,
          1.22,
          rear,
          0.54,
          'Close cabin door',
          () => hinge('doorOpen'),
          2.35,
        )
      } else {
        for (const y of [0.68, 1.22, 1.77])
          add(
            door,
            y,
            rear,
            0.597,
            'Open cabin door',
            () => hinge('doorOpen'),
            2.4,
          )
      }
    }
    if (!holding || s.carried) {
      for (const body of dropped) {
        const p = body.mesh.position
        if ((p.z < rear || Math.abs(p.x) > w || p.z > 2) !== s.outdoors)
          continue
        add(
          p.x,
          p.y,
          p.z,
          0.32,
          s.carried >= 4 ? 'Arms full' : 'Pick up split wood',
          () => {
            if (s.carried >= 4) return
            body.mesh.dispose()
            dropped.splice(dropped.indexOf(body), 1)
            pickup('log')
          },
          2.24,
        )
      }
    }
    if (!holding) {
      for (const item of props?.gear.items ?? []) {
        const outside = ['axe', 'beer', 'cigarette'].includes(item.key)
        if (outside !== s.outdoors || item.key === 'towel') continue
        const p = item.home
        const hanging = item.key === 'fan' || item.key === 'whisk'
        add(
          p.x,
          p.y + (hanging ? 0.17 : 0),
          p.z,
          item.key === 'cigarette' ? 0.137 : hanging ? 0.3 : 0.209,
          item.key === 'hat'
            ? s.hat
              ? 'Hang up hat'
              : 'Wear sauna hat'
            : 'Take ' + names[item.key],
          () => {
            if (item.key === 'hat') {
              s.hat = !s.hat
              sound.burst(824, 0.45, 0.2)
              announce(s.hat ? 'Hat on · slower warming' : 'Hat off')
            } else pickup(item.key)
          },
          2.27,
        )
      }
    }
    const tool = gear()
    const fallback =
      tool && tool.key !== 'axe'
        ? offer(
            tool.key === 'beer'
              ? 'Sip beer'
              : tool.key === 'cigarette'
                ? 'Take a puff'
                : tool.key === 'whisk'
                  ? 'Whisk'
                  : 'Wave ' + names[tool.key].toLowerCase(),
            () => activity(tool.key),
          )
        : undefined
    if (seat >= 0) return fallback
    if (s.outdoors) {
      if (c.realistic && !holding)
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
      if (holding === 'axe' || !holding)
        add(
          stump.x,
          1.01,
          stump.z,
          0.48,
          !holding
            ? 'Take splitting axe'
            : roundReady
              ? 'Raise axe · aim at centre'
              : 'Set another round',
          () => {
            if (!holding) pickup('axe')
            else chop()
          },
          2.02,
        )
      if (!holding || s.carried) {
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
                ? 'Strike match · tub'
                : 'Close tub stove',
          () => {
            if (!s.tubOpen) return hinge('tubOpen')
            if (s.carried) return load('tub')
            else if (s.lightTub()) {
              match = true
              age = 0
              sound.cue('light', s)
            } else hinge('tubOpen')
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
    if ((!holding || holding === 'towel') && dir.y < -0.01) {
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
          return offer('Lay towel on ' + tier + ' seat', () => {
            s.towelSeat = i
            release()
            sound.burst(873, 0.385, 0.24)
          })
        if (!selected || selected.score > 0.66)
          selected = offer(
            'Sit · ' + tier + (i === s.towelSeat ? ' · on towel' : ''),
            () => sit(i),
          )
        break
      }
    }
    if (!holding || s.carried) {
      add(
        w - 0.465,
        0.49,
        rear + 0.556,
        0.535,
        c.realistic && !s.rack
          ? 'Empty rack · split wood outside'
          : s.carried >= 4
            ? 'Arms full · aim at stove'
            : 'Take split wood',
        () => {
          if (!s.takeWood(c))
            return announce(
              s.carried === 4 ? 'Arms full' : 'Split wood outside',
            )
          if (!holding) {
            age = 0
            holding = 'log'
          }
          sound.burst(540, 0.29, 0.26)
        },
      )
      add(
        sx,
        0.54,
        sz - 0.41,
        0.46,
        !s.hatchOpen
          ? 'Open firebox door'
          : s.carried
            ? 'Load the firebox'
            : !s.lit && s.fuel
              ? 'Strike a match'
              : 'Close firebox door',
        () => {
          if (!s.hatchOpen) return hinge('hatchOpen')
          if (s.carried) return load('sauna')
          if (!s.lit && s.fuel) return command('light')
          hinge('hatchOpen')
        },
        2.16,
      )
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
    const bottle = oil()
    if (bottle) {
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
      add(
        sx,
        1.09,
        sz,
        0.59,
        'Pour ' + s.loaded + ' ml',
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
              Math.min(c.dose, s.water) +
              ' ml' +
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
      )
      add(bx + 0.186, 1.23, bz + 0.051, 0.246, 'Refill bucket', () =>
        command('refill'),
      )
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
            (i === s.towelSeat ? ' · on towel' : ''),
          () => sit(i),
        ),
      )
    }
    return fallback && (!selected || selected.score > 0.77)
      ? fallback
      : selected
  }
  function altLabel() {
    if (s.swimming || s.transfer) return ''
    if (!holding && s.towelSeat >= 0) {
      const q = dimensions(c).seats[s.towelSeat]
      const d = new V(q.x, q.height, q.z).subtract(cam.position)
      const dir = cam.getDirection(V.Forward())
      if (
        d.length() < 2.25 &&
        V.Dot(dir, d) > 0 &&
        V.Cross(dir, d).length() < 0.39
      )
        return 'Lift towel'
    }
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
  function alternate() {
    if (!active || s.paused || s.incapacitated || recent() || match) return
    const action = altLabel()
    if (!action) return
    if (action === 'Lift towel') {
      s.towelSeat = -1
      pickup('towel')
      return
    }
    if (action === 'Return wood to rack') {
      const count = s.returnWood()
      if (!s.carried) holding = ''
      sound.burst(325, 0.28, 0.41)
      announce(count ? 'Stacked ' + count + ' on rack' : 'Rack full')
    } else if (holding === 'towel') activity('spin')
    else hinge(s.outdoors ? 'tubOpen' : 'hatchOpen')
  }
  function use() {
    if (
      !active ||
      s.paused ||
      s.incapacitated ||
      (recent() && !s.transfer) ||
      match
    )
      return
    const hit = target()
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
  function adjust(sign: number) {
    if (!active || s.paused || s.incapacitated || !sign) return false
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
  function startDose() {
    dosing = 0
    released = 0
    sound.tone(2600, 0.05, 0.02, 0, false, 0.002, 2200)
  }
  function drip(dt: number) {
    if (!drops.length) return
    const { bx, bz } = dimensions(c),
      level = waterLevel()
    for (const d of drops.slice()) {
      d.vel.y -= 9.81 * dt
      d.pos.addInPlace(d.vel.scale(dt))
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
  function toss() {
    if (s.paused || s.transfer || s.incapacitated || !holding || wipe) return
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
    )
    consumeLog()
    sound.burst(430, 0.163, 0.16)
  }
  function physics(dt: number) {
    if (!dropped.length) return
    const { w, rear, door, southLength, sx, sz, bx, bz } = dimensions(c)
    const land = yard(c.level)
    for (const body of dropped.slice()) {
      if (body.rest) continue
      const p = body.mesh.position,
        v = body.velocity
      v.y -= 9.81 * dt
      p.addInPlace(v.scale(dt))
      if (
        Math.abs(p.x - sx) < 0.31 &&
        Math.abs(p.y - 0.52) < 0.24 &&
        Math.abs(p.z - sz + 0.476) < 0.15 &&
        s.hatchOpen &&
        s.fuel <= 4 &&
        s.woodAge > 1.1
      ) {
        body.mesh.dispose()
        dropped.splice(dropped.indexOf(body), 1)
        s.fuel++
        s.record('load')
        sound.cue('wood', s)
        s.woodAge = 1.04
        announce('Perfect toss · +1 log')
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
        solid(stump.x, stump.z, 0.32, 0.32, 0.57)
        solid(stack.x, stack.z, 1.08, 0.46, 1.44)
        solid(table.x, table.z, 0.81, 0.41, 0.88)
        solid(tub.x, tub.z, 1.1, 1.1, 0.98)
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
      if (p.y < floor + 0.056) {
        p.y = floor + 0.056
        if (v.y < -1.08) {
          sound.burst(420, 0.193, Math.min(0.36, -v.y * 0.061))
          sound.tone(129, 0.11, 0.056, 0, false, 0.01, 68)
        }
        v.y *= -0.31
        v.x *= 0.8
        v.z *= 0.8
        body.spin *= 0.52
        body.mesh.rotation.x = 0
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
  function update(dt: number, moving: boolean, current: Props) {
    props = current
    if (s.paused) dt = 0
    for (let left = dt; left > 0; left -= 1 / 100) {
      physics(Math.min(left, 0.01))
      drip(Math.min(left, 0.01))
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
    const { mat, items } = current.gear
    const pad = dimensions(c).seats[s.towelSeat]
    mat.setEnabled(!!pad)
    if (pad) {
      mat.position.set(pad.x, pad.height + 0.014, pad.z)
      mat.rotation.y = pad.yaw
    }
    strikeAge += dt
    if (impact && strikeAge >= 0.15) {
      impact()
      impact = undefined
    }
    current.exterior.round.setEnabled(roundReady)
    for (const { key, mesh, home, rotation } of items) {
      if (holding === key && active) {
        mesh.setEnabled(true)
        mesh.parent = grip
        mesh.position.set(-0.018, 0, 0)
        mesh.rotation.set(0, 0, 0)
      } else {
        mesh.parent = null
        mesh.setEnabled(key !== 'towel' && (key !== 'hat' || !s.hat))
        mesh.position.copyFrom(home)
        mesh.rotation.copyFrom(rotation)
      }
    }
    if (!active) return
    if (swing >= 0) {
      swing += dt
      if (swing > 1.65) swing = -1
    }
    const lastGesture = gestureAge
    gestureAge += dt
    if (gesture === 'cigarette' && lastGesture < 0.8 && gestureAge >= 0.8)
      s.smoke = 1
    if (
      (holding === 'beer' || holding === 'cigarette') &&
      servings === 0 &&
      gestureAge > 1.13
    )
      release()
    age += dt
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
      glass.stroke(point, holding === 'towel' ? 0.231 : 0.139)
      strokePoint = point
      strokeAt = s.time
      if (f >= 1) {
        glass.end()
        wipe = undefined
      }
    }
    const touching = !!strokePoint && s.time - strokeAt < 0.15
    const paddling = s.swimming && !holding && moving
    const enabled = !!holding || match || touching || paddling
    grip.setEnabled(enabled)
    if (!enabled) return
    bowl.setEnabled(water)
    surface.setEnabled(water)
    bundle.forEach((piece, i) =>
      piece.setEnabled(holding === 'log' && i < s.carried),
    )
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
      const { bx, bz } = dimensions(c)
      // Steer the dropper over the middle of the bucket.
      const err = new V(bx, waterLevel() + 0.2, bz).subtract(tip)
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
        const blend = describe(s.bucketMix, true)
        if (blend) announce('Bucket · ' + blend)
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
    if (holding === 'axe') {
      const lift = swing >= 0 ? Math.sin((swing * Math.PI) / 1.65) : 0
      const hit =
        smooth(strikeAge / 0.16) * (1 - smooth((strikeAge - 0.17) / 0.44))
      grip.position.addInPlaceFromFloats(
        -0.14 * hit,
        0.29 * lift - 0.11 * hit,
        0.21 * hit,
      )
      grip.rotation.x += 0.43 - 1.25 * lift + 1.18 * hit
    } else if (gear()) {
      if (holding === 'beer' || holding === 'cigarette') {
        grip.position.addInPlaceFromFloats(
          -0.161 * pulse,
          0.132 * pulse,
          -0.327 * pulse,
        )
        grip.rotation.x -= holding === 'beer' ? 1.53 * pulse : 0
      } else {
        grip.position.addInPlaceFromFloats(-0.22 * pulse, 0.18 * pulse, 0.09)
        grip.rotation.z +=
          gesture === 'spin'
            ? Math.PI * 4 * smooth(gestureAge / 1.12)
            : pulse * 1.14 * Math.sin(gestureAge * 14)
        grip.rotation.x += 0.35 + 0.7 * pulse * Math.sin(gestureAge * 11)
      }
    } else if (s.carried) {
      grip.position.addInPlaceFromFloats(0.018, -0.015, 0.104)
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
    surface.position.set(-0.165, 0.111 + (0.009 * s.loaded) / 350, 0.392)
    surface.rotation.set(-0.34 + bob * 2.7, 0, clamp(tilt * 1.4, -0.17, 0.17))
  }
  function prompt() {
    if (s.paused) return 'Paused'
    if (s.incapacitated) return 'Recovering…'
    if (dosing >= 0) return 'Dripping ' + ingredient(oil())?.name + ' oil'
    if ((recent() && !s.transfer) || match) return ''
    return (
      target()?.text ||
      (holding === 'log'
        ? 'Aim at the firebox'
        : holding === 'water'
          ? 'Aim at the stones'
          : oil()
            ? 'Aim at the bucket'
            : holding === 'axe'
              ? 'Aim at the round'
              : s.outdoors
                ? 'Walk to the creek, tub or block'
                : 'Look at an object')
    )
  }
  return {
    target,
    prompt,
    use,
    alternate,
    altLabel,
    draw,
    get logs() {
      return s.carried
    },
    get swing() {
      return swing
    },
    toss,
    update,
    wire,
    reset,
    setMode,
    adjust,
    drops,
    get active() {
      return active
    },
    get holding() {
      return holding
    },
  }
}
