import { createHands } from './hands'
import type { Sound } from './audio'
import { Vector4 } from '@babylonjs/core/Maths/math.vector'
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
import { furnish } from './room'
import { blend } from './infusions'
import {
  dimensions,
  sky,
  clamp,
  walkArea,
  type Config,
  type Sauna,
} from './model'
export function createView(
  canvas: HTMLCanvasElement,
  c: Config,
  s: Sauna,
  sound: Sound,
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
        'oil',
        'airflow',
      ],
      samplers: ['cedar', 'land', 'grain'],
    },
  )
  m.backFaceCulling = false
  const tex = (name: string) => new Texture('/' + name + '.png', scene)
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
  const cedar = tex('cedar'),
    land = ['lake', 'spring', 'summer', 'autumn'].map(tex)
  cedar.wrapU = cedar.wrapV = Texture.MIRROR_ADDRESSMODE
  cedar.anisotropicFilteringLevel = 4
  m.setTexture('grain', grain).setTexture('cedar', cedar)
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
    wasLocked = false
  const keys = new Set<string>(),
    hands = createHands(cam, m, s, c, sound),
    stick = { x: 0, z: 0 }
  const resize = () => {
    const aspect = innerWidth / innerHeight
    cam.fov = aspect < 1 ? 1.42 : clamp(1.92 / aspect, 1.09, 1.32)
    engine.setHardwareScalingLevel(
      [1.52, 1, 1 / Math.min(devicePixelRatio, 1.75)][c.quality],
    )
    engine.resize()
  }
  function home() {
    const { sx } = dimensions(c)
    seat = -1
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
    floor = walkArea(c)
    props.bottles.forEach((b) => b.mesh.dispose())
    for (const o of [props.firebox, props.flap, props.vent, props.room])
      o.dispose()
    for (const o of [props.bucket, props.ladle, props.hatch, props.log])
      o.dispose()
    props = furnish(c, m)
    effects.cloud = []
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
    const seats = dimensions(c).seats
    seat = index % seats.length
    const q = seats[seat]
    cam.position.set(q.x, 1.605, q.z)
    cam.rotation.set(0.19, q.yaw, 0)
  }
  const move = (dx: number, dz: number) => {
    if (seat >= 0) sit(-1)
    const a = cam.rotation.y
    const p = cam.position,
      x = p.x + dz * Math.sin(a) + dx * Math.cos(a),
      z = p.z + dz * Math.cos(a) - dx * Math.sin(a)
    if (floor.allowed(x, p.z)) p.x = x
    if (floor.allowed(p.x, z)) p.z = z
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
    if (!hands.active && (!pointer || drag)) return false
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
  canvas.onpointerleave = () => {
    pointer = undefined
  }
  canvas.onpointerdown = (e) => {
    drag = true
    px = e.clientX
    py = e.clientY
    moved = 0
    if (!document.pointerLockElement) canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    pointer =
      e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : undefined
    if (document.pointerLockElement === canvas) {
      const mx = e.movementX,
        my = e.movementY,
        size = Math.hypot(mx, my)
      // Chrome on Windows sometimes reports one huge bogus delta while the
      // pointer is locked (the first event after locking, and stray jumps when
      // the hidden cursor is re-centred). Those snapped the view every few
      // seconds. Real flicks ramp up over several events, so drop isolated
      // outliers that are far above the recent average.
      if (!wasLocked) {
        wasLocked = true
        lookAvg = 0
        return
      }
      if (size > 70 && size > lookAvg * 5 + 45 && spikes < 2) {
        spikes++
        return
      }
      spikes = 0
      lookAvg = lookAvg * 0.6 + size * 0.4
      cam.rotation.y += mx * 0.00235 * c.sensitivity
      cam.rotation.x = clamp(
        cam.rotation.x + my * 0.00235 * c.sensitivity,
        -1.47,
        1.47,
      )
      return
    }
    wasLocked = false
    if (!drag) return
    const x = e.clientX - px,
      y = e.clientY - py
    moved += Math.abs(x) + Math.abs(y)
    px = e.clientX
    py = e.clientY
    cam.rotation.y -= x * 0.003 * c.sensitivity
    cam.rotation.x = clamp(
      cam.rotation.x - y * 0.003 * c.sensitivity,
      -1.47,
      1.47,
    )
  }
  canvas.onpointerup = (e) => {
    drag = false
    if (moved > 6) return
    if (hands.active) {
      hands.use()
      return
    }
    const ray = {
      origin: cam.position,
      direction: lookRay(e.clientX, e.clientY),
    }
    const { sx, sz, bx, bz } = dimensions(c)
    const hit = (x: number, y: number, z: number, r: number) =>
      V.Cross(ray.direction, new V(x, y, z).subtract(ray.origin)).length() <
        r && V.Dot(ray.direction, new V(x, y, z).subtract(ray.origin)) > 0
    tap(
      hit(bx, 0.74, bz, 0.33)
        ? 'bucket'
        : hit(sx, 0.68, sz, 0.59)
          ? 'stove'
          : '',
    )
  }
  canvas.onpointercancel = () => (drag = false)
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!hands.active) return
      if (hands.adjust(-Math.sign(e.deltaY))) e.preventDefault()
    },
    { passive: false },
  )
  window.onblur = () => {
    drag = false
    keys.clear()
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
      // Check the existing position, not a rejected step into a wall. Move
      // to the nearest clear floor but keep the view direction, so a rescue
      // never yanks the camera around.
      if (seat < 0 && !floor.allowed(cam.position.x, cam.position.z)) {
        const p = floor.landing(cam.position)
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
      const axis = (a: string, b: string) =>
        Number(keys.has(a)) - Number(keys.has(b))
      const x = axis('KeyD', 'KeyA') + stick.x,
        z = axis('KeyW', 'KeyS') + stick.z
      const stride =
        ((keys.has('ShiftLeft') ? 1.98 : 1.24) * dt) /
        Math.max(1, Math.hypot(x, z))
      if (x || z) move(x * stride, z * stride)
      cam.rotation.y += dt * axis('ArrowRight', 'ArrowLeft')
      cam.rotation.x = clamp(
        cam.rotation.x + dt * axis('ArrowDown', 'ArrowUp'),
        -1.47,
        1.47,
      )
      cam.position.y =
        (seat >= 0 ? 1.605 : 1.44) +
        (c.motion ? 0.004 * Math.sin(s.time * 1.2) : 0)
      const { w, rear, sx, sz, bx, bz } = dimensions(c),
        { day, gold, weather } = sky(c)
      m.setTexture('land', land[c.season])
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
          new Vector4(s.ceilingSteam, s.mist, c.vent, c.quality),
        )
      // Bucket water takes the blended colour of its oils.
      const oil = blend(s.bucketMix, (i) => i.color, [0, 0, 0])
      m.setVector4(
        'oil',
        new Vector4(...oil, clamp(Math.sqrt(s.concentration / 14), 0, 0.82)),
      ).setVector4('airflow', new Vector4(ventOpen, draftOpen, s.swirl, 0))
      // Louvres and the intake flap follow their settings with a soft ease.
      const ease = 1 - Math.exp(-dt * 3.2)
      ventOpen += (c.vent - ventOpen) * ease
      draftOpen += (c.draft - draftOpen) * ease
      const { slats, knob, base } = props.louvres
      slats.forEach((slat, i) => {
        slat.rotation.z = ventOpen * 1.18 + Math.sin(s.time * 2 + i) * 0.006 * ventOpen
      })
      knob.position.set(w - 0.06, base + 0.23 * ventOpen, slats[0].position.z + 0.285)
      props.flap.rotation.x = -(0.08 + 1.2 * draftOpen)
      effects.update(s.paused ? 0 : dt, c, s, props, hands.drops, ventOpen)
      if (!hands.active) props.ladle.setEnabled(true)
      hands.update(dt, !!(x || z), props)
      scene.render()
      if (!ready && props.room.isReady(true) && m.getEffect()?.isReady()) {
        ready = true
        document.getElementById('loading')?.remove()
      }
      onframe(dt)
    })
  }
  return {
    overStove,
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
  }
}
