import { windowGlass } from './glass'
import { trails } from './trails'
import { createBeerTexture, paintBeerBrand } from './beers'
import { createCigPackTexture, paintCigaretteBrand } from './cigpacks'
import { createMatchboxTexture, paintMatchboxBrand } from './matchboxes'
import {
  createSpeakerTexture,
  paintSpeakerTexture,
  speakerSpot,
} from './speaker'
import { ground, waterline, yard } from './levels'
import { lampRGB } from './model'
import { rmbIntent } from './intent'
import { createHands } from './hands'
import { potSpot } from './carriers'
import type { Sound } from './audio'
import { Matrix, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import vertexSource from './surface.vert?raw'
import fragmentSource from './surface.frag?raw'
import { V } from './geometry'
import { Effects } from './effects'
import { PeeSystem, type PeeStepResult } from './pee'
import { SickSystem, GAG_TIME } from './sickness'
import { VomitSystem } from './vomit'
import { analyzeAir } from './airanalyzer'
import { stains as createStains } from './stains'
import { fireMap as createFireMap } from './firemap'
import { buildGuide } from './guide'
import { BreathingGame, type BreathMode } from './breathing'
import { ingredient } from './infusions'
import { furnish } from './room'
import { blend, fogParams } from './infusions'
import { rules } from './difficulty'
import { createScreenFx } from './postfx'
import {
  driftNoise,
  newLookSpring,
  stepLookSpring,
  stumbleRate,
  swayAmount,
} from './impairment'
import {
  dimensions,
  sky,
  clamp,
  smooth,
  walkArea,
  type Config,
  type Sauna,
} from './model'
export function createView(
  canvas: HTMLCanvasElement,
  c: Config,
  s: Sauna,
  sound: Sound,
  savePreferences: () => void,
) {
  const engine = new Engine(canvas, true, {
    stencil: false,
    preserveDrawingBuffer: false,
  })
  const scene = new Scene(engine),
    cam = new FreeCamera('eyes', V.Zero(), scene)
  cam.minZ = 0.025
  cam.maxZ = 90
  const m = new ShaderMaterial(
    'thermal light',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'normal', 'uv', 'color'],
      uniforms: [
        'world',
        'worldViewProjection',
        'eye',
        'room',
        'heater',
        'climate',
        'clockData',
        'options',
        'sim',
        'steamLayers',
        'plume',
        'ladleAim',
        'oil',
        'detail',
        'beerData',
        'fireFX',
        'scanFX',
        'airflow',
        'lampRGB',
        'perfume',
        'aeroAbsorb',
        'aeroOpts',
        'site',
        'experience',
        'weatherFX',
      ],
      samplers: [
        'cedar',
        'land',
        'grain',
        'stoneState',
        'tracks',
        'clearGlass',
        'stainsYard',
        'stainsRoom',
        'fireRoom',
        'beerTex',
        'speakerTex',
        'cigPackTex',
        'matchTex',
      ],
    },
  )
  m.backFaceCulling = false
  const tex = (name: string) =>
    new Texture(`${import.meta.env.BASE_URL}${name}.png`, scene)
  const noise = new Uint8Array(256 * 256)
  for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 256
  const grain = RawTexture.CreateRTexture(
    noise,
    256,
    256,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
    0,
  )
  grain.wrapU = grain.wrapV = Texture.WRAP_ADDRESSMODE
  // 256 bytes for the entire pile. Skip both packing and uploading on dry
  // frames, and use the original global sheen at Light steam detail.
  const stonePixels = new Uint8Array(8 * 8 * 4)
  const stoneTexture = RawTexture.CreateRGBATexture(
    stonePixels, 8, 8, scene, false, false, Texture.BILINEAR_SAMPLINGMODE,
  )
  stoneTexture.wrapU = stoneTexture.wrapV = Texture.CLAMP_ADDRESSMODE
  m.setTexture('stoneState', stoneTexture)
  const aimRing = new Vector4()
  const plume = new Vector4()
  let stoneDirty = false, nextStoneUpdate = 0
  function updateStones() {
    const g = s.grid
    const detailed = c.steamQuality > 0
    if (detailed && (stoneDirty || !g.sleeping) &&
        (s.time >= nextStoneUpdate || s.time < nextStoneUpdate - .1 || g.sleeping)) {
      for (let k = 0; k < g.mask.length; k++) {
        const i = 4 * (k + Math.floor(k / 7))
        stonePixels[i] = Math.round(255 * clamp(g.deficit[k] / 200))
        stonePixels[i + 1] = Math.round(255 * clamp(g.film[k] / 20 + g.boil[k] / 100))
      }
      stoneTexture.update(stonePixels)
      nextStoneUpdate = s.time + 1 / 15
      stoneDirty = !g.sleeping
    }
    const pm = hands.pourMode
    aimRing.set(pm.aimX, pm.aimZ, pm.aimHeat, pm.active && c.hints && s.loaded ? pm.blend : 0)
    plume.set(s.steamX, s.steamZ, clamp((detailed ? g.boilRate / 130 : 0) + s.snowVapor / 42), +detailed)
    m.setVector4('plume', plume).setVector4('ladleAim', aimRing)
  }
  const cedar = tex('cedar'),
    panoramas = ['lake', 'spring', 'summer', 'autumn'].map(tex)
  cedar.wrapU = cedar.wrapV = Texture.MIRROR_ADDRESSMODE
  cedar.anisotropicFilteringLevel = 4
  m.setTexture('grain', grain).setTexture('cedar', cedar)
  const prints = trails(scene, sound),
    glass = windowGlass(scene, c),
    stainMap = createStains(scene),
    fire = createFireMap(scene),
    beerTex = createBeerTexture(scene, c.beerBrand),
    cigPackTex = createCigPackTexture(scene, c.cigaretteBrand),
    matchTex = createMatchboxTexture(scene, c.matchboxBrand),
    speakerTex = createSpeakerTexture(scene, c.speakerColor)
  m.setTexture('clearGlass', glass.texture)
  m.setTexture('stainsYard', stainMap.yard)
  m.setTexture('stainsRoom', stainMap.room)
  m.setTexture('fireRoom', fire.room)
  m.setVector4('fireFX', new Vector4(0, 0, 0, 0))
  m.setVector4('scanFX', new Vector4(0, 0, 0, 0))
  m.setTexture('tracks', prints.texture)
  m.setTexture('beerTex', beerTex)
  m.setTexture('cigPackTex', cigPackTex)
  m.setTexture('matchTex', matchTex)
  m.setTexture('speakerTex', speakerTex)
  let land = yard(c.level),
    submersion = 0,
    knee = 0
  let floor = walkArea(c),
    props = furnish(c, m),
    effects = new Effects(scene, grain),
    seat = -1,
    drag = false,
    px = 0,
    py = 0,
    moved = 0,
    ventOpen = c.vent,
    draftOpen = c.draft,
    lookAvg = 0,
    spikes = 0,
    wasLocked = false,
    baseFov = 1.2,
    zoomRmb = false,
    zoomBlend = 0,
    smokeCamPitch = 0,
    smokeCamRoll = 0
  // Drunk control (IDEAS.md A4): look lag spring, stumbles, turn speed.
  const lookLag = newLookSpring()
  const screenFx = createScreenFx(cam, engine)
  let stumble = { t: 1, dx: 0, roll: 0 },
    slipLeft = 0,
    lastYaw = 0,
    lastPitch = 0,
    turn = { x: 0, y: 0 }
  /** Mouse look, routed through the lag spring while impaired. */
  function look(dYaw: number, dPitch: number) {
    if (s.impairControl > 0.15 && !s.paused) {
      lookLag.ex += dYaw
      lookLag.ey += dPitch
      return
    }
    cam.rotation.y += dYaw
    cam.rotation.x = clamp(cam.rotation.x + dPitch, -1.47, 1.47)
  }
  const keys = new Set<string>(),
    hands = createHands(cam, m, s, c, sound, glass, effects, (x, z, p, r) => {
      prints.paintPee(x, z, p, r)
      prints.flushDirty()
    }, stainMap, fire, prints.scoop, prints.peeAt),
    pee = new PeeSystem(),
    sick = new SickSystem(),
    vomit = new VomitSystem(),
    breathing = new BreathingGame(),
    stick = { x: 0, z: 0 }
  let radarOn = false,
    radarBlend = 0,
    scanRadius = 0,
    scanWaveAlpha = 0,
    scanClock = 0,
    fireToastCd = 0,
    flareSparkAcc = 0,
    wasFireActive = false
  let lastPee: PeeStepResult = {
    active: false,
    unzipped: false,
    boost: false,
    pressure: 0,
    surface: '',
    stoneHeat: 0,
    snowHits: [],
    floorHits: [],
    hitStonesNow: false,
    hitBucketNow: false,
    hitSnowPotNow: false,
    hitTubStoveNow: false,
    relieved: false,
    emptied: false,
    autoZipped: false,
  }
  const toasts: string[] = []
  let lastSplat = -1,
    stoneToast = 0
  const quips = [
    'Sauna 1, stomach 0.',
    'That löyly hit back.',
    'Lunch has left the cabin.',
    'Still better than the pea soup.',
    'Note to self: window seat next time.',
  ]
  const resize = () => {
    const aspect = innerWidth / innerHeight
    baseFov = aspect < 1 ? 1.42 : clamp(1.92 / aspect, 1.09, 1.32)
    cam.fov = baseFov
    engine.setHardwareScalingLevel(
      1 /
        (c.renderScale *
          (c.quality === 2 ? Math.min(devicePixelRatio, 1.75) : 1)),
    )
    engine.resize()
  }
  function home() {
    const { sx } = dimensions(c)
    seat = -1
    s.bathing =
      s.diving =
      s.swimming =
      s.outdoors =
      s.lowSeat =
      s.kneeling =
        false
    knee = 0
    submersion = 0
    zoomRmb = false
    zoomBlend = 0
    smokeCamPitch = 0
    smokeCamRoll = 0
    Object.assign(lookLag, newLookSpring())
    cam.rotationQuaternion = null
    cam.upVector.set(0, 1, 0)
    const { x, z } = floor.spawn
    cam.position.set(x, 1.44, z)
    cam.rotation.set(
      0.147,
      Math.atan2((innerWidth < innerHeight ? sx - 0.45 : 0.23) - x, 1.5 - z),
      0,
    )
  }
  home()
  resize()
  const rebuild = () => {
    hands.reset()
    prints.clear()
    stainMap.clear()
    fire.clear()
    s.indoorStain = s.peeStain = 0
    s.fireSpreadIntensity = 0
    s.fireChar = 0
    sick.reset()
    vomit.reset()
    breathing.stop()
    floor = walkArea(c)
    land = yard(c.level)
    s.clearTowels()
    pee.reset()
    props.entry.dispose()
    props.pot.dispose()
    props.snow.dispose()
    props.potWater.dispose()
    props.gear.dispose()
    props.speaker.dispose()
    props.exterior.dispose()
    props.bottles.forEach((b) => b.mesh.dispose())
    for (const o of [props.firebox, props.flap, props.vent, props.room])
      o.dispose()
    for (const o of [props.bucket, props.ladle, props.hatch, props.log])
      o.dispose()
    paintBeerBrand(beerTex, c.beerBrand)
    paintCigaretteBrand(cigPackTex, c.cigaretteBrand)
    paintMatchboxBrand(matchTex, c.matchboxBrand)
    paintSpeakerTexture(speakerTex, c.speakerColor)
    props = furnish(c, m)
    effects.cloud = []
    effects.clearSmoke()
    home()
  }
  window.addEventListener('resize', resize)
  const sit = (index: number) => {
    if (index < 0) {
      if (seat < 0) return
      const { x, z } = floor.landing(cam.position)
      seat = -1
      if (!floor.allowed(x, z)) return home()
      cam.position.set(x, 1.44, z)
      return
    }
    s.bathing = s.diving = s.kneeling = false
    const seats = dimensions(c).seats
    seat = index % seats.length
    const q = seats[seat]
    smokeCamPitch = 0
    smokeCamRoll = 0
    cam.rotationQuaternion = null
    cam.upVector.set(0, 1, 0)
    cam.position.set(q.x, q.height + 0.815, q.z)
    cam.rotation.set(0.19, q.yaw, 0)
    Object.assign(lookLag, newLookSpring())
  }
  const move = (dx: number, dz: number) => {
    if (s.incapacitated || s.bathing) return
    if (seat >= 0) sit(-1)
    const a = cam.rotation.y
    const p = cam.position,
      x = p.x + dz * Math.sin(a) + dx * Math.cos(a),
      z = p.z + dz * Math.cos(a) - dx * Math.sin(a)
    const steps = Math.max(1, Math.ceil(Math.hypot(x - p.x, z - p.z) / 0.07))
    const vx = (x - p.x) / steps,
      vz = (z - p.z) / steps
    for (let i = 0; i < steps; i++) {
      if (floor.allowed(p.x + vx, p.z, s.doorOpen)) p.x += vx
      if (floor.allowed(p.x, p.z + vz, s.doorOpen)) p.z += vz
    }
  }
  let tap = (target: string) => {}
  let pointer: { x: number; y: number } | undefined
  function lookRay(x: number, y: number) {
    const h = Math.tan(cam.fov * 0.5)
    return cam
      .getDirection(
        new V(
          ((2 * x - innerWidth) * h) / innerHeight,
          (1 - (2 * y) / innerHeight) * h,
          1,
        ),
      )
      .normalize()
  }
  function overStove() {
    if (s.outdoors || (!hands.active && (!pointer || drag))) return false
    const dir = hands.active
      ? cam.getDirection(V.Forward())
      : lookRay(pointer!.x, pointer!.y)
    const { sx, sz } = dimensions(c)
    const eye = cam.position
    // Intersect the actual stove body and basket, leaving the flue alone.
    let near = 0,
      far = Infinity
    for (const [offset, d, half] of [
      [sx - eye.x, dir.x, 0.46],
      [0.64 - eye.y, dir.y, 0.535],
      [sz - eye.z, dir.z, 0.49],
    ]) {
      if (Math.abs(d) < 0.00001) {
        if (Math.abs(offset) > half) return false
        continue
      }
      const a = (offset - half) / d,
        b = (offset + half) / d
      near = Math.max(near, Math.min(a, b))
      far = Math.min(far, Math.max(a, b))
    }
    return near < far
  }
  function overTubStove() {
    if (!s.outdoors || (!hands.active && (!pointer || drag))) return false
    const dir = hands.active
      ? cam.getDirection(V.Forward())
      : lookRay(pointer!.x, pointer!.y)
    const { stove } = land
    const eye = cam.position
    let near = 0,
      far = Infinity
    for (const [offset, d, half] of [
      [stove.x - eye.x, dir.x, 0.4],
      [0.54 - eye.y, dir.y, 0.48],
      [stove.z - eye.z, dir.z, 0.44],
    ]) {
      if (Math.abs(d) < 0.00001) {
        if (Math.abs(offset) > half) return false
        continue
      }
      const a = (offset - half) / d,
        b = (offset + half) / d
      near = Math.max(near, Math.min(a, b))
      far = Math.min(far, Math.max(a, b))
    }
    return near < far && near < 5.5
  }
  function rayBoxHit(
    eye: V,
    dir: V,
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
  ) {
    let near = 0,
      far = Infinity
    for (const [offset, d, half] of [
      [cx - eye.x, dir.x, hx],
      [cy - eye.y, dir.y, hy],
      [cz - eye.z, dir.z, hz],
    ]) {
      if (Math.abs(d) < 0.00001) {
        if (Math.abs(offset) > half) return -1
        continue
      }
      const a = (offset - half) / d,
        b = (offset + half) / d
      near = Math.max(near, Math.min(a, b))
      far = Math.min(far, Math.max(a, b))
    }
    return near < far ? near : -1
  }
  function overBucket(): 'water' | 'snow' | '' {
    if (!hands.active && (!pointer || drag)) return ''
    const dir = hands.active
      ? cam.getDirection(V.Forward())
      : lookRay(pointer!.x, pointer!.y)
    const eye = cam.position
    const maxDist = hands.active ? 3.8 : Infinity
    const room = dimensions(c)
    let best: 'water' | 'snow' | '' = ''
    let bestDist = maxDist
    if (!s.outdoors) {
      const d = rayBoxHit(eye, dir, room.bx, 0.63, room.bz, 0.26, 0.24, 0.26)
      if (d >= 0 && d < bestDist) {
        best = 'water'
        bestDist = d
      }
    }
    if (s.pot.location !== 'held' && s.outdoors === (s.pot.location === 'porch')) {
      const sp = potSpot(room, s.pot.location)
      const d = rayBoxHit(eye, dir, sp.x, sp.y + 0.01, sp.z, 0.21, 0.17, 0.21)
      if (d >= 0 && d < bestDist) {
        best = 'snow'
        bestDist = d
      }
    }
    return best
  }
  canvas.onpointerleave = () => {
    pointer = undefined
  }
  let drawing = false,
    smokeLmb = false,
    smokeRmb = false,
    smokeLmbAt = 0,
    beerLmb = false,
    ladleLmb = false,
    cancelledLadle = false,
    chopLmb = false,
    beerRmb = false,
    beerLmbAt = 0,
    beerRmbAt = 0,
    peeLmb = false,
    peeRmb = false,
    rmbWipe = false,
    breathLmb = false,
    gagLmb = false,
    snowLmb = false,
    waving = false,
    cleaning = false,
    extLmb = false,
    penMode: 'finger' | 'palm' = 'finger'
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault()
  })
  window.addEventListener('pointerup', (e) => {
    if (e.button === 2) {
      if (peeRmb) {
        peeRmb = false
        pee.setBoost(false)
      }
      if (zoomRmb) zoomRmb = false
      endRmbWipe()
      if (beerRmb) {
        beerRmb = false
        hands.beerDrink(false, 'left')
      }
    }
    if (e.button === 0) {
      snowLmb = false
      hands.carrier.stop()
      if (breathLmb) breathing.pressUp()
      breathLmb = false
      gagLmb = false
      if (waving) hands.holdAir('wave', false)
      waving = false
      cleaning = false
      if (extLmb) {
        extLmb = false
        hands.setExtinguishing(false)
      }
      if (ladleLmb) {
        ladleLmb = false
        hands.pourMode.cancel()
        drag = false
      }
      if (chopLmb) {
        chopLmb = false
        hands.chopHold(false)
      }
      if (peeLmb) {
        peeLmb = false
        pee.setHeld(false, s)
      }
      if (beerLmb) {
        beerLmb = false
        hands.beerDrink(false, 'right')
      }
    }
  })
  document.addEventListener('pointerlockchange', () => {
    wasLocked = false
    lookAvg = 0
    spikes = 0
    if (document.pointerLockElement === canvas) drag = false
    else {
      cleaning = waving = false
      hands.cancelAir()
    }
  })
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return
    if (zoomRmb && (e.buttons & 2) === 0) zoomRmb = false
    if (rmbWipe && (e.buttons & 2) === 0) endRmbWipe()
    const mx = e.movementX,
      my = e.movementY
    if (!Number.isFinite(mx) || !Number.isFinite(my)) return
    const size = Math.hypot(mx, my)
    // Chrome on Windows sometimes reports one huge bogus delta while the
    // pointer is locked (the first event after locking, and stray jumps when
    // the hidden cursor is re-centred). Drop only real outlier jumps.
    if (!wasLocked) {
      wasLocked = true
      lookAvg = 0
      if (size > 40) return
    }
    if (size > 70 && size > lookAvg * 5 + 45 && spikes < 2) {
      spikes++
      return
    }
    spikes = 0
    lookAvg = lookAvg * 0.6 + size * 0.4
    hands.chopWiggle(mx, my, !!(e.buttons & 2))
    const sens = 0.00235 * c.sensitivity * lookScale() * hands.chopLook()
    // Over the stove in pour mode the ladle takes the motion first.
    const [lx, ly] = hands.active
      ? hands.pourMode.look(mx, my, lookScale())
      : [mx, my]
    look(lx * sens, ly * sens)
  })
  function pen(x: number, y: number) {
    const dir =
      document.pointerLockElement === canvas
        ? cam.getDirection(V.Forward())
        : lookRay(x, y)
    return hands.draw(dir, penMode)
  }
  function finishDrawing() {
    drawing = false
    glass.end()
  }
  /** End an RMB wipe press (the press stays a wipe for its whole duration). */
  function endRmbWipe() {
    if (!rmbWipe) return
    rmbWipe = false
    penMode = 'finger'
    drag = false
    finishDrawing()
  }
  function triggerFightGag() {
    if (c.sicknessMode < 2) return false
    const hadGag = sick.gag > 0
    const ok = sick.fightDown(c)
    if (ok) {
      sound.gulp()
      toasts.push(
        sick.gagStreak > 1
          ? `Swallowed it down! (×${sick.gagStreak} · next is harder)`
          : 'Swallowed it down!',
      )
    } else if (hadGag) {
      sound.retch()
      toasts.push('Missed it… losing the fight!')
    }
    return ok
  }
  canvas.onpointerdown = (e) => {
    if (e.button === 0 && hands.active && sick.qteSnapshot().active) {
      gagLmb = true
      sound.start()
      triggerFightGag()
      return
    }
    if (e.button === 0 && hands.active && breathing.active) {
      breathLmb = true
      if (!document.pointerLockElement) canvas.setPointerCapture(e.pointerId)
      if (!s.paused) breathing.pressDown()
      return
    }
    if (e.button === 0) cancelledLadle = false
    if (hands.active && pee.unzipped) {
      if (e.button === 2) {
        e.preventDefault()
        peeRmb = true
        zoomRmb = false
        sound.start()
        pee.setBoost(true)
        return
      }
      if (e.button === 0) {
        sound.start()
        const requestingLock =
          e.pointerType === 'mouse' &&
          !document.pointerLockElement &&
          !document.body.classList.contains('explorePanel')
        if (requestingLock) {
          try {
            Promise.resolve(canvas.requestPointerLock()).catch(() => {})
          } catch {}
        }
        peeLmb = true
        pee.setHeld(true, s)
        drag = true
        px = e.clientX
        py = e.clientY
        moved = 0
        if (!document.pointerLockElement && !requestingLock)
          canvas.setPointerCapture(e.pointerId)
        return
      }
    }
    if (e.button === 2) {
      e.preventDefault()
      if (hands.active && hands.chop.phase === 'stuck') {
        if (!document.pointerLockElement) canvas.setPointerCapture(e.pointerId)
        return
      }
      if (hands.active && hands.holding !== 'cigarette' && hands.offhand) {
        sound.start()
        if (hands.offhand === 'beer') {
          beerRmb = true
          beerRmbAt = performance.now()
          hands.beerDrink(true, 'left')
        } else {
          hands.useOffhand()
        }
        return
      }
      if (
        hands.active &&
        hands.holding === 'cigarette' &&
        (smokeLmb || hands.smokeState().lung > 0.005)
      ) {
        smokeRmb = true
        zoomRmb = false
        sound.start()
        hands.smokeExhale(true)
        return
      }
      // Foggy glass within arm's reach turns the press into a wide palm wipe.
      const aim =
        document.pointerLockElement === canvas
          ? cam.getDirection(V.Forward())
          : lookRay(e.clientX, e.clientY)
      const wipeable = hands.active && hands.canWipeAt(aim)
      if (
        rmbIntent({
          active: hands.active,
          peeUnzipped: pee.unzipped,
          offhand: hands.offhand,
          holding: hands.holding,
          smokeLung: hands.smokeState().lung,
          smokeInhaling: smokeLmb,
          paneHit: wipeable,
          paneDist: 0,
          rmbWipe: c.rmbWipe,
        }) === 'wipe'
      ) {
        rmbWipe = true
        penMode = 'palm'
        zoomRmb = false
        sound.start()
        const requestingLock =
          e.pointerType === 'mouse' &&
          !document.pointerLockElement &&
          !document.body.classList.contains('explorePanel')
        if (requestingLock) {
          try {
            Promise.resolve(canvas.requestPointerLock()).catch(() => {})
          } catch {}
        }
        drawing = pen(e.clientX, e.clientY)
        drag = true
        px = e.clientX
        py = e.clientY
        moved = 0
        if (!document.pointerLockElement && !requestingLock)
          canvas.setPointerCapture(e.pointerId)
        return
      }
      zoomRmb = true
      return
    }
    const preCleanDir =
      document.pointerLockElement === canvas
        ? cam.getDirection(V.Forward())
        : lookRay(e.clientX, e.clientY)
    if (e.button === 0 && hands.active && hands.holding === 'extinguisher') {
      extLmb = true
      drag = true
      px = e.clientX
      py = e.clientY
      moved = 0
      sound.start()
      if (s.extinguisherCharge <= 0.005) {
        toasts.push('Extinguisher empty · Mount on wall bracket to refill')
      }
      if (
        e.pointerType === 'mouse' &&
        !document.pointerLockElement &&
        !document.body.classList.contains('explorePanel')
      ) {
        try {
          Promise.resolve(canvas.requestPointerLock()).catch(() => {})
        } catch {}
      }
      return
    }
    if (
      e.button === 0 &&
      e.pointerType === 'mouse' &&
      hands.active &&
      hands.holding === 'water' &&
      !hands.canClean(preCleanDir) &&
      hands.pourMode.press(e.timeStamp)
    ) {
      ladleLmb = true
      drag = true
      px = e.clientX
      py = e.clientY
      moved = 0
      sound.start()
      if (
        e.pointerType === 'mouse' &&
        !document.pointerLockElement &&
        !document.body.classList.contains('explorePanel')
      ) {
        try {
          Promise.resolve(canvas.requestPointerLock()).catch(() => {})
        } catch {}
      }
      return
    }
    if (e.button === 0 && hands.active && hands.chopHold(true)) {
      // Axe on the block: hold LMB to wind up, release to strike.
      chopLmb = true
      sound.start()
      if (
        e.pointerType === 'mouse' &&
        !document.pointerLockElement &&
        !document.body.classList.contains('explorePanel')
      ) {
        try {
          Promise.resolve(canvas.requestPointerLock()).catch(() => {})
        } catch {}
      }
      return
    }
    if (hands.active && hands.holding === 'cigarette') {
      if (e.button === 0 && !hands.aimingWorld()) {
        smokeLmb = true
        smokeLmbAt = performance.now()
        sound.start()
        hands.smokeInhale(true)
      }
    }
    if (hands.active && hands.holding === 'beer') {
      if (e.button === 0 && !hands.aimingWorld()) {
        beerLmb = true
        beerLmbAt = performance.now()
        sound.start()
        hands.beerDrink(true, 'right')
      }
    }
    if (e.button !== 0) return
    const requestingLock =
      hands.active &&
      e.pointerType === 'mouse' &&
      !document.pointerLockElement &&
      !document.body.classList.contains('explorePanel')
    if (requestingLock) {
      try {
        Promise.resolve(canvas.requestPointerLock()).catch(() => {})
      } catch {}
    }
    const cleanDir =
      document.pointerLockElement === canvas
        ? cam.getDirection(V.Forward())
        : lookRay(e.clientX, e.clientY)
    if (hands.active && hands.canClean(cleanDir)) {
      // Scrub or rinse a stain for as long as LMB is held.
      cleaning = true
      sound.start()
      pointer = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : undefined
      drag = true
      px = e.clientX
      py = e.clientY
      moved = 0
      if (!document.pointerLockElement && !requestingLock)
        canvas.setPointerCapture(e.pointerId)
      return
    }
    snowLmb = hands.beginSnow()
    if (snowLmb) sound.start()
    drawing = !snowLmb && pen(e.clientX, e.clientY)
    waving = !drawing && hands.holdAir('wave', true)
    if (waving) sound.start()
    drag = true
    px = e.clientX
    py = e.clientY
    moved = 0
    if (!document.pointerLockElement && !requestingLock)
      canvas.setPointerCapture(e.pointerId)
  }
  const lookScale = () =>
    clamp(Math.tan(cam.fov * 0.5) / Math.tan(baseFov * 0.5), 0.3, 1)
  canvas.onpointermove = (e) => {
    if (zoomRmb && (e.buttons & 2) === 0) zoomRmb = false
    if (rmbWipe && (e.buttons & 2) === 0) endRmbWipe()
    if (document.pointerLockElement === canvas) return
    pointer =
      e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : undefined
    if (drawing) {
      pen(e.clientX, e.clientY)
      return
    }
    wasLocked = false
    if (hands.chop.phase === 'stuck' && (e.buttons & 2)) {
      hands.chopWiggle(e.movementX, e.movementY, true)
      return
    }
    if (!drag) return
    const x = e.clientX - px,
      y = e.clientY - py
    moved += Math.abs(x) + Math.abs(y)
    if (smokeLmb && moved > 8) {
      smokeLmb = false
      hands.smokeInhale(false)
    }
    if (beerLmb && moved > 8) {
      beerLmb = false
      hands.beerDrink(false, 'right')
    }
    px = e.clientX
    py = e.clientY
    if (ladleLmb) {
      const [lx, ly] = hands.pourMode.look(x, y, lookScale())
      const sens = 0.00235 * c.sensitivity * lookScale()
      look(lx * sens, ly * sens)
      return
    }
    hands.chopWiggle(-x, -y)
    const sens = 0.003 * c.sensitivity * lookScale() * hands.chopLook()
    look(-x * sens, -y * sens)
  }
  canvas.onpointerup = (e) => {
    if (e.button === 0 && gagLmb) {
      gagLmb = false
      return
    }
    if (e.button === 0 && snowLmb) {
      hands.carrier.stop()
      drag = snowLmb = false
      return
    }
    if (e.button === 0 && breathLmb) return
    if (e.button === 0 && cancelledLadle) return
    if (e.button === 0 && chopLmb) {
      chopLmb = false
      hands.chopHold(false)
      drag = false
      return
    }
    if (e.button === 0 && ladleLmb) {
      ladleLmb = false
      if (hands.pourMode.release(e.timeStamp) && hands.holding === 'water') hands.use()
      drag = false
      return
    }
    if (e.button === 2 && peeRmb) {
      peeRmb = false
      pee.setBoost(false)
      return
    }
    if (e.button === 0 && peeLmb) {
      peeLmb = false
      pee.setHeld(false, s)
      drag = false
      return
    }
    if (e.button === 2) {
      if (zoomRmb) zoomRmb = false
      if (rmbWipe) {
        endRmbWipe()
        return
      }
      if (beerRmb) {
        beerRmb = false
        hands.beerDrink(false, 'left')
        if (performance.now() - beerRmbAt < 180) hands.beerQuickDrink('left')
        return
      }
      if (smokeRmb) {
        smokeRmb = false
        hands.smokeExhale(false)
      }
      return
    }
    if (e.button === 0 && smokeLmb) {
      smokeLmb = false
      hands.smokeInhale(false)
      drag = false
      if (moved <= 6 && performance.now() - smokeLmbAt < 170) {
        hands.use()
      }
      return
    }
    if (e.button === 0 && beerLmb) {
      beerLmb = false
      hands.beerDrink(false, 'right')
      drag = false
      if (moved <= 6 && performance.now() - beerLmbAt < 180) {
        hands.beerQuickDrink('right')
      }
      return
    }
    drag = false
    if (extLmb) {
      extLmb = false
      hands.setExtinguishing(false)
      return
    }
    if (waving) {
      waving = false
      hands.holdAir('wave', false)
      return
    }
    if (cleaning) {
      cleaning = false
      return
    }
    if (drawing) {
      finishDrawing()
      return
    }
    if (e.button !== 0 || moved > 6) return
    if (hands.active) {
      hands.use()
      return
    }
    const ray = {
      origin: cam.position,
      direction: lookRay(e.clientX, e.clientY),
    }
    const { sx, sz, bx, bz } = dimensions(c)
    const sp = speakerSpot(c)
    const hit = (x: number, y: number, z: number, r: number) =>
      V.Cross(ray.direction, new V(x, y, z).subtract(ray.origin)).length() <
        r && V.Dot(ray.direction, new V(x, y, z).subtract(ray.origin)) > 0
    tap(
      c.speaker && hit(sp.x, sp.y + 0.08, sp.z, 0.26)
        ? 'music'
        : hit(bx, 0.74, bz, 0.33)
          ? 'bucket'
          : hit(sx, 0.68, sz, 0.59)
            ? 'stove'
            : '',
    )
  }
  canvas.onpointercancel = () => {
    hands.carrier.stop()
    snowLmb = false
    cancelledLadle = ladleLmb
    ladleLmb = false
    hands.pourMode.cancel()
    drag = false
    zoomRmb = false
    if (breathLmb) breathing.pressUp()
    breathLmb = gagLmb = cleaning = waving = false
    hands.cancelAir()
    endRmbWipe()
    if (smokeLmb) {
      smokeLmb = false
      hands.smokeInhale(false)
    }
    if (smokeRmb) {
      smokeRmb = false
      hands.smokeExhale(false)
    }
    if (beerLmb) {
      beerLmb = false
      hands.beerDrink(false, 'right')
    }
    if (beerRmb) {
      beerRmb = false
      hands.beerDrink(false, 'left')
    }
    if (peeLmb) {
      peeLmb = false
      pee.setHeld(false, s)
    }
    if (peeRmb) {
      peeRmb = false
      pee.setBoost(false)
    }
    finishDrawing()
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!hands.active) return
      const dose = c.dose
      if (hands.adjust(-Math.sign(e.deltaY))) e.preventDefault()
      if (c.dose !== dose) savePreferences()
    },
    { passive: false },
  )
  window.onblur = () => {
    hands.carrier.stop()
    snowLmb = false
    breathing.stop()
    hands.holdDry(false)
    hands.cancelPlacement()
    hands.chop.cancel()
    drag = false
    zoomRmb = false
    if (breathLmb) breathing.pressUp()
    breathLmb = gagLmb = cleaning = waving = false
    hands.cancelAir()
    endRmbWipe()
    keys.clear()
    smokeLmb = false
    smokeRmb = false
    beerLmb = false
    beerRmb = false
    peeLmb = false
    peeRmb = false
    if (chopLmb) {
      chopLmb = false
      hands.chopHold(false)
    }
    if (ladleLmb) {
      cancelledLadle = true
      ladleLmb = false
      hands.pourMode.cancel()
    }
    hands.smokeInhale(false)
    hands.smokeExhale(false)
    hands.beerDrink(false)
    hands.releaseThrow()
    pee.setHeld(false, s)
    pee.setBoost(false)
    finishDrawing()
  }
  let last = performance.now(),
    ready = false
  const run = (onframe: (dt: number) => void, onTap: typeof tap) => {
    tap = onTap
    engine.runRenderLoop(() => {
      const now = performance.now(),
        dt = Math.min(0.12, (now - last) / 1000)
      last = now
      if (document.hidden) return
      const pass = hands.doorPass
      // Restore an invalid position to the entry aisle while preserving the view.
      if (
        !pass &&
        seat < 0 &&
        !s.bathing &&
        !floor.allowed(cam.position.x, cam.position.z, s.doorOpen)
      ) {
        const p = floor.spawn
        if (floor.allowed(p.x, p.z)) cam.position.set(p.x, cam.position.y, p.z)
        else {
          const { x, y } = cam.rotation
          home()
          cam.rotation.set(x, y, 0)
        }
      }
      if (ready)
        for (let left = dt; left > 0; left -= 1 / 60)
          s.step(Math.min(left, 1 / 60), c)
      if (s.hiss) {
        // Water just hit the stones: burst of steam (and a temperature-tuned crack).
        const hit = s.hiss
        s.hiss = null
        if (hit.snow) {
          effects.hissBurst(hit.snow.x, 1.16, hit.snow.z, hit.evaporated, hit.temp, hit.snow.mix)
        } else {
          const x = hit.cell === undefined ? s.grid.cx + .06 : s.grid.cellX(hit.cell)
          const z = hit.cell === undefined ? s.grid.cz - .1 : s.grid.cellZ(hit.cell)
          effects.hissBurst(x, 1.09, z, hit.evaporated, s.stoneTempAt(x, z))
        }
        if (c.aromaFx > 0) sound.hiss(hit.power, hit.temp)
      }
      const axis = (a: string, b: string) =>
        Number(keys.has(a)) - Number(keys.has(b))
      const x = axis('KeyD', 'KeyA') + stick.x,
        z = axis('KeyW', 'KeyS') + stick.z
      const prevX = cam.position.x,
        prevZ = cam.position.z
      const stride =
        ((s.swimming ? 0.62 : s.kneeling ? 0.46 : 1) *
          (1 - hands.logs * 0.065) *
          (hands.holding === 'round' ? 0.93 : 1) *
          s.pace *
          ((keys.has('ShiftLeft') ? 1.98 : 1.24) * dt)) /
        Math.max(1, Math.hypot(x, z))
      let quickDoorAngle: number | null = null
      let doorBob = 0
      if (pass) {
        if (!s.paused) pass.t += dt
        const openF = smooth(pass.t / 0.28)
        const closeF = 1 - smooth((pass.t - 0.68) / 0.36)
        quickDoorAngle = s.doorOpen ? null : -1.12 * openF * closeF
        if (!s.doorOpen && pass.t >= 0.22 && !pass.vented) {
          pass.vented = true
          s.quickDoorVent(c)
          sound.burst(
            1150,
            0.42,
            0.14 * clamp(s.ceilingSteam + s.mist + 0.2),
          )
        }
        const u = smooth((pass.t - 0.12) / 0.68)
        cam.position.x = pass.fromX + (pass.toX - pass.fromX) * u
        cam.position.z = pass.fromZ + (pass.toZ - pass.fromZ) * u
        doorBob = 0.022 * Math.sin(u * Math.PI * 2)
        if (pass.t >= pass.dur) {
          if (floor.allowed(pass.toX, pass.toZ, false)) {
            cam.position.x = pass.toX
            cam.position.z = pass.toZ
          } else {
            cam.position.x = floor.spawn.x
            cam.position.z = floor.spawn.z
          }
          if (!s.doorOpen) {
            sound.tone(185, 0.16, 0.06, 0, false, 0.01, 95)
            sound.burst(420, 0.12, 0.18)
          }
          hands.clearDoorPass()
          quickDoorAngle = s.doorOpen ? null : 0
        }
      } else if ((x || z) && !s.paused && slipLeft <= 0) {
        const imp = s.impairControl
        const drift = driftNoise(s.time) * 0.25 * imp
        move((x + drift) * stride, z * stride)
        // Stumbles: Poisson events while moving, a shove sideways and a roll kick.
        const sprint = keys.has('ShiftLeft')
        if (
          c.drunkStumble &&
          stumble.t >= 0.25 &&
          Math.random() < stumbleRate(imp, sprint) * dt
        ) {
          const { sx, sz } = dimensions(c)
          const near = !s.outdoors && Math.hypot(cam.position.x - sx, cam.position.z - sz) < 1
          // Lateral (camera-right) direction; near the stove, lean away from it.
          let side = Math.random() < 0.5 ? -1 : 1
          if (near) {
            const a = cam.rotation.y
            const rx = Math.cos(a),
              rz = -Math.sin(a)
            side = (cam.position.x - sx) * rx + (cam.position.z - sz) * rz >= 0 ? 1 : -1
          }
          stumble = { t: 0, dx: side * 0.35, roll: side * 0.06 }
          sound.burst(380, 0.16, 0.2)
          sound.burst(820, 0.09, 0.08, 0.05)
          if (imp > 0.85 && !s.outdoors && s.wet > 0.4 && Math.random() < 0.2) {
            slipLeft = 1.5
            s.kneeling = true
            sound.burst(240, 0.35, 0.3, 0.08)
            s.events.push({ kind: 'slip' })
          }
        }
      }
      if (slipLeft > 0 && !s.paused) {
        slipLeft -= dt
        if (slipLeft <= 0) s.kneeling = false
      }
      if (stumble.t < 0.25 && !s.paused) {
        const d = Math.min(dt, 0.25 - stumble.t)
        stumble.t += d
        move((stumble.dx * d) / 0.25, 0)
      }
      // The look-lag spring chases the mouse (underdamped when drunk).
      if (lookLag.ex || lookLag.ey || lookLag.vx || lookLag.vy) {
        const m = stepLookSpring(lookLag, s.impairControl, dt)
        cam.rotation.y += m.dx
        cam.rotation.x = clamp(cam.rotation.x + m.dy, -1.47, 1.47)
      }
      const arrowRate = dt * lookScale()
      cam.rotation.y += arrowRate * axis('ArrowRight', 'ArrowLeft')
      cam.rotation.x = clamp(
        cam.rotation.x + arrowRate * axis('ArrowDown', 'ArrowUp'),
        -1.47,
        1.47,
      )
      const { w, rear, door, seats, sx, sz, bx, bz } = dimensions(c),
        { day, gold, weather } = sky(c)
      const p = cam.position
      const distance = Math.hypot(p.x - prevX, p.z - prevZ)
      s.outdoors = p.z < rear || p.z > 2 || Math.abs(p.x) > w
      const porch = p.z < rear && p.z >= rear - 1.98 && Math.abs(p.x) < w + 0.21
      const terrain = s.outdoors && !porch ? ground(land, p.x, p.z) : 0
      const wasSwimming = s.swimming
      s.swimming = !s.bathing && terrain < waterline - 1.09
      if (!s.swimming) s.diving = false
      if (wasSwimming !== s.swimming) {
        sound.burst(950, 0.89, 0.52)
        if (s.swimming) {
          const temp = s.waterTemp(c)
          if (temp <= 4) s.events.push({ kind: 'iceDip', temp })
          // The gasp: a sharp inhale, then fast shallow breaths.
          const shock = s.enterWater(c, temp)
          if (shock > 0.3) {
            sound.burst(2300, 0.42, 0.22 * shock, 0.05, 0.02)
            for (let i = 0; i < 4; i++)
              sound.burst(1500, 0.18, 0.07 * shock, 0.6 + i * 0.42, 0.03)
          }
          const sobered = s.coldPlunge(c)
          if (sobered > 0.05) {
            sound.burst(1450, 0.48, 0.18, 0.08)
          }
        }
      }
      s.lowSeat = seat >= 0 && seats[seat]?.height < 0.6
      // Body inputs: metabolism, towel insulation, snow, head position.
      s.activity = s.swimming
        ? 'swim'
        : hands.prep || hands.swing >= 0
          ? 'chop'
          : seat >= 0 || s.kneeling || s.bathing
            ? 'seated'
            : distance > 0.0001
              ? keys.has('ShiftLeft')
                ? 'sprint'
                : 'walk'
              : 'stand'
      s.insulation = s.outdoors && hands.holding === 'towel' ? 0.08 : 0
      s.onSnow =
        s.outdoors && !porch && !s.swimming && !s.bathing && (c.season === 0 || weather === 2)
      s.head.x = p.x
      s.head.y = p.y
      s.head.z = p.z
      const simDt = s.paused ? 0 : dt
      if (s.swimming || s.bathing || seat >= 0 || !hands.active)
        s.kneeling = false
      knee += (Number(s.kneeling) - knee) * (1 - Math.exp(-simDt * 9))
      submersion +=
        (Number(s.diving) * 1.13 - submersion) * (1 - Math.exp(-simDt * 4))
      const head = s.bathing
        ? 1.27
        : seat >= 0
          ? seats[seat].height + 0.815
          : Math.max(
              terrain + 1.44 - 0.65 * knee,
              waterline + 0.35 - submersion,
            )
      p.y =
        head +
        doorBob +
        (c.motion
          ? (s.swimming || s.bathing ? 0.033 : 0.004) * Math.sin(s.time * 1.94)
          : 0)
      if (c.motion) p.y += 0.026 * breathing.camBreath
      if (s.shiver > 0.24 && c.motion && !s.paused)
        p.y += Math.sin(s.time * 21) * 0.008 * (s.shiver - 0.24) * c.fxShake
      // Subtle breathing focus, drinking head tilt, cough shake & gentle alcohol sway.
      const st = hands.smokeState()
      const bs = hands.beerState()
      if (s.pendingHiccup) {
        s.pendingHiccup = false
        sound.tone(360, 0.06, 0.038, 0, false, 0.008, 610)
        sound.burst(1100, 0.045, 0.055, 0.015)
      }
      // Visual sway: impairment, overheating and blood-loss dizziness, comfort-scaled.
      const drunkCurve =
        c.motion && !s.paused
          ? clamp(
              swayAmount(s.impair * c.drunkVision) +
                s.heatOver * 0.6 +
                0.6 * smooth((sick.nausea - 0.3) / 0.7) * Number(c.sicknessMode > 0) +
                0.7 * smooth((0.55 - s.blood) / 0.4),
              0,
              1.3,
            ) * c.fxSway
          : 0
      // Coughs from smoking and from the sickness system share one camera jolt.
      const coughPulse = Math.max(st.coughPulse, sick.coughPulse)
      const gagDip =
        c.motion && sick.gag > 0
          ? 0.18 * smooth((GAG_TIME - sick.gag) / 0.35)
          : c.motion && vomit.active
            ? 0.13
            : 0
      const ck = c.motion && c.chopFx ? hands.chopKick : { pitch: 0, roll: 0 }
      const chopKicking = Math.abs(ck.pitch) + Math.abs(ck.roll) > 0.0005
      const drunkSwayPitch =
        (0.013 * Math.sin(s.time * 0.78) + 0.007 * Math.cos(s.time * 1.41)) *
        drunkCurve
      const drunkSwayRoll =
        (0.024 * Math.sin(s.time * 0.92) + 0.014 * Math.sin(s.time * 1.63)) *
        drunkCurve
      const coughingNow = c.motion && !s.paused && coughPulse > 0.015
      const activeMotion =
        coughingNow ||
        drunkCurve > 0.01 ||
        bs.pose > 0.01 ||
        s.hiccupPulse > 0.01 ||
        stumble.t < 0.25 ||
        chopKicking
      const targetPitch =
        c.motion && !s.paused
          ? coughPulse * 0.055 +
            gagDip -
            st.inhalePose * 0.012 -
            bs.pose * 0.046 +
            drunkSwayPitch -
            s.hiccupPulse * 0.024 +
            ck.pitch
          : 0
      const targetRoll =
        c.motion && !s.paused
          ? clamp(
              (coughingNow
                ? coughPulse * 0.024 * Math.sin(s.time * 29)
                : 0) +
                drunkSwayRoll +
                (c.motion && stumble.t < 0.25
                  ? stumble.roll * Math.sin((stumble.t / 0.25) * Math.PI) * c.fxShake
                  : 0) +
                ck.roll,
              -0.075,
              0.075,
            )
          : 0
      const rollDt = activeMotion ? simDt : dt
      const nextPitch =
        smokeCamPitch +
        (targetPitch - smokeCamPitch) * (1 - Math.exp(-rollDt * 14))
      let nextRoll =
        smokeCamRoll +
        (targetRoll - smokeCamRoll) * (1 - Math.exp(-rollDt * 14))
      if (!activeMotion && Math.abs(nextRoll) < 0.0008) nextRoll = 0
      nextRoll = clamp(Number.isFinite(nextRoll) ? nextRoll : 0, -0.08, 0.08)
      // Smart camera horizon & orientation guards (never allow diagonal/tilted lock or NaN).
      cam.rotationQuaternion = null
      cam.upVector.set(0, 1, 0)
      if (!Number.isFinite(cam.rotation.x)) cam.rotation.x = 0
      if (!Number.isFinite(cam.rotation.y)) cam.rotation.y = 0
      const pitchDelta = Number.isFinite(nextPitch - smokeCamPitch)
        ? nextPitch - smokeCamPitch
        : 0
      cam.rotation.x = clamp(cam.rotation.x + pitchDelta, -1.47, 1.47)
      cam.rotation.z = nextRoll
      smokeCamPitch = Number.isFinite(nextPitch) ? nextPitch : 0
      smokeCamRoll = nextRoll
      if (c.motion && !s.paused && coughPulse > 0.02) {
        p.y -= coughPulse * 0.024
      }
      if (c.motion && !s.paused && s.hiccupPulse > 0.02) {
        p.y += s.hiccupPulse * 0.018
      }
      const zoomTarget = zoomRmb ? 1 : 0
      zoomBlend += (zoomTarget - zoomBlend) * (1 - Math.exp(-dt * 9.5))
      if (Math.abs(zoomTarget - zoomBlend) < 0.0005) zoomBlend = zoomTarget
      const zoomFactor = 1 - 0.56 * zoomBlend
      const drunkFov =
        1 + 0.026 * Math.sin(s.time * 0.85) * drunkCurve * (1 - zoomBlend * 0.85)
      cam.fov = clamp(
        baseFov *
          zoomFactor *
          drunkFov *
          (1 - (c.motion ? 0.026 * st.inhalePose + 0.036 * breathing.camBreath : 0)),
        0.32,
        1.55,
      )
      const cover = prints.update(
        c,
        s,
        simDt,
        p,
        cam.rotation.y,
        distance,
        weather,
        s.outdoors && !porch && !s.bathing,
      )
      const dir = cam.getDirection(V.Forward())
      const pvx = simDt > 0.0001 ? (p.x - prevX) / simDt : 0
      const pvz = simDt > 0.0001 ? (p.z - prevZ) / simDt : 0
      if (!hands.active && (pee.unzipped || pee.held)) {
        peeLmb = false
        peeRmb = false
        pee.setUnzipped(false, s)
      }
      lastPee = pee.step(simDt, c, s, p, dir, { x: pvx, z: pvz }, cover)
      if (lastPee.snowHits.length) {
        for (const h of lastPee.snowHits) prints.paintPee(h.x, h.z, h.power)
        prints.flushDirty()
      }
      if (lastPee.floorHits.length) {
        for (const h of lastPee.floorHits) {
          // Ignore wall edges, furniture and the space under the benches.
          if (floor.allowed(h.x, h.z))
            stainMap.field.paint('pee', 'indoor', h.x, h.z, 0.13, 0.78, 0.03)
        }
        s.peeStain = stainMap.field.total('indoor', 'pee')
      }
      sound.updatePee(
        lastPee.active,
        lastPee.pressure,
        lastPee.surface,
        lastPee.surface === 'tubStove' ? s.tubHeat : lastPee.stoneHeat,
        simDt,
        lastPee.boost,
      )
      // Sickness: queasiness, coughing fits, gag warning and vomit.
      {
        const ev = sick.step(simDt, c, s, {
          headY: p.y,
          outdoors: s.outdoors,
          suppress: !hands.active || !!pass,
          holdDanger: st.holdDanger,
          diving: s.diving,
        })
        if (ev.coughBark) hands.applyCough(sick.irritation > 0.65)
        if (ev.cough && ev.cough.heavy) toasts.push('Cough fit · fresh air helps')
        if (ev.queasyChanged && sick.queasy) {
          sound.gulp()
          toasts.push(
            sick.cause === 'smoke'
              ? 'Queasy · smoke is getting to you'
              : sick.cause === 'drink'
                ? 'Queasy · easy on the drinks'
                : sick.cause === 'heat'
                  ? 'Queasy · cool off'
                  : sick.cause === 'food'
                    ? 'Queasy · that meal was off'
                    : 'Queasy · air out the cabin',
          )
        }
        if (ev.gagStarted) {
          sound.retch()
          if (c.sicknessMode < 2) toasts.push('Gulp… step out for air')
        }
        if (ev.gagCancelled) toasts.push('Fresh air · stomach settles')
        if (ev.vomit) {
          if (c.vomitStomachLimit && s.stomachFill <= 0.03) {
            sound.retch()
            toasts.push('Dry heave · stomach is empty')
          } else {
            vomit.start(ev.vomit.power, clamp(s.alcohol * 1.5 + (s.aromas.beer || 0)))
            if (Math.random() < 0.25) toasts.push(quips[Math.floor(Math.random() * quips.length)])
          }
        }
      }
      stoneToast = Math.max(0, stoneToast - simDt)
      fireToastCd = Math.max(0, fireToastCd - simDt)
      if (!hands.active && vomit.manual) vomit.stop()
      const vres = vomit.step(simDt, c, s, p, dir, { x: pvx, z: pvz }, cover)
      sound.updateVomit(!s.paused && vomit.active && !vres.dryHeave)
      if (vres.emptied) {
        if (vres.dryHeave) sound.retch()
        toasts.push('Stomach empty · wait or eat/drink to refill')
      } else if (vres.dryHeave) {
        sound.retch()
      }
      if (vres.manual) {
        sick.relieveByPuke(simDt, vres.heaveStarted, vres.heaving, s)
      }
      if (vres.stains.length) {
        const { w, rear, seats } = dimensions(c)
        for (const st of vres.stains) {
          // Wall runoff settles on the nearest horizontal wood, where the
          // height-masked stain texture can actually be seen and cleaned.
          if (st.indoors) {
            st.x = clamp(st.x, -w + 0.16, w - 0.16)
            st.z = clamp(st.z, rear + 0.16, 1.84)
            st.y = seats.find(seat => Math.abs(seat.x - st.x) < 0.34 &&
              Math.abs(seat.z - st.z) < 0.34)?.height ?? 0.03
          }
          stainMap.field.paint('vomit', st.indoors ? 'indoor' : 'yard', st.x, st.z, st.radius, 0.85, st.y)
        }
        s.indoorStain = stainMap.field.total('indoor', 'vomit')
      }
      if (vres.splat && s.time - lastSplat > 0.1) {
        lastSplat = s.time
        sound.splat(vres.splat)
      }
      if (vres.stoneAmount > 0.01 && stoneToast <= 0) {
        stoneToast = 8
        toasts.push('Sssizzle… that was a mistake.')
      }
      if (stainMap.field.fade(simDt, { cleanup: c.vomitCleanup }) && (s.indoorStain || s.peeStain)) {
        s.indoorStain = stainMap.field.total('indoor', 'vomit')
        s.peeStain = stainMap.field.total('indoor', 'pee')
      }
      stainMap.flush()
      // Dynamic cabin fire spread, timber char, ember heat & extinguisher foam!
      const fireStep = fire.field.step(simDt, c, s)
      s.fireSpreadIntensity = fireStep.intensity
      s.fireChar = fireStep.charred
      if (wasFireActive && !fireStep.active && c.fireRisk) {
        sound.tone(660, 0.14, 0.04, 0, false, 0.01, 880)
        sound.tone(990, 0.22, 0.032, 0.09)
        toasts.push('Fire extinguished! Air out the smoke or wipe foam with a towel.')
      }
      wasFireActive = fireStep.active
      // Escalating visual warning sparks while a hot open firebox approaches ignition.
      if (c.fireRisk && s.fireboxHazard && s.fireboxFlare > 0.18) {
        const urgency = clamp((s.fireboxFlare - 0.18) / 0.82)
        flareSparkAcc += simDt * (1.6 + 6.5 * urgency)
        if (flareSparkAcc >= 1) {
          flareSparkAcc -= Math.floor(flareSparkAcc)
          const { sx: fx, sz: fz } = dimensions(c)
          effects.emitSparks(
            new V(fx + (Math.random() - 0.5) * 0.22, 0.52, fz - 0.46),
            Math.round(2 + 5 * urgency),
            0.85 + 1.35 * urgency,
            0.09,
            0.85 + 0.65 * urgency,
          )
        }
      } else {
        flareSparkAcc = 0
      }
      if (fireStep.sparked) {
        const { sx: fx, sz: fz } = dimensions(c)
        effects.emitSparks(new V(fx, 0.48, fz - 0.52), 14, 2.1, 0.12, 1.5)
        if (fireToastCd <= 0) {
          fireToastCd = 10
          toasts.push(
            fireStep.overheated
              ? 'Overfired stove scorched the dry cedar! Grab the Fire Extinguisher!'
              : 'Sparks caught the cedar! Grab the Fire Extinguisher by the door!',
          )
        }
      }
      if (extLmb && hands.active && hands.holding === 'extinguisher') {
        const d =
          document.pointerLockElement === canvas || !pointer
            ? dir
            : lookRay(pointer.x, pointer.y)
        hands.sprayExtinguisher(d, simDt)
      } else {
        hands.setExtinguishing(false)
      }
      sound.updateExtinguisher(hands.extinguishing, s.extinguisherCharge)
      fire.flush()
      const fireHotspots = c.fireSpread ? fire.field.hotspots(c, 16) : []
      // Breathing QTE minigame step & physiological payoffs.
      if (breathing.active && (!c.breathingGame || s.diving || s.incapacitated)) breathing.stop()
      if (breathing.active) {
        const bev = breathing.step(simDt)
        if (bev.cue && !bev.chime) sound.tone(880, 0.12, 0.027, 0, false, 0.012, 932)
        if (bev.chime) sound.breathChime(bev.chime.hz, bev.chime.perfect, bev.chime.streak)
        if (bev.exhaleStarted) {
          sound.cigExhale(0.65)
          effects.emitCalmBreath(p, dir)
        }
        if (bev.relief.shock > 0) s.body.shock = Math.max(0, s.body.shock - bev.relief.shock)
        if (bev.relief.nausea > 0) {
          sick.nausea = Math.max(0, sick.nausea - bev.relief.nausea)
          if (sick.nausea < 0.25) sick.queasy = false
        }
        if (bev.relief.distress > 0) s.distress = Math.max(0, s.distress - bev.relief.distress)
        if (bev.relief.clarity > 0) s.clarity = Math.min(1, s.clarity + bev.relief.clarity)
        if (bev.completed) {
          toasts.push(`Breath Flow complete · ${bev.completed.score} pts · ${bev.completed.fact}`)
        }
      }
      // Radar / Sense mode scan wave & smooth blend
      if (!c.radarEnabled && radarOn) radarOn = false
      radarBlend += ((radarOn ? 1 : 0) - radarBlend) * (1 - Math.exp(-dt * 7))
      if (scanWaveAlpha > 0.005) {
        scanRadius += dt * 9.5
        scanWaveAlpha = Math.max(0, scanWaveAlpha - dt * 0.85)
      }
      if (radarOn) {
        scanClock += dt
        if (scanClock >= 4.2) {
          scanClock = 0
          scanRadius = 0
          scanWaveAlpha = 0.65
        }
      }
      if (cleaning && hands.active) {
        const d =
          document.pointerLockElement === canvas || !pointer
            ? dir
            : lookRay(pointer.x, pointer.y)
        hands.clean(d, simDt)
      } else hands.endClean()
      if (lastPee.relieved) sound.peeRelief()
      if (lastPee.autoZipped) {
        peeLmb = false
        peeRmb = false
        sound.zipper(false)
      }
      // Old look: saturated liquid colour. Realistic: chroma-limited scatter tint plus aerosol absorption.
      let perfume: Vector4, absorb: Vector4
      if (c.aromaRealism) {
        const fp = fogParams(s.aromas, s.scent)
        perfume = new Vector4(...fp.tint, fp.tintAmt)
        absorb = new Vector4(...fp.absorb, fp.absorbAmt)
      } else {
        const tint = blend(s.aromas, (i) => i.color, [1, 1, 1])
        perfume = new Vector4(...tint, Math.sqrt(s.scent) * 0.83)
        absorb = new Vector4(1, 1, 1, 0)
      }
      const gust =
        1 + 0.39 * Math.sin(s.time * 0.46) + 0.21 * Math.sin(s.time * 1.27)
      if (drawing && document.pointerLockElement === canvas) pen(0, 0)
      glass.update(simDt, s.condensation)
      const towardWindow =
        dir.z >
        -Math.sin(
          Math.atan(
            Math.tan(cam.fov / 2) * Math.hypot(1, innerWidth / innerHeight),
          ),
        )
      props.exterior.visibility(
        s.outdoors ||
          s.doorOpen ||
          !!pass ||
          Math.abs(props.entry.rotation.y) > 0.01,
        c.window && towardWindow,
        weather > 1,
      )
      const videoEl = document.getElementById('video')
      const musicActive =
        !sound.muted &&
        (sound.track >= 0 ||
          (!!videoEl &&
            !videoEl.hidden &&
            !videoEl.classList.contains('pending')))
      const musicEnergy = musicActive ? Math.max(0.38, c.music) : 0
      props.speaker.update(s.time, musicEnergy)
      m.setVector4(
        'detail',
        new Vector4(s.condensation, c.outsideQuality, musicActive ? 1 : 0, hands.towelSoil),
      ).setVector4(
        'beerData',
        new Vector4(bs.fill, bs.sloshX, bs.sloshZ, bs.foam),
      ).setVector4(
        'fireFX',
        new Vector4(
          fireStep.lightX,
          fireStep.lightZ,
          c.fireSpread ? fireStep.lightPower : s.fire > 0.15 ? s.fire * 0.65 : 0,
          fireStep.emberPower,
        ),
      ).setVector4(
        'scanFX',
        new Vector4(radarBlend, scanRadius, +stainMap.field.hasIndoorStains, scanWaveAlpha),
      )
      m.setVector3('lampRGB', new V(...lampRGB(c)))
        .setVector4('perfume', perfume)
        .setVector4('aeroAbsorb', absorb)
        .setVector4('aeroOpts', new Vector4(+c.aromaRealism, 0, 0, 0))
        .setVector4(
          'experience',
          new Vector4(
            +s.doorOpen,
            s.fire,
            s.breeze,
            rules(c).finiteWood ? s.rack - hands.carrier.pending : 40,
          ),
        )
        .setVector4(
          'site',
          new Vector4(door, land.tub.x, land.tub.z, s.tubHeat),
        )
        .setVector4(
          'weatherFX',
          new Vector4(cover, gust, land.table.x, land.table.z),
        )
      if (quickDoorAngle !== null) {
        props.entry.rotation.y +=
          (quickDoorAngle - props.entry.rotation.y) *
          (1 - Math.exp(-simDt * 18))
      } else {
        props.entry.rotation.y +=
          (-1.54 * Number(s.doorOpen) - props.entry.rotation.y) *
          (1 - Math.exp(-simDt * 8))
      }
      props.exterior.hatch.rotation.y +=
        (1.47 * Number(s.tubOpen) - props.exterior.hatch.rotation.y) *
        (1 - Math.exp(-simDt * 9))
      props.exterior.logs.forEach((log, i) =>
        log.setEnabled(
          s.tubFuel - (s.transfer === 'tub' && s.transferAge < 0.29 ? 1 : 0) >
            i,
        ),
      )
      props.exterior.pail.setEnabled(rules(c).gatherWater)
      props.pot.setEnabled(rules(c).gatherWater)
      props.snow.setEnabled(rules(c).gatherWater && s.snow > 0)
      props.snow.scaling.y = Math.max(0.08, s.snow / 2000)
      props.potWater.setEnabled(rules(c).gatherWater && s.melted > 0)
      const meltFrac = clamp(s.melted / 2000)
      props.potWater.position.y = 1.124 + 0.116 * meltFrac
      props.potWater.scaling.x = props.potWater.scaling.z = 0.91 + 0.13 * meltFrac
      m.setTexture('land', panoramas[c.season])
        .setVector3('eye', cam.position)
        .setVector4('room', new Vector4(w, rear, c.layout, +c.greenery))
        .setVector4('heater', new Vector4(sx, sz, bx, bz))
        .setVector4('climate', new Vector4(day, gold, weather, c.season))
        .setVector4(
          'clockData',
          new Vector4(s.air, c.hour, s.ripple, s.fireboxLoad),
        )
        .setVector4(
          'options',
          new Vector4(c.lamps, c.wood, +c.towels, +c.window),
        )
        .setVector4('sim', new Vector4(s.time, s.burn, s.steam, s.wet))
        .setVector4(
          'steamLayers',
          new Vector4(s.ceilingSteam, s.mist, c.vent, c.steamQuality),
        )
      // Bucket water takes the blended colour of its oils.
      const oil = blend(s.bucketMix, (i) => i.color, [0, 0, 0])
      m.setVector4(
        'oil',
        new Vector4(...oil, clamp(Math.sqrt(s.concentration / 14), 0, 0.82)),
      ).setVector4(
        'airflow',
        new Vector4(ventOpen, draftOpen, s.swirl, s.breeze),
      )
      // Louvres and the intake flap follow their settings with a soft ease.
      const ease = 1 - Math.exp(-dt * 3.2)
      ventOpen += (c.vent - ventOpen) * ease
      draftOpen += (c.draft - draftOpen) * ease
      const { slats, knob, base } = props.louvres
      slats.forEach((slat, i) => {
        slat.rotation.z =
          ventOpen * 1.18 + Math.sin(s.time * 2 + i) * 0.006 * ventOpen
      })
      knob.position.set(
        w - 0.06,
        base + 0.23 * ventOpen,
        slats[0].position.z + 0.285,
      )
      props.flap.rotation.x = -(0.08 + 1.2 * draftOpen)
      effects.update(
        simDt,
        c,
        s,
        props,
        hands.drops,
        ventOpen,
        p,
        dir,
        p.add(cam.getDirection(new V(0.15, -0.14, 0.55))),
        pee,
        vomit,
        fireHotspots,
      )
      if (!hands.active) props.ladle.setEnabled(true)
      hands.update(dt, distance > 0.0001, props, cover)
      updateStones()
      // Camera turn this frame in uv units (ghost trails in the screen fx).
      const fovX = 2 * Math.atan(Math.tan(cam.fov / 2) * (innerWidth / innerHeight))
      const lim = (v: number) => (Number.isFinite(v) ? clamp(v, -0.05, 0.05) : 0)
      turn = {
        x: lim(-(cam.rotation.y - lastYaw) / fovX),
        y: lim((cam.rotation.x - lastPitch) / cam.fov),
      }
      lastYaw = cam.rotation.y
      lastPitch = cam.rotation.x
      scene.render()
      if (!ready && props.room.isReady(true) && m.getEffect()?.isReady()) {
        ready = true
        document.getElementById('loading')?.remove()
      }
      onframe(dt)
    })
  }
  return {
    kneel() {
      if (s.swimming || s.incapacitated || s.paused || !hands.active) return
      // C doubles as "get up": climb out of the tub, or stand up off a bench.
      if (s.bathing) return hands.leaveTub()
      if (seat >= 0) {
        sit(-1)
        return
      }
      s.kneeling = !s.kneeling
      sound.burst(640, 0.32, 0.115)
    },
    reset() {
      hands.reset()
      prints.clear()
      stainMap.clear()
      fire.clear()
      s.indoorStain = s.peeStain = 0
      s.fireSpreadIntensity = 0
      s.fireChar = 0
      wasFireActive = false
      sick.reset()
      vomit.reset()
      pee.reset()
      sound.stopStreams()
      breathing.stop()
      radarOn = false
      radarBlend = 0
      scanWaveAlpha = 0
      effects.cloud = []
      effects.clearSmoke()
      effects.emit = 0
      effects.transferId = -1
      home()
    },
    /** Sickness state for the HUD. */
    sickState() {
      return {
        nausea: sick.nausea,
        irritation: sick.irritation,
        gag: sick.gag,
        qte: sick.qteSnapshot(),
        queasy: sick.queasy,
        cause: sick.cause,
        immune: sick.immunity > 0,
        vomiting: vomit.active,
        manualVomiting: vomit.manual,
        stomachFill: s.stomachFill,
      }
    },
    /** Toggleable manual puking via K in Explore: spawns mess and relieves nausea. */
    setManualVomit(on: boolean) {
      if (!c.manualVomit) {
        vomit.stop()
        return 'disabled' as const
      }
      if (!on) {
        const was = vomit.manual
        vomit.stop()
        return was ? ('stopped' as const) : ('idle' as const)
      }
      if (s.paused || s.incapacitated || s.diving) return 'blocked' as const
      if (c.vomitStomachLimit && s.stomachFill <= 0.03) {
        sound.retch()
        return 'empty' as const
      }
      const power = clamp(0.55 + 0.55 * sick.nausea, 0.55, 1.15)
      sound.start()
      vomit.setManual(true, power, clamp(s.alcohol * 1.5 + (s.aromas.beer || 0)))
      return 'started' as const
    },
    toggleManualVomit() {
      return this.setManualVomit(!vomit.manual)
    },
    /** Release a fart: random sound, silky pale-green wisps, indoor foul gas. */
    fart() {
      const status = s.fart(c)
      if (status === 'ok') {
        sound.fart()
        const fwd = cam.getDirection(V.Forward())
        const flatBack = new V(-fwd.x, 0, -fwd.z)
        if (flatBack.lengthSquared() < 1e-4) flatBack.set(0, 0, -1)
        flatBack.normalize()
        const dropY = s.kneeling ? 0.42 : seat >= 0 ? 0.56 : 0.72
        const origin = cam.position
          .add(new V(0, -dropY, 0))
          .addInPlace(flatBack.scale(0.24))
        effects.emitFart(origin, flatBack)
      }
      return {
        status,
        indoors: !s.outdoors,
        concentration: s.aromas.fart || 0,
      }
    },
    /** Toggle Radar / Sense mode (T) for spotting stains, fire hazards and interactive items. */
    toggleRadar(force?: boolean) {
      if (!c.radarEnabled) {
        radarOn = false
        return false
      }
      radarOn = force !== undefined ? force : !radarOn
      sound.radarPing(radarOn)
      if (radarOn) {
        scanRadius = 0
        scanWaveAlpha = 0.95
        scanClock = 0
      }
      return radarOn
    },
    get radarOn() {
      return radarOn
    },
    /** Projected 2D Radar markers (only populated while radarOn is true). */
    radarTargets() {
      if (!radarOn || !hands.active) return []
      const w = engine.getRenderWidth(true)
      const h = engine.getRenderHeight(true)
      const vp = scene.getTransformMatrix()
      const viewport = cam.viewport.toGlobal(w, h)
      const eye = cam.position
      const fwd = cam.getDirection(V.Forward())
      type Pin = {
        x: number
        y: number
        dist: number
        label: string
        kind: 'stain' | 'fire' | 'clean' | 'safety' | 'station' | 'item'
        urgent?: boolean
      }
      const pins: Pin[] = []
      const project = (
        wx: number,
        wy: number,
        wz: number,
        label: string,
        kind: Pin['kind'],
        urgent = false,
        maxDist = 9.5,
      ) => {
        const dx = wx - eye.x,
          dy = wy - eye.y,
          dz = wz - eye.z
        const dist = Math.hypot(dx, dy, dz)
        if (dist > maxDist || dist < 0.25) return
        if (dx * fwd.x + dy * fwd.y + dz * fwd.z <= 0.08) return
        const proj = V.Project(new V(wx, wy, wz), Matrix.Identity(), vp, viewport)
        if (proj.z < 0 || proj.z > 1) return
        const sx = (proj.x / w) * 100
        const sy = (proj.y / h) * 100
        if (sx < 3 || sx > 97 || sy < 5 || sy > 95) return
        pins.push({ x: sx, y: sy, dist, label, kind, urgent })
      }
      // 1. Stain hotspots (highest priority when cleaning!)
      const where = s.outdoors ? 'yard' : 'indoor'
      for (const cl of stainMap.field.clusters(where, 6)) {
        project(
          cl.x,
          cl.y + 0.08,
          cl.z,
          cl.kind === 'pee' ? 'Pee stain' : cl.kind === 'vomit' ? 'Vomit stain' : 'Blood stain',
          'stain',
          true,
          8.5,
        )
      }
      // 2. Active fire hotspots
      if (!s.outdoors && c.fireSpread) {
        for (const hs of fire.field.hotspots(c, 5)) {
          project(hs.x, hs.y + 0.28, hs.z, 'Active Fire!', 'fire', true, 10)
        }
      }
      // 3. Interactive props & stations
      for (const it of hands.radarInteractables()) {
        project(it.x, it.y, it.z, it.label, it.kind, !!it.urgent, s.outdoors ? 14 : 8)
      }
      return pins
    },
    /** Live cabin scents smelled at player head height for non-invasive HUD whisper strip. */
    smellHints() {
      if (s.outdoors) return []
      const exp = s.smellAt(cam.position.y)
      const list: {
        id: string
        name: string
        exposure: number
        color: [number, number, number]
        valence: number
        strength: string
      }[] = []
      for (const [id, e] of Object.entries(exp)) {
        if (e < 0.06) continue
        const ing = ingredient(id)
        if (!ing) continue
        const strength =
          e >= 0.72
            ? 'strong'
            : e >= 0.36
              ? 'noticeable'
              : 'faint'
        list.push({
          id,
          name: ing.name,
          exposure: e,
          color: ing.color,
          valence: ing.valence,
          strength,
        })
      }
      list.sort((a, b) => b.exposure - a.exposure)
      return list.slice(0, 3)
    },
    /** Live procedure guide & exit-timing advisor. */
    speakerDistance() {
      return V.Distance(cam.position, speakerSpot(c))
    },
    guideState() {
      return buildGuide(c, s, {
        exploring: hands.active,
        holding: hands.holding,
        towelSoil: hands.towelSoil,
        nausea: sick.nausea,
        gag: sick.gag,
        fireActive: fire.field.stats.active,
        stainsCount: s.indoorStain + s.peeStain,
        breathingActive: breathing.active,
        radarOn,
      })
    },
    /** Breathing QTE minigame controls & live snapshot. */
    startBreathing(forcedMode?: BreathMode) {
      if (!c.breathingGame || s.paused || s.incapacitated || s.diving) return false
      hands.chop.cancel()
      const mode: BreathMode =
        forcedMode ??
        (s.body.shock > 0.28
          ? 'cold-shock'
          : sick.nausea >= 0.25 || sick.gag > 0
            ? 'nausea'
            : !s.outdoors && (s.bodyHeat > 0.65 || s.air > 72)
              ? 'heat'
              : 'zen')
      hands.cancelAir()
      hands.holdDry(false)
      cleaning = false
      breathing.start(mode, 3)
      sound.breathChime(329.63, false, 1)
      return true
    },
    stopBreathing() {
      breathing.stop()
    },
    breathDown() {
      if (!s.paused) breathing.pressDown()
    },
    breathUp() {
      breathing.pressUp()
    },
    breathState() {
      return breathing.snapshot()
    },
    /** Full Air Analyzer telemetry & predictions for the DEV panel. */
    airReport() {
      return analyzeAir(c, s, sick, cam.position.y, hands.smokeState().holdDanger)
    },
    /** Quick actions for the DEV panel (extensible). */
    devTools: {
      addNausea(delta: number) {
        sick.nausea = clamp(sick.nausea + delta)
        sick.queasy = sick.nausea >= 0.3
        if (sick.nausea > 0.05 && !sick.cause) sick.cause = 'smell'
      },
      clearNausea() {
        sick.nausea = 0
        sick.irritation = 0
        sick.gag = 0
        sick.queasy = false
        sick.cause = ''
        vomit.stop()
      },
      polluteAir() {
        s.aromas.smoke = (s.aromas.smoke || 0) + 0.85
        s.aromas.pee = (s.aromas.pee || 0) + 0.65
        s.smoke = Math.min(1, s.smoke + 0.7)
        s.scent = Math.max(s.scent, 0.9)
      },
      ventilate() {
        s.aromas = {}
        s.smoke = 0
        s.scent = 0
        s.oxygen = 1
        s.distress = 0
        s.fire = 0
      },
      clearStains() {
        stainMap.clear()
        s.indoorStain = s.peeStain = 0
        stainMap.flush()
      },
      fillBladder() {
        if (c.peeEnabled) s.bladder = 1
      },
      fillStomach() {
        s.stomachFill = 1
      },
      igniteCabinFire() {
        c.fireRisk = true
        c.fireSpread = true
        const { sx, sz } = dimensions(c)
        fire.field.ignite(sx, sz - 0.72, 0.42, 0.85, c)
        fire.flush()
        s.fire = Math.max(s.fire, 0.35)
        s.fireSpreadIntensity = fire.field.stats.intensity
      },
      clearFire() {
        fire.clear()
        s.fire = 0
        s.fireSpreadIntensity = 0
        s.fireChar = 0
      },
    },
    /** Short messages queued by the sickness system, drained by main.ts into toasts. */
    takeToasts() {
      return toasts.splice(0)
    },
    /** Press Space / LMB / N while retching to swallow it down on the sweet spot. */
    fightGag() {
      return triggerFightGag()
    },
    setPee(on: boolean) {
      if (!c.peeEnabled) {
        peeLmb = false
        peeRmb = false
        pee.reset()
        s.peeing = false
        s.peePressure = 0
        return 'disabled' as const
      }
      if (on && seat >= 0) sit(-1)
      const wasUnzipped = pee.unzipped
      const res = pee.setHeld(on, s)
      if (on) sound.start()
      if (res === 'started' && !wasUnzipped && pee.unzipped) sound.zipper(true)
      return res
    },
    setUnzipped(on: boolean) {
      if (!c.peeEnabled) {
        peeLmb = false
        peeRmb = false
        pee.reset()
        s.peeing = false
        s.peePressure = 0
        return 'disabled' as const
      }
      if (!on) {
        const was = pee.unzipped
        peeLmb = false
        peeRmb = false
        pee.setUnzipped(false, s)
        if (was) sound.zipper(false)
        return 'zipped' as const
      }
      if (seat >= 0) sit(-1)
      const res = pee.setUnzipped(true, s)
      if (res === 'unzipped') sound.zipper(true)
      return res
    },
    toggleUnzip() {
      return pee.unzipped ? this.setUnzipped(false) : this.setUnzipped(true)
    },
    setPeeBoost(on: boolean) {
      pee.setBoost(on)
    },
    peeState() {
      return {
        active: s.peeing,
        unzipped: pee.unzipped,
        boost: pee.boost,
        held: pee.held,
        pressure: pee.pressure,
        surface: pee.lastSurface,
        stoneHeat: lastPee.stoneHeat,
        hitStonesNow: lastPee.hitStonesNow,
        hitBucketNow: lastPee.hitBucketNow,
        hitSnowPotNow: lastPee.hitSnowPotNow,
        relieved: lastPee.relieved,
        emptied: lastPee.emptied,
        autoZipped: lastPee.autoZipped,
      }
    },
    pee,
    prints,
    screenFx,
    get turn() {
      return turn
    },
    get fps() {
      return engine.getFps()
    },
    overStove,
    overTubStove,
    overBucket,
    hands,
    stick,
    run,
    home,
    rebuild,
    resize,
    sit,
    move,
    keys,
    get ventOpen() {
      return ventOpen
    },
    get seat() {
      return seat
    },
    get zoom() {
      return zoomBlend
    },
    syncSpeaker() {
      props.speaker.setVisible(c.speaker)
      paintSpeakerTexture(speakerTex, c.speakerColor)
    },
    syncCigaretteBrand() {
      paintCigaretteBrand(cigPackTex, c.cigaretteBrand)
    },
    syncMatchboxBrand() {
      paintMatchboxBrand(matchTex, c.matchboxBrand)
    },
  }
}
