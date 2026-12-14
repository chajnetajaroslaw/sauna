// Log-chopping minigame, Babylon side: woodpile -> carry -> set on the block
// -> wind up -> swing -> outcome. Rules live in chopping.ts; this file owns the
// meshes, the aim disc, audio layers, chips/blood particles, hit-stop and kick.
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Matrix, Vector2 } from '@babylonjs/core/Maths/math.vector'
import type { Material } from '@babylonjs/core/Materials/material'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Batch, V, Surface as S } from './geometry'
import { clamp, smooth, sky, type Config, type Sauna } from './model'
import type { Sound } from './audio'
import type { Effects } from './effects'
import type { Stains } from './stains'
import { yard, ground, waterline } from './levels'
import {
  type Billet,
  type Firewood,
  splitPiece,
  type ChopPhase,
  type Difficulty,
  type Outcome,
  makeBillet,
  bandFor,
  chargeAt,
  T_GIVE,
  resolveStrike,
  aimSway,
  placeStability,
  rollInjury,
  Wiggle,
  swingCost,
  staminaRegen,
  impairOf,
} from './chopping'

/** Effects billboard codes (see the effects.ts fragment shader). */
export const FX_CHIP = -30
export const FX_BLOOD = -31
const SWING = 0.16
const BLOCK_Y = 0.57
const BASE_R = 0.146
const BASE_L = 0.444

type Add = (
  x: number,
  y: number,
  z: number,
  r: number,
  text: string,
  go: () => void,
  range?: number,
) => void
export type ChopHost = {
  holding: () => string
  /** Become empty-handed or carry a round (both hands). */
  carry: (round: boolean) => void
  /** Put whatever is held back (the axe leans on its spot by the block). */
  stash: () => void
  pickAxe: () => void
  say: (msg: string) => void
  loose: (pos: V, vel: V, spin: number, yaw: number, piece: Firewood) => void
  dropRound: (mesh: Mesh, vel: V, spin: number, b: Billet) => void
}

const discVertex = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec2 p;
void main(){p=position.xz;gl_Position=worldViewProjection*vec4(position,1.);}`
const discFragment = `
precision highp float;
varying vec2 p;
uniform vec2 aim,sweet;
uniform float radius,crack,ringR,crackVis,alpha,pulse;
uniform vec3 ring,k0,k1,k2;
vec4 over(vec4 a,vec3 c,float t){return vec4(mix(a.rgb,c,t),max(a.a,t));}
float knot(vec3 k){if(k.z<=0.)return 0.;return 1.-smoothstep(.65,1.,length(p-k.xy)/k.z);}
void main(){
 float d=length(p);
 vec4 col=vec4(0.);
 float inside=1.-smoothstep(radius-.003,radius,d);
 vec2 dir=vec2(cos(crack),sin(crack));
 float across=abs(dot(p,vec2(-dir.y,dir.x))),along=abs(dot(p,dir));
 float line=(1.-smoothstep(.0012,.0035,across))*(1.-smoothstep(radius*.62,radius*.96,along))*inside;
 col=over(col,vec3(.13,.06,.025),line*.8*crackVis);
 float kn=max(knot(k0),max(knot(k1),knot(k2)))*inside;
 col=over(col,vec3(.17,.085,.035),kn*.85);
 float sd=length(p-sweet);
 col=over(col,vec3(1.,.93,.62),(1.-smoothstep(.0035,.006,sd))*.75*crackVis);
 float ad=length(p-aim),edge=abs(ad-ringR);
 float r=(1.-smoothstep(.0018,.0036,edge))*(.85+.15*pulse);
 float dotc=1.-smoothstep(.0016,.003,ad);
 float glow=exp(-edge*240.)*.28;
 col=over(col,ring,max(r,dotc));
 col.a=max(col.a,glow);
 col.rgb=mix(col.rgb,ring,glow*(1.-max(r,dotc))*.8);
 if(col.a<.01)discard;
 gl_FragColor=vec4(col.rgb,col.a*alpha);
}`

function roundBatch() {
  const g = new Batch()
  g.cyl(0, BASE_L / 2, 0, BASE_R, BASE_L, S.Bark, 1, 0.143, true, 14)
  g.cyl(0, BASE_L, 0, 0.14, 0.006, S.EndGrain, 2)
  g.cyl(0, 0, 0, 0.14, 0.006, S.EndGrain, 2)
  return g
}

/** Reuse the loose log profile, with its base at y=0 for the block pivot. */
function halfMesh(name: string, m: Material) {
  const g = new Batch()
  g.split(V.Zero(), new V(0, 0, BASE_L), BASE_R / 0.7)
  const mesh = g.build(name, m)
  mesh.bakeTransformIntoVertices(Matrix.RotationX(-Math.PI / 2))
  return mesh
}

export function createChopGame(o: {
  cam: FreeCamera
  m: Material
  s: Sauna
  c: Config
  sound: Sound
  effects: Effects
  stains?: Stains
  host: ChopHost
}) {
  const { cam, m, s, c, sound, effects, host } = o
  const scene = m.getScene()
  let rng = Math.random
  // Carried round: a copy of the block round, held low in both arms.
  const carriedRound = roundBatch().build('carried round', m)
  const carriedHalf = halfMesh('carried half', m)
  const blockHalf = halfMesh('half on block', m)
  carriedRound.parent = carriedHalf.parent = cam
  // Aim disc on the end grain.
  const disc = new Mesh('chop aim disc', scene)
  {
    const v = new VertexData(),
      h = 0.25
    v.positions = [-h, 0, -h, h, 0, -h, h, 0, h, -h, 0, h]
    v.indices = [0, 2, 1, 0, 3, 2]
    v.applyToMesh(disc)
  }
  const dm = new ShaderMaterial(
    'chop aim',
    scene,
    { vertexSource: discVertex, fragmentSource: discFragment },
    {
      attributes: ['position'],
      uniforms: [
        'worldViewProjection',
        'aim',
        'sweet',
        'radius',
        'crack',
        'ringR',
        'crackVis',
        'alpha',
        'pulse',
        'ring',
        'k0',
        'k1',
        'k2',
      ],
      needAlphaBlending: true,
    },
  )
  dm.backFaceCulling = false
  dm.disableDepthWrite = true
  disc.material = dm
  disc.isPickable = false
  disc.setEnabled(false)

  let phase: ChopPhase = 'idle',
    billet: Billet | null = null,
    inHand: Billet | null = null,
    holdT = 0,
    charge = 0,
    releaseCharge = 0,
    swingT = 0,
    recoverT = 0,
    recoverTo: ChopPhase = 'idle',
    freeze = 0,
    actionKey = '',
    rearmOnPlacement = false,
    placing = 0,
    hinged: Firewood | null = null,
    combo = 0,
    lastSplit = -99,
    steady = 0,
    swayT = 0,
    inBand = false,
    poseLift = 0,
    poseHit = 0,
    bounce = 0,
    wigglePose = 0,
    kickPitch = 0,
    kickRoll = 0,
    yankReady = false,
    bandaging = -1,
    dripAcc = 0,
    keyWiggle = 1,
    lastOutcome: Outcome | '' = ''
  const offset = { x: 0, z: 0 }
  const wobble = { a: 0, v: 0, dirX: 1, dirZ: 0, t: 0 }
  const wiggle = new Wiggle()
  const aimPoint = { x: 0, z: 0, hit: false }
  const aimV = new Vector2(),
    sweetV = new Vector2()
  let toppling = false,
    recoverDur = 0.5

  const diff = () => clamp(Math.round(c.chopDifficulty), 0, 2) as Difficulty
  const impair = () => impairOf(s)
  const fatigue = () => 1 - s.stamina
  const land = () => yard(c.level)
  const blockTop = () => BLOCK_Y + (billet ? billet.length : BASE_L)
  const fx = () => c.chopFx && c.motion

  // ---- particles: pooled typed arrays, drawn through Effects.hooks -------
  const N = 128,
    P = new Float32Array(N * 10) // x y z vx vy vz age life size kind
  let live = 0
  function spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, kind: number) {
    if (live >= N) {
      // Recycle the oldest slot.
      P.copyWithin(0, 10, live * 10)
      live--
    }
    const i = live++ * 10
    P[i] = x
    P[i + 1] = y
    P[i + 2] = z
    P[i + 3] = vx
    P[i + 4] = vy
    P[i + 5] = vz
    P[i + 6] = 0
    P[i + 7] = life
    P[i + 8] = size
    P[i + 9] = kind
  }
  function chips(n: number, power: number, x: number, y: number, z: number) {
    for (let j = 0; j < n; j++) {
      const a = rng() * Math.PI * 2,
        sp = (0.6 + 1.9 * rng()) * (0.6 + 0.5 * power)
      spawn(
        x + (rng() - 0.5) * 0.12,
        y + rng() * 0.03,
        z + (rng() - 0.5) * 0.12,
        Math.cos(a) * sp,
        1.1 + 2.1 * rng() * (0.5 + 0.5 * power),
        Math.sin(a) * sp,
        0.6 + 0.45 * rng(),
        0.0045 + 0.007 * rng(),
        rng() < 0.3 ? 1 : 0,
      )
    }
  }
  function bloodAt(p: V, n: number, spread = 0.4) {
    for (let j = 0; j < n; j++)
      spawn(
        p.x + (rng() - 0.5) * 0.03,
        p.y,
        p.z + (rng() - 0.5) * 0.03,
        (rng() - 0.5) * spread,
        rng() * spread * 0.8,
        (rng() - 0.5) * spread,
        1.6,
        0.0042 + 0.003 * rng(),
        2,
      )
  }
  function woundPoint(site: string) {
    const yaw = cam.rotation.y
    const lx = site === 'hand' ? 0.2 : 0.13,
      ly = site === 'hand' ? -0.42 : -1.2,
      lz = site === 'hand' ? 0.38 : 0.16
    return new V(
      cam.position.x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
      cam.position.y + ly,
      cam.position.z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
    )
  }
  function stepParticles(dt: number) {
    const L = land()
    for (let k = 0; k < live; k++) {
      const i = k * 10
      P[i + 6] += dt
      if (P[i + 6] >= P[i + 7]) {
        P.copyWithin(i, (live - 1) * 10, live * 10)
        live--
        k--
        continue
      }
      P[i + 4] -= 9.81 * dt
      P[i] += P[i + 3] * dt
      P[i + 1] += P[i + 4] * dt
      P[i + 2] += P[i + 5] * dt
      const x = P[i],
        z = P[i + 2]
      const st = L.stump
      const onBlock = Math.hypot(x - st.x, z - st.z) < 0.3
      const floor = s.outdoors
        ? onBlock
          ? BLOCK_Y
          : Math.max(waterline, ground(L, x, z))
        : 0.03
      if (P[i + 1] < floor) {
        P[i + 1] = floor
        if (P[i + 9] === 2) {
          // Paint only once, on ground rather than water or the stump.
          if (!s.outdoors || (!onBlock && floor > waterline))
            o.stains?.field.paint('blood', s.outdoors ? 'yard' : 'indoor', x, z, 0.07, 0.8, floor)
          P[i + 7] = P[i + 6]
          if (rng() < 0.35) sound.tone(1700 + rng() * 700, 0.05, 0.006, 0, false, 0.002, 1500)
        } else {
          P[i + 4] *= -0.28
          P[i + 3] *= 0.45
          P[i + 5] *= 0.45
        }
      }
    }
  }
  effects.hooks.push((add) => {
    if (!live) return
    const light = clamp(0.22 + 0.78 * sky(c).day)
    const code = (k: number) => (k === 2 ? FX_BLOOD : FX_CHIP) - 0.45 + 0.9 * light
    for (let k = 0; k < live; k++) {
      const i = k * 10,
        u = P[i + 6] / P[i + 7],
        r = P[i + 8],
        kind = P[i + 9]
      // The size carries a variant bit for the shader: bark flecks vs pale chips.
      const rr = kind === 1 ? Math.floor(r * 1000) / 1000 + 0.0006 : Math.floor(r * 1000) / 1000 + 0.0002
      const stretch = kind === 2 ? 1 + Math.min(1.6, Math.abs(P[i + 4]) * 0.35) : 1.7
      add(P[i], P[i + 1], P[i + 2], rr, r * stretch, code(kind), (1 - smooth((u - 0.7) / 0.3)) * 0.95)
    }
  })

  // ---- audio layers -----------------------------------------------------
  const audio = {
    whoosh(power: number) {
      const v = 0.05 + 0.11 * power
      sound.burst(650, 0.17, v, 0, 0.09)
      sound.burst(1300, 0.15, v * 0.9, 0.045, 0.07)
      sound.burst(2400, 0.12, v * 0.7, 0.09, 0.04)
    },
    crack(q: number, dry: number, pitch: number) {
      sound.tone(176 * pitch, 0.19, 0.16, 0, false, 0.006, 63)
      sound.tone(90, 0.24, 0.2 + 0.08 * q, 0, false, 0.004, 48)
      const n = 3 + (q > 0.6 ? 1 : 0)
      for (let j = 0; j < n; j++)
        sound.burst((1200 + 2200 * rng()) * (0.85 + 0.3 * dry) * pitch, 0.07, 0.22 + 0.12 * q, 0.012 + j * 0.035, 0.002)
    },
    ring(pitch: number) {
      sound.burst(1760 * pitch, 0.34, 0.4, 0.06)
      sound.tone(1760 * pitch, 0.6, 0.035, 0.05, false, 0.002, 1720 * pitch)
    },
    thud() {
      sound.tone(110, 0.16, 0.2, 0, false, 0.004, 55)
      sound.burst(260, 0.2, 0.32)
    },
    glance() {
      sound.tone(930, 0.32, 0.06, 0, false, 0.002, 760)
      sound.burst(520, 0.12, 0.24)
      sound.tone(150, 0.12, 0.12, 0, false, 0.004, 80)
    },
    deadThwack() {
      sound.tone(130, 0.18, 0.2, 0, false, 0.004, 60)
      sound.burst(420, 0.16, 0.36)
    },
    rasp() {
      sound.burst(340 + rng() * 260, 0.11, 0.16, 0, 0.02)
      sound.tone(150 + rng() * 40, 0.09, 0.03, 0.01, false, 0.01, 185)
    },
    tock() {
      sound.burst(620, 0.07, 0.22)
      sound.tone(240, 0.08, 0.06, 0, false, 0.004, 180)
    },
    tick() {
      sound.tone(1320, 0.045, 0.028, 0, false, 0.002, 1320)
    },
    bandage() {
      for (let j = 0; j < 4; j++) sound.burst(2600 + 600 * j, 0.16, 0.08, j * 0.3, 0.05)
    },
    hurt() {
      sound.burst(900, 0.12, 0.3)
      sound.tone(320, 0.18, 0.05, 0.04, false, 0.004, 210)
    },
  }

  // ---- geometry helpers -------------------------------------------------
  function rayToPlane(y: number) {
    const dir = cam.getDirection(V.Forward())
    if (dir.y > -0.02) return undefined
    const t = (y - cam.position.y) / dir.y
    if (t < 0 || t > 6) return undefined
    return { x: cam.position.x + dir.x * t, z: cam.position.z + dir.z * t }
  }
  const distToBlock = () => {
    const { stump } = land()
    return Math.hypot(cam.position.x - stump.x, cam.position.z - stump.z)
  }
  // Include the woodpile (1.6 m behind the block) and space to collect fallen rounds.
  const inWorkArea = () => s.outdoors && !s.swimming && !s.bathing && distToBlock() <= 3.5
  function aimingBlock() {
    if (!s.outdoors || distToBlock() > 2.1) return false
    const { stump } = land()
    const dir = cam.getDirection(V.Forward())
    const d = new V(stump.x, billet ? blockTop() - 0.05 : BLOCK_Y + 0.02, stump.z).subtract(cam.position)
    return V.Dot(d, dir) > 0 && V.Cross(dir, d).length() < 0.55
  }
  function sampleAim() {
    const { stump } = land()
    const hit = rayToPlane(blockTop())
    const sw = aimSway(swayT, fatigue(), impair(), s.cold, steady)
    if (!hit) {
      aimPoint.hit = false
      aimPoint.x = 9
      aimPoint.z = 9
      return aimPoint
    }
    aimPoint.hit = true
    aimPoint.x = hit.x - stump.x - offset.x + sw.x
    aimPoint.z = hit.z - stump.z - offset.z + sw.z
    return aimPoint
  }

  // ---- flow ---------------------------------------------------------------
  function freshOnBlock() {
    billet = makeBillet(rng, diff())
    offset.x = offset.z = 0
    wobble.a = wobble.v = 0
    phase = 'set'
  }
  function takeFromPile() {
    if (inHand) return
    if (!s.takeRound()) return host.say('Woodpile empty · a neighbour restocks it soon')
    const b = makeBillet(rng, diff())
    pickRound(b)
    sound.tone(150, 0.1, 0.05, 0.05, false, 0.008, 90)
    host.say(
      b.species +
        ' round' +
        (b.knots ? ' · ' + b.knots + ' knot' + (b.knots > 1 ? 's' : '') : '') +
        (b.moisture > 0.45 ? ' · green' : '') +
        ' · set it on the block',
    )
  }
  function pickRound(b: Billet) {
    if (host.holding()) host.stash()
    rearmOnPlacement = inWorkArea()
    inHand = b
    host.carry(true)
    sound.burst(380, 0.2, 0.3)
  }
  function placeRound(stabilised = false) {
    if (!inHand || billet) return
    const { stump } = land()
    const hit = rayToPlane(BLOCK_Y)
    let ox = 0,
      oz = 0
    const d = diff()
    if (d > 0 && hit) {
      ox = hit.x - stump.x
      oz = hit.z - stump.z
      // Unsteady hands set it down off where they meant to.
      const j = 0.05 * impair()
      ox += (rng() - 0.5) * 2 * j
      oz += (rng() - 0.5) * 2 * j
      const l = Math.hypot(ox, oz)
      if (l > 0.18) {
        ox *= 0.18 / l
        oz *= 0.18 / l
      }
    }
    const off = Math.hypot(ox, oz)
    const place = placeStability(off, inHand, d, Number(stabilised), impair())
    const b = inHand
    inHand = null
    host.carry(false)
    billet = b
    // Both hands are needed to carry. Equip only once placement frees them.
    if (rearmOnPlacement && inWorkArea() && !host.holding()) host.pickAxe()
    rearmOnPlacement = false
    offset.x = ox
    offset.z = oz
    wobble.dirX = off > 1e-4 ? ox / off : 1
    wobble.dirZ = off > 1e-4 ? oz / off : 0
    wobble.t = 0
    audio.tock()
    if (place.state === 'topple') {
      wobble.a = 0.3
      wobble.v = 2.4
      phase = 'set'
      toppling = true
      host.say('Toppling! · set it nearer the centre')
    } else if (place.state === 'wobble') {
      wobble.a = 0.16
      wobble.v = 0
      phase = 'set'
      host.say('Wobbly · it settles')
    } else {
      wobble.a = 0
      phase = 'set'
      host.say((b.half ? 'Half' : 'Round') + (host.holding() === 'axe' ? ' set · axe ready' : ' set · take the axe'))
    }
  }
  function topple(round: Mesh) {
    if (!billet) return
    const b = billet
    billet = null
    phase = 'idle'
    toppling = false
    const yaw = cam.rotation.y
    const piece = b.half ? halfMesh('fallen half', m) : roundBatch().build('fallen round', m)
    piece.position.copyFrom(round.position)
    piece.position.y += b.length * 0.5
    piece.scaling.copyFrom(round.scaling)
    piece.rotation.set(0.6, yaw, 0)
    host.dropRound(piece, new V(wobble.dirX * 1.3, 0.6, wobble.dirZ * 1.3), 4 + 3 * rng(), b)
    audio.thud()
    host.say('Toppled off · pick it up and try again')
  }
  /** Drop (or toss) the carried round in front of the player. */
  function dropHeld(speed = 1.2) {
    if (!inHand) return
    rearmOnPlacement = false
    actionKey = ''
    const b = inHand
    inHand = null
    carriedRound.setEnabled(false)
    carriedHalf.setEnabled(false)
    host.carry(false)
    const dir = cam.getDirection(V.Forward())
    const piece = b.half ? halfMesh('dropped half', m) : roundBatch().build('dropped round', m)
    piece.position.copyFrom(cam.position.add(dir.scale(0.45)))
    piece.position.y -= 0.45
    piece.scaling.set(b.radius / BASE_R, b.length / BASE_L, b.radius / BASE_R)
    piece.rotation.set(1, cam.rotation.y, 0)
    host.dropRound(piece, dir.scale(speed).addInPlaceFromFloats(0, 0.8, 0), 5, b)
  }
  function canWind() {
    return (
      phase === 'set' &&
      !!billet &&
      !toppling &&
      host.holding() === 'axe' &&
      !s.paused &&
      !s.incapacitated &&
      aimingBlock()
    )
  }
  function startWindup() {
    if (!canWind()) return false
    phase = 'windup'
    holdT = 0
    charge = 0
    inBand = false
    sound.burst(300, 0.1, 0.08)
    return true
  }
  function release(gaveOut = false) {
    if (phase !== 'windup') return
    actionKey = ''
    releaseCharge = gaveOut ? Math.max(0.55, charge * 0.6) : charge
    phase = 'swing'
    swingT = 0
    s.stamina = clamp(s.stamina - swingCost(releaseCharge))
    poseLift = smooth(Math.min(1, charge))
    audio.whoosh(clamp(releaseCharge))
    if (gaveOut) host.say('Arm gave out · release sooner')
  }
  function hitStop(t: number) {
    if (fx()) freeze = Math.max(freeze, t)
  }
  function kick(p: number, r: number) {
    if (!fx()) return
    kickPitch += p
    kickRoll += r
  }
  function split(outcome: Outcome, power: number, grade: number) {
    const b = billet!
    const { stump } = land()
    const top = blockTop()
    const yaw = cam.rotation.y
    const dir = cam.getDirection(V.Forward())
    const right = new V(dir.z, 0, -dir.x).normalize()
    const centre = new V(stump.x + offset.x, BLOCK_Y + b.length * 0.62, stump.z + offset.z)
    const ragged = outcome === 'ragged'
    for (const sign of [-1, 1]) {
      const uneven = ragged ? (sign < 0 ? 0.55 : 1.25) : 1
      const piece = splitPiece(b, clamp(grade + (ragged ? (sign < 0 ? -0.08 : 0.05) : 0)))
      if (ragged && piece.half && sign < 0 && diff() > 0) {
        hinged = piece
        continue
      }
      const lateral = right.scale(sign * (0.9 + 1.6 * clamp(power)) * uneven)
      host.loose(
        centre.add(right.scale(sign * 0.067)),
        lateral.add(new V(0, 1.1, 0)),
        sign * (5 + 8 * clamp(power)),
        yaw,
        piece,
      )
    }
    chips(outcome === 'perfect' ? 30 : outcome === 'clean' ? 20 : 12, power, centre.x, top, centre.z)
    billet = hinged?.half ?? null
    s.record('split')
    stats.splits++
  }
  const stats = { splits: 0, best: 0, cuts: 0 }
  function impact() {
    const b = billet
    if (!b) {
      phase = 'idle'
      return
    }
    const d = diff()
    const aim = sampleAim()
    if (hinged) {
      if (distToBlock() <= 1.55 && Math.hypot(aim.x, aim.z) < b.radius + 0.06) {
        const { stump } = land()
        const p = new V(stump.x + offset.x, BLOCK_Y + b.length / 2, stump.z + offset.z)
        host.loose(p, new V(-Math.cos(cam.rotation.y), 0.6, Math.sin(cam.rotation.y)), -4, cam.rotation.y, hinged)
        chips(8, 0.4, p.x, blockTop(), p.z)
        audio.crack(0.35, 1 - b.moisture, 1.1)
        hinged = billet = null
        host.say('Half freed')
      } else host.say('Aim at the remaining half')
      recover(0.4, billet ? 'set' : 'idle')
      return
    }
    const now = s.time
    const strike = resolveStrike({
      charge: releaseCharge,
      aimX: aim.x,
      aimZ: aim.z,
      billet: b,
      difficulty: d,
      combo,
      impair: impair(),
      fatigue: fatigue(),
      rng,
    })
    // Out of reach is a swing at thin air: the blade lands in front of the block.
    const dist = distToBlock()
    const outcome: Outcome = dist > 1.55 ? 'miss' : strike.outcome
    lastOutcome = outcome
    const { stump } = land()
    const top = blockTop()
    const dry = 1 - b.moisture
    const splitOk = outcome === 'perfect' || outcome === 'clean' || outcome === 'ragged'
    if (splitOk) {
      const keep = outcome !== 'ragged' && now - lastSplit < 6
      combo = outcome === 'ragged' ? 0 : keep ? combo + 1 : 1
      lastSplit = now
      stats.best = Math.max(stats.best, combo)
      const pitch = 1 + 0.06 * Math.min(combo - 1, 6) * Number(combo > 0)
      audio.crack(strike.q, dry, pitch)
      if (outcome !== 'ragged') audio.ring(pitch)
      if (b.moisture > 0.5) audio.deadThwack()
      if (outcome === 'perfect') sound.tone(1320 * pitch, 0.5, 0.03, 0.09, false, 0.004, 1980 * pitch)
      hitStop(outcome === 'perfect' ? 0.12 : 0.08)
      kick(0.035, (rng() < 0.5 ? -1 : 1) * 0.012)
      split(outcome, strike.power, strike.grade)
      host.say(
        outcome === 'perfect'
          ? 'Perfect!' + (combo > 1 ? ' · Rhythm x' + combo : '')
          : outcome === 'clean'
            ? 'Clean split' + (combo > 1 ? ' · Rhythm x' + combo : '')
            : hinged ? 'Ragged split · tap the remaining half loose' : 'Ragged split · splinters',
      )
      recover(0.5, hinged ? 'set' : 'idle')
    } else {
      combo = 0
      if (outcome === 'stuck') {
        b.damage = clamp(b.damage + 0.35)
        audio.crack(strike.q * 0.5, dry, 0.8)
        audio.deadThwack()
        hitStop(0.06)
        kick(0.025, 0)
        chips(6, 0.4, stump.x + offset.x + aim.x, top, stump.z + offset.z + aim.z)
        phase = 'stuck'
        wiggle.reset(b.hard)
        yankReady = false
        host.say('Stuck! · wiggle the mouse left and right')
      } else if (outcome === 'glance') {
        b.damage = clamp(b.damage + 0.1)
        s.stamina = clamp(s.stamina - 0.1)
        audio.glance()
        hitStop(0.05)
        kick(-0.02, (rng() < 0.5 ? -1 : 1) * 0.018)
        bounce = 1
        chips(4, 0.3, stump.x + offset.x + aim.x, top, stump.z + offset.z + aim.z)
        host.say(b.knots ? 'Glanced off a knot' : 'Glanced off · more power, aim on the crack')
        recover(0.55, 'set')
      } else {
        audio.thud()
        kick(0.03, 0)
        chips(8, 0.5, stump.x + (rng() - 0.5) * 0.4, BLOCK_Y, stump.z + (rng() - 0.5) * 0.4)
        host.say(dist > 1.55 ? 'Too far · step closer to the block' : 'Missed the round')
        recover(0.6, 'set')
      }
    }
    // Self-injury roll (off in Casual and with injury off).
    const w = rollInjury({
      outcome,
      dist,
      fatigue: fatigue(),
      impair: impair(),
      mode: clamp(Math.round(c.chopInjury), 0, 2) as 0 | 1 | 2,
      difficulty: d,
      q: strike.q,
      need: strike.need,
      power: strike.power,
      rng,
    })
    if (w.wounded && w.site) {
      s.wound(w.severity, w.site)
      stats.cuts++
      audio.hurt()
      bloodAt(woundPoint(w.site), 6 + Math.round(10 * w.severity), 0.9)
      kick(0.05, 0.02)
      host.say(
        (w.kind === 'deep' ? 'Deep cut' : w.kind === 'cut' ? 'Cut your ' + w.site : 'Grazed your ' + w.site) +
          (dist < 0.75 ? ' · too close!' : '') +
          ' · bandage at the table',
      )
    }
  }
  function recover(t: number, to: ChopPhase) {
    phase = 'recover'
    recoverT = 0
    recoverTo = to
    recoverDur = t
    poseHit = 1
  }
  function freeAxe(yank: boolean) {
    if (phase !== 'stuck') return
    const { stump } = land()
    chips(14, 0.6, stump.x + offset.x, blockTop(), stump.z + offset.z)
    s.stamina = clamp(s.stamina - 0.08)
    sound.burst(500, 0.22, 0.34)
    sound.tone(200, 0.14, 0.06, 0, false, 0.004, 120)
    host.say(yank ? 'Yanked free' : 'Free · strike again, the round is cracked')
    if (yank && c.chopInjury === 2 && diff() > 0 && rng() < 0.2) {
      s.wound(0.3, 'hand')
      stats.cuts++
      audio.hurt()
      bloodAt(woundPoint('hand'), 8, 0.8)
      host.say('Yanked free · nicked your hand')
    }
    recover(0.4, billet ? 'set' : 'idle')
  }
  function startBandage() {
    if (bandaging >= 0) return
    if (host.holding()) return host.say('Free your hands first · Q')
    bandaging = 0
    audio.bandage()
    host.say('Wrapping the wound…')
  }

  // ---- public API -----------------------------------------------------
  function offers(add: Add) {
    const L = land()
    const { stump, stack, table } = L
    const holding = host.holding()
    // The pile is directly behind the block. A distant prompt must not mask
    // the reachable round when their projections overlap.
    if (
      !inHand &&
      (!holding || holding === 'axe') &&
      (!aimingBlock() || Math.hypot(stack.x - cam.position.x, 0.62 - cam.position.y, stack.z + 0.36 - cam.position.z) < 2.05)
    )
      add(
        stack.x,
        0.62,
        stack.z + 0.36,
        0.75,
        s.rounds <= 0
          ? 'Woodpile empty · restocks soon'
          : 'Take a round' +
              (s.rounds < 99 ? ' · ' + s.rounds + ' left' : ''),
        takeFromPile,
        2.05,
      )
    // Block.
    if (inHand) {
      if (!billet)
        add(stump.x, BLOCK_Y + 0.02, stump.z, 0.5,
          (inHand.half ? 'Set half for kindling' : 'Set round on block') + (diff() ? ' · hold E to steady' : ''),
          placeRound, 2.02)
      else add(stump.x, blockTop(), stump.z, 0.48, 'Block taken · split that one first', () => {}, 2.02)
    } else if (holding === 'axe') {
      add(
        stump.x,
        blockTop() - 0.04,
        stump.z,
        0.5,
        billet
          ? toppling
            ? 'Toppling…'
            : hinged ? 'Tap to free the hinged half' : 'Hold LMB or E · release to strike'
          : 'Take a round or half · Q to gather wood',
        billet ? startWindup : () => host.say('Take a round from the woodpile behind the block'),
        2.02,
      )
    } else if (!holding) {
      add(stump.x, blockTop() - 0.04, stump.z, 0.48, 'Take splitting axe', host.pickAxe, 2.02)
    }
    // First aid on the outdoor table.
    if (s.bleed > 0 || (s.woundSite && s.bandage < 0.35))
      add(
        table.x - 0.59,
        0.96,
        table.z + 0.18,
        0.26,
        bandaging >= 0 ? 'Wrapping…' : holding ? 'Bandage · free your hands (Q)' : 'Bandage wound · E',
        startBandage,
        2.1,
      )
  }
  /** While swinging, stuck or winding up, E/use goes here first. */
  function busyOffer(): { text: string; go: () => void } | undefined {
    if (actionKey && inHand)
      return { text: 'Steadying · ' + Math.round(100 * placing / 0.4) + '%', go: () => {} }
    if (phase === 'windup')
      return { text: 'Release to strike · ' + Math.round(clamp(charge / 1.2) * 100) + '%', go: () => release() }
    if (phase === 'swing') return { text: 'Swing!', go: () => {} }
    if (phase === 'stuck')
      return yankReady
        ? { text: 'Yank the axe free · E', go: () => freeAxe(true) }
        : {
            text: 'Wiggle left/right · hold RMB for leverage · ' + Math.round(100 * wiggle.progress) + '%',
            go: () => {
              // Keyboard-only players can rock it with E presses too.
              keyWiggle = -keyWiggle
              if (wiggle.feed(70 * keyWiggle)) freeAxe(false)
              else audio.rasp()
            },
          }
    if (bandaging >= 0) return { text: 'Wrapping the wound…', go: () => {} }
    return undefined
  }
  function hold(down: boolean) {
    if (down) return startWindup()
    if (phase === 'windup') {
      release()
      return true
    }
    return false
  }
  /** Start only when this interaction won the normal crosshair hit test. */
  function keyDown(key: string, go: () => void) {
    if (actionKey) return true
    if (go === placeRound && diff() > 0) {
      placing = 0
      actionKey = key
      return true
    }
    if (go === startWindup && startWindup()) {
      actionKey = key
      return true
    }
    return false
  }
  function keyUp(key: string) {
    if (key !== actionKey) return
    actionKey = ''
    if (s.paused || s.incapacitated || !s.outdoors) return cancel()
    if (inHand) {
      if (aimingBlock()) placeRound(placing >= 0.4)
    } else release()
  }
  function feedWiggle(dx: number, leverage = false) {
    if (phase !== 'stuck' || !dx) return
    const before = wiggle.progress
    if (wiggle.feed(dx, leverage ? 1.6 : 1)) freeAxe(false)
    else if (wiggle.progress > before) {
      audio.rasp()
      wigglePose = -wigglePose || 1
    }
  }
  function lookScale() {
    return phase === 'swing' ? 0.15 : phase === 'stuck' ? 0.3 : 1
  }
  function noteLook(dx: number, dy: number) {
    if (Math.abs(dx) + Math.abs(dy) > 0.5) steady = 0
  }
  function cancel() {
    actionKey = ''
    if (phase === 'windup' || phase === 'swing') phase = billet ? 'set' : 'idle'
    if (phase === 'stuck') phase = billet ? 'set' : 'idle'
    if (phase === 'recover') phase = recoverTo
    bandaging = -1
  }
  function reset() {
    actionKey = ''
    rearmOnPlacement = false
    hinged = null
    stats.splits = stats.best = stats.cuts = 0
    lastOutcome = ''
    lastSplit = -99
    dripAcc = holdT = charge = poseLift = poseHit = wigglePose = bounce = 0
    live = 0
    inHand = null
    carriedRound.setEnabled(false)
    carriedHalf.setEnabled(false)
    blockHalf.setEnabled(false)
    disc.setEnabled(false)
    combo = 0
    s.stamina = 1
    freeze = 0
    kickPitch = kickRoll = 0
    bandaging = -1
    toppling = false
    freshOnBlock()
  }

  function update(dt: number, fullRound: Mesh, active: boolean) {
    // Hit-stop freezes the axe and particles, never the sauna simulation.
    let adt = dt
    if (freeze > 0) {
      freeze = Math.max(0, freeze - dt)
      adt = dt * 0.04
    }
    swayT += dt
    steady = Math.min(1, steady + dt / 0.3)
    kickPitch *= Math.exp(-dt * 12)
    kickRoll *= Math.exp(-dt * 12)
    stepParticles(adt)
    if ((rearmOnPlacement || host.holding() === 'axe') && !inWorkArea()) {
      rearmOnPlacement = false
      if (host.holding() === 'axe') host.stash()
    }
    const holding = host.holding()
    if (combo && s.time - lastSplit > 6) combo = 0
    if (actionKey && inHand) {
      placing += dt
      if (!active || s.paused || s.incapacitated || !aimingBlock()) actionKey = ''
      else if (placing >= 0.4) keyUp(actionKey)
    }
    // Stamina regenerates while not winding up.
    if (phase !== 'windup' && phase !== 'swing')
      s.stamina = clamp(s.stamina + dt * staminaRegen({ indoors: !s.outdoors, air: s.air, cold: s.cold }))
    // Leaving the block or putting the axe down cancels a swing.
    if ((phase === 'windup' || phase === 'stuck' || phase === 'swing') &&
        (holding !== 'axe' || distToBlock() > 2.4 || !active || s.incapacitated || !s.outdoors)) cancel()
    if (phase === 'windup') {
      holdT += adt
      charge = chargeAt(holdT)
      const [lo, hi] = bandFor(diff(), combo, impair())
      const nowIn = charge >= lo && charge <= hi
      if (nowIn && !inBand) audio.tick()
      inBand = nowIn
      if (holdT > T_GIVE) release(true)
      poseLift = smooth(Math.min(1, charge))
      poseHit = 0
    } else if (phase === 'swing') {
      swingT += adt
      const f = smooth(swingT / SWING)
      poseHit = f
      if (swingT >= SWING) impact()
    } else if (phase === 'recover') {
      recoverT += adt
      poseLift *= Math.exp(-adt * 10)
      poseHit = 1 - smooth((recoverT - 0.08) / 0.4)
      bounce *= Math.exp(-adt * 7)
      if (recoverT > recoverDur) {
        phase = recoverTo === 'set' && !billet ? 'idle' : recoverTo
        poseHit = 0
      }
    } else if (phase === 'stuck') {
      poseLift = 0
      poseHit = 1
      wigglePose *= Math.exp(-adt * 8)
      if (wiggle.step(dt) && !yankReady) {
        yankReady = true
        host.say('Still stuck · press E to yank it free')
      }
    } else {
      poseLift *= Math.exp(-adt * 8)
      poseHit *= Math.exp(-adt * 8)
      if (phase === 'idle' && billet) phase = 'set'
      if (phase === 'set' && !billet) phase = 'idle'
    }
    // First aid: a 2 s wrap; walking away cancels it.
    if (bandaging >= 0) {
      bandaging += dt
      const { table } = land()
      if (Math.hypot(cam.position.x - table.x, cam.position.z - table.z) > 2.6 || host.holding()) {
        bandaging = -1
        host.say('Bandaging interrupted')
      } else if (bandaging >= 2) {
        bandaging = -1
        if (s.bandageWound()) host.say('Bandaged · keep it dry, heat soaks it through')
      }
    }
    // Blood drips from an open wound.
    if (s.bleed > 0 && s.woundSite && !s.paused) {
      dripAcc += dt * Math.min(20, s.bleed * 60 * (s.bandage > 0.15 ? 0.3 : 1))
      while (dripAcc >= 1) {
        dripAcc--
        bloodAt(woundPoint(s.woundSite), 1, 0.08)
      }
    }
    // Block round: size from the billet, wobble/topple spring around its base.
    const round = billet?.half ? blockHalf : fullRound
    fullRound.setEnabled(!!billet && !billet.half)
    blockHalf.setEnabled(!!billet?.half)
    if (billet) {
      const { stump } = land()
      if (wobble.a !== 0 || wobble.v !== 0) {
        wobble.t += dt
        if (toppling) {
          wobble.v += dt * 9
          wobble.a += wobble.v * dt
          if (wobble.a > 0.9) topple(round)
        } else {
          // Damped rocking, with a tock each time it lands back.
          const prev = wobble.a
          wobble.v += (-wobble.a * 140 - wobble.v * 6) * dt
          wobble.a += wobble.v * dt
          if (prev > 0 !== wobble.a > 0 && Math.abs(wobble.v) > 0.4) audio.tock()
          if (Math.abs(wobble.a) < 0.002 && Math.abs(wobble.v) < 0.02) wobble.a = wobble.v = 0
        }
      }
      if (billet) {
        round.position.set(stump.x + offset.x, BLOCK_Y, stump.z + offset.z)
        round.scaling.set(billet.radius / BASE_R, billet.length / BASE_L, billet.radius / BASE_R)
        const a = Math.max(-0.3, wobble.a)
        round.rotation.set(a * wobble.dirZ, 0, -a * wobble.dirX)
      }
    } else round.rotation.set(0, 0, 0)
    // Carried round in both arms.
    const carried = inHand?.half ? carriedHalf : carriedRound
    carriedRound.setEnabled(!!inHand && !inHand.half && active)
    carriedHalf.setEnabled(!!inHand?.half && active)
    if (inHand) {
      const bob = c.motion ? 0.012 * Math.sin(s.time * 6.5) : 0
      carried.position.set(0, -0.27 + bob, 0.6)
      carried.rotation.set(0.25, 0, Math.PI / 2 + 0.08)
      carried.scaling.set(inHand.radius / BASE_R, inHand.length / BASE_L, inHand.radius / BASE_R)
      carried.position.x += inHand.length / 2
    }
    // Aim disc on the end grain.
    const showDisc =
      active &&
      !!billet &&
      holding === 'axe' &&
      (phase === 'set' || phase === 'windup' || phase === 'swing') &&
      Math.abs(wobble.a) < 0.05 &&
      distToBlock() < 2.2
    disc.setEnabled(showDisc)
    if (showDisc && billet) {
      const { stump } = land()
      const a = phase === 'swing' ? aimPoint : sampleAim()
      const dx = a.x - billet.sweet.x,
        dz = a.z - billet.sweet.z
      const near = Math.hypot(dx, dz)
      const d = diff()
      const good = near < [0.05, 0.022, 0.014][d]
      const ringR = [0.045, 0.028, 0.02][d] + 0.5 * aimSway(0, fatigue(), impair(), s.cold, steady).amp * Number(phase === 'windup')
      disc.position.set(stump.x + offset.x, blockTop() + 0.004, stump.z + offset.z)
      const k = billet.spots
      dm.setVector2('aim', aimV.set(a.x, a.z))
      dm.setVector2('sweet', sweetV.set(billet.sweet.x, billet.sweet.z))
      dm.setFloat('radius', billet.radius)
      dm.setFloat('crack', billet.crackAngle)
      dm.setFloat('ringR', ringR)
      dm.setFloat('crackVis', d === 2 && distToBlock() > 0.8 ? 0.35 : 1)
      dm.setFloat('alpha', a.hit ? 1 : 0)
      dm.setFloat('pulse', phase === 'windup' && inBand ? 0.5 + 0.5 * Math.sin(s.time * 30) : 1)
      dm.setVector3('ring', good ? new V(0.45, 1, 0.5) : new V(1, 0.72, 0.25))
      for (let i = 0; i < 3; i++)
        dm.setVector3('k' + i, k[i] ? new V(k[i].x, k[i].z, k[i].r) : new V(0, 0, 0))
    }
  }

  /** Axe pose for hands.ts: lift (raised), hit (downstroke), shake (tremble/wiggle). */
  function axePose() {
    const tremble =
      phase === 'windup'
        ? (0.004 + 0.01 * fatigue() + 0.012 * impair() + (charge > 1 ? 0.02 * (charge - 1) * 5 : 0)) *
          Math.sin(s.time * 37)
        : 0
    return {
      lift: poseLift,
      hit: Math.max(0, poseHit - 0.35 * bounce),
      shake: tremble + (phase === 'stuck' ? 0.06 * wigglePose : 0),
    }
  }

  reset()
  return {
    offers,
    busyOffer,
    keyDown,
    keyUp,
    hold,
    feedWiggle,
    lookScale,
    noteLook,
    update,
    axePose,
    reset,
    cancel,
    pickRound,
    dropHeld,
    aimingBlock,
    canWind,
    stats,
    get phase() {
      return phase
    },
    get billet() {
      return billet
    },
    get inHand() {
      return inHand
    },
    get kick() {
      return { pitch: kickPitch, roll: kickRoll }
    },
    get charge() {
      return phase === 'windup' ? charge : -1
    },
    get combo() {
      return combo
    },
    get stamina() {
      return s.stamina
    },
    get lastOutcome() {
      return lastOutcome
    },
    get bandaging() {
      return bandaging
    },
    /** Gauge state for the HUD (#swing). */
    gauge() {
      const [lo, hi] = bandFor(diff(), combo, impair())
      return {
        show: phase === 'windup',
        charge,
        lo,
        hi,
        inBand,
        combo,
        stamina: s.stamina,
      }
    },
    /** Seeded RNG for tests and harnesses. */
    seed(fn: () => number) {
      rng = fn
    },
  }
}
export type ChopGame = ReturnType<typeof createChopGame>
