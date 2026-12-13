import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import type { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { V } from './geometry'
import { clamp, smooth, dimensions, type Config, type Sauna } from './model'
import { blend, pureSteam, type RGB } from './infusions'
import { ventSpot } from './room'
import type { Drop } from './hands'
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 viewProjection,view;
varying vec4 attr;
varying vec2 q;
void main(){
 q=uv;attr=color;
 vec3 p=position+vec3(vec4(uv.x*color.x,uv.y*color.y,0.,0.)*view);
 gl_Position=viewProjection*vec4(p,1.);
}`
const fragmentSource = `
precision highp float;
varying vec4 attr;
varying vec2 q;
uniform sampler2D grain;
uniform float time;
uniform vec3 tint,drop;
float nz(vec2 p){return texture2D(grain,p/256.).r;}
float f(vec2 p){return .51*nz(p)+.28*nz(2.07*p)+.14*nz(4.32*p)+.07*nz(8.7*p);}
void main(){
 float d=dot(q,q),k=attr.z,a=attr.w;
 if(d>=1.)discard;
 vec3 c=vec3(1.);
 if(k>=0.){
   vec2 p=q*2.7+vec2(k*33.,-time*.74);
   vec2 v=vec2(f(p+time*.21),f(p*1.3-time*.23));
   float fog=f(p*1.3+v*3.4);
   a*=smoothstep(.0,.82,1.-d)*smoothstep(.21,.76,fog);
   c=mix(vec3(.84,.875,.91),tint,.29+fog*.4);
 }else if(k< -3.5){
   // Essential oil drop: saturated colour with a bright core.
   c=mix(drop,vec3(1.,.95,.8),.35*(1.-d));a*=.8+.2*(1.-d);
 }else if(k< -2.5){
   c=vec3(1.,.51,.118);a*=pow(1.-sqrt(d),3.);
 }else if(k< -1.5){
   c=vec3(1.,.69,.2);a*=1.-d;
 }else{
   c=mix(vec3(.35,.52,.62),vec3(.99,.97,.89),smoothstep(.2,.6,abs(q.x+.34*q.y)));
   a*=(.48+.52*d);
 }
 gl_FragColor=vec4(c,a);
}`
type Puff = {
  pos: V
  vel: V
  age: number
  life: number
  seed: number
  size: number
}
export class Effects {
  mesh: Mesh
  material: ShaderMaterial
  cloud: Puff[] = []
  emit = 0
  tint: RGB = [...pureSteam]
  count = 960
  pos = new Float32Array(this.count * 12)
  data = new Float32Array(this.count * 16)
  constructor(scene: Scene, grain: Texture) {
    const m = (this.material = new ShaderMaterial(
      'mist',
      scene,
      { vertexSource, fragmentSource },
      {
        attributes: ['position', 'uv', 'color'],
        uniforms: ['viewProjection', 'view', 'time', 'tint', 'drop'],
        samplers: ['grain'],
        needAlphaBlending: true,
      },
    ))
    m.backFaceCulling = false
    m.disableDepthWrite = true
    m.setTexture('grain', grain)
    const mesh = (this.mesh = new Mesh('vapour and droplets', scene)),
      v = new VertexData()
    v.positions = this.pos
    v.colors = this.data
    v.uvs = []
    v.indices = []
    for (let i = 0; i < this.count; i++) {
      const a = 4 * i
      v.indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
      v.uvs.push(-1, -1, 1, -1, 1, 1, -1, 1)
    }
    v.applyToMesh(mesh, true)
    mesh.material = m
    mesh.alwaysSelectAsActiveMesh = true
    mesh.isPickable = false
  }
  update(
    dt: number,
    c: Config,
    s: Sauna,
    props: { ladle: Mesh; log: Mesh; hatch: Mesh; bucket: Mesh },
    drops: Drop[] = [],
    ventOpen = c.vent,
  ) {
    let count = 0
    const add = (
      x: number,
      y: number,
      z: number,
      r: number,
      h: number,
      type: number,
      opacity: number,
    ) => {
      if (count >= this.count) return
      for (let i = 0; i < 4; i++) {
        const a = count * 4 + i
        this.pos.set([x, y, z], a * 3)
        this.data.set([r, h, type, opacity], a * 4)
      }
      count++
    }
    const { w, rear, sx, sz, bx, bz } = dimensions(c),
      vent = ventSpot(c),
      t = s.time,
      p = s.pourAge
    const { ladle, log, bucket } = props
    bucket.setEnabled(s.water > 0)
    bucket.rotation.set(
      0.052 * s.ripple * Math.sin(t * 13),
      0,
      0.072 * s.ripple * Math.cos(t * 10),
    )
    bucket.position.y = 0.49 + (0.238 * s.water) / 2000
    bucket.scaling.x = bucket.scaling.z = 0.86 + (0.14 * s.water) / 2000
    const lift = smooth(p / 0.65) * (1 - smooth((p - 1.6) / 0.62)),
      tilt = smooth((p - 0.53) / 0.29) * (1 - smooth((p - 1.35) / 0.31))
    ladle.position.set(
      bx - 0.057 + (sx + 0.21 - bx + 0.057) * lift,
      0.735 + 0.96 * lift,
      bz - 0.045 + (sz - bz - 0.13) * lift,
    )
    ladle.rotation.set(0, 2.62 - lift * 2.07, 0.11 + tilt * 1.17)
    const a = s.woodAge
    const door = Math.min(s.woodAge, s.matchAge)
    props.hatch.rotation.y =
      1.41 * smooth(door / 0.33) * (1 - smooth((door - 1.09) / 0.4))
    log.setEnabled(a < 1.04)
    if (a < 1.04) {
      const f = smooth(a / 1.04)
      log.position.set(
        sx + 0.42 * (1 - f),
        0.515 + 0.31 * Math.sin(f * 3.14),
        sz - 1.58 + 1.29 * f,
      )
      log.rotation.set(0.1, 0.75 * (1 - f), 0.34 * (1 - f))
    }
    if (s.matchAge < 1.5) {
      const f = smooth(s.matchAge / 1.5)
      add(
        sx - 0.39 + 0.44 * f,
        0.53 + 0.26 * (1 - f),
        sz - 0.56,
        0.037,
        0.089,
        -2,
        1 - f,
      )
      add(
        sx - 0.39 + 0.44 * f,
        0.53 + 0.26 * (1 - f),
        sz - 0.56,
        0.36,
        0.36,
        -3,
        1 - f,
      )
    }
    for (const d of drops) {
      add(d.pos.x, d.pos.y, d.pos.z, 0.0055, 0.0075 + Math.abs(d.vel.y) * 0.004, -4, 0.95)
      this.material.setVector3('drop', new V(...d.color))
    }
    for (const x of [-w + 0.28, w - 0.28])
      for (const z of [1.46, rear + 0.5])
        add(x, 1.76, z, 0.81, 0.9, -3, c.lamps * 0.54)
    if (s.burn > 0.01) {
      add(sx, 0.51, sz - 0.56, 0.85, 0.66, -3, s.burn * 0.41)
      add(sx, 1.08, sz, 0.54, 0.31, -3, s.burn * 0.23)
      for (let i = 0; i < 16; i++) {
        const k = (i * 0.397 + t * 0.69) % 1
        add(
          sx + 0.214 * Math.sin(i * 12 + k),
          0.42 + k * 0.29,
          sz - 0.495,
          0.003,
          0.011,
          -2,
          (1 - k) * s.burn,
        )
      }
    }
    if (p < 2) {
      // Sample a continuous stream by emission time. Each parcel falls under gravity.
      for (let i = 0; i < 220; i++) {
        const age = i * 0.0018,
          birth = p - age
        if (birth < 0.58 || birth > 1.3) continue
        const f = Math.sin((birth - 0.58) * 4.36),
          r = (0.004 + 0.012 * f) * Math.sqrt(s.amount / 200)
        const x = sx + 0.13 - 0.42 * age + 0.007 * Math.sin(birth * 63),
          y = 1.626 - 4.905 * age * age
        if (y > 1.103)
          add(
            x,
            y,
            sz - 0.153 + 0.009 * Math.sin(birth * 34),
            r,
            r + 0.004,
            -1,
            0.69,
          )
      }
      for (let i = 0; i < 98; i++) {
        const age = p - 0.91 - i * 0.0072
        if (age < 0 || age > 0.43) continue
        const y =
          1.121 + age * (1.15 + 0.81 * Math.sin(i * 33)) - 4.905 * age * age
        if (y > 1.06)
          add(
            sx + Math.sin(i * 87) * age * 0.69,
            y,
            sz - 0.15 + Math.cos(i * 87) * age * 0.69,
            0.006,
            0.009,
            -1,
            0.91,
          )
      }
    }
    if (s.refillAge < 1.5)
      for (let i = 0; i < 56; i++) {
        const h = i / 56
        add(
          bx + 0.115 + 0.003 * Math.sin(h * 25 + t * 18),
          bucket.position.y + (1.13 - bucket.position.y) * h,
          bz + 0.051,
          0.015,
          0.022,
          -1,
          0.66,
        )
      }
    this.emit += dt * (s.lastVapor * 0.29 + clamp((s.stones - 90) / 115) * 3)
    while (this.emit > 1 && this.cloud.length < 245) {
      this.emit--
      const r = Math.random
      this.cloud.push({
        pos: new V(sx + r() * 0.4 - 0.2, 1.09, sz - 0.15 + r() * 0.28 - 0.14),
        vel: new V((r() - 0.59) * 0.64, 0.52 + r() * 0.63, -r() * 0.41),
        age: 0,
        life: 2.6 + r() * 3.8,
        seed: r() * 40,
        size: (0.45 + r() * 0.47) * (s.lastVapor > 3 ? 1 : 0.52),
      })
    }
    this.emit = Math.min(this.emit, 2)
    this.cloud = this.cloud.filter((o) => o.age < o.life)
    for (const o of this.cloud) {
      o.age += dt
      const u = o.age / o.life,
        k = o.seed,
        q = o.pos
      // An open vent draws nearby steam towards its louvres.
      const to = vent.subtract(q),
        far = to.length(),
        pull = (ventOpen * 0.55) / (0.35 + far * far)
      q.x +=
        dt *
        (o.vel.x +
          0.16 * Math.sin(t * 2.4 + q.y * 2 + k * 0.27) +
          (to.x / far) * pull)
      q.z +=
        dt *
        (o.vel.z + 0.15 * Math.cos(q.x * 4 + t + k * 0.23) + (to.z / far) * pull)
      q.y +=
        dt *
        (o.vel.y * (1 - smooth((q.y - 1.85) / 0.62)) + (to.y / far) * pull * 0.6)
      // Puffs that reach the opening are carried away.
      if (far < 0.3 && ventOpen > 0.05) o.age += dt * 3 * ventOpen
      q.x = clamp(q.x, -w + 0.1, w - 0.1)
      q.z = clamp(q.z, rear + 0.1, 1.91)
      const r = o.size * (0.18 + 1.46 * smooth(u * 1.7))
      add(
        q.x,
        q.y,
        q.z,
        r,
        r * (1.49 - 0.74 * u),
        k,
        smooth(o.age * 5) * Math.pow(1 - u, 1.55) * 0.32,
      )
    }
    // Steam takes the share-weighted colour of the oils in the last pour.
    const goal = blend(s.pourMix, (i) => i.steam, pureSteam),
      ease = 1 - Math.exp(-dt * 2)
    for (let i = 0; i < 3; i++) this.tint[i] += (goal[i] - this.tint[i]) * ease
    this.material.setFloat('time', t).setVector3('tint', new V(...this.tint))
    this.mesh.subMeshes[0].indexCount = count * 6
    this.mesh.updateVerticesData('position', this.pos)
    this.mesh.updateVerticesData('color', this.data)
  }
}
