import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import type { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { V } from './geometry'
import { grate } from './barbecue'
import { yard } from './levels'
import {
  lampRGB,
  clamp,
  smooth,
  dimensions,
  type Config,
  type Sauna,
} from './model'
import { blend, fogParams, ingredient, pureSteam, total, type Mix, type RGB } from './infusions'
import {
  aromaCaps,
  hissPlan,
  moteBudget,
  moteField,
  paletteMix,
  pickSlot,
  PALETTE_SIZE,
  type Mote,
  type PaletteEntry,
} from './aromafx'
import { ventSpot } from './room'
import type { Drop } from './hands'
import type { PeeSystem } from './pee'
import type { VomitSystem } from './vomit'
import type { FireHotspot } from './firefield'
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
uniform float time,quality;
uniform vec3 tint,drop,lampColor,steamLight;
uniform vec3 aromaPalette[6];
vec3 pal(float slot){
 vec3 r=aromaPalette[0];
 for(int i=1;i<6;i++){if(float(i)<slot+.5)r=aromaPalette[i];}
 return r;
}
float nz(vec2 p){return texture2D(grain,p/256.).r;}
float f(vec2 p){return .51*nz(p)+.28*nz(2.07*p)+.14*nz(4.32*p)+.07*nz(8.7*p);}
void main(){
 float d=dot(q,q),k=attr.z,a=attr.w;
 if(d>=1.)discard;
 vec3 c=vec3(1.);
 if(k< -34.5){
   // Silky pale olive-green fart wisps (same soft organic curl as cigarette smoke).
   vec2 p=q*2.3+vec2(sin(time*.35)*.4,-time*.42);
   float fog=quality<.5?nz(p*2.1):f(p*1.5+vec2(nz(p+time*.2),nz(p-time*.22))*.9);
   float edge=pow(1.-d,1.45);
   c=mix(vec3(.62,.74,.48),vec3(.86,.91,.74),smoothstep(.2,.82,fog))*(.65+.35*lampColor);
   a*=edge*smoothstep(.12,.8,fog+.22);
 }else if(k< -33.5){
   // Thick billowing cabin fire smoke: dark charcoal curls with warm flickering fire underglow.
   vec2 p=q*2.6+vec2(sin(time*.5+q.y*2.)*.35,-time*.95);
   float fog=quality<.5?nz(p*2.):f(p*1.5+vec2(nz(p+time*.3),nz(p-time*.28))*1.2);
   float edge=pow(1.-d,1.35);
   float under=smoothstep(.45,-.75,q.y);
   vec3 soot=mix(vec3(.08,.07,.065),vec3(.24,.21,.19),smoothstep(.2,.85,fog));
   vec3 bounce=vec3(.95,.28,.04)*under*(.32+.2*sin(time*12.+q.x*6.));
   c=soot+bounce;
   a*=edge*smoothstep(.12,.82,fog+.18);
 }else if(k< -32.5){
   // Volumetric flickering flame tongue: hot incandescent core -> orange body -> licking crimson tips.
   float y=q.y*.5+.5;
   float width=mix(.88,.18,pow(y,1.15));
   float nx=q.x/max(.12,width);
   vec2 fp=vec2(nx*2.2+sin(time*3.2+y*4.)*.35,y*3.4-time*4.6);
   float n=quality<.5?nz(fp*2.2):f(fp*1.6+vec2(nz(fp+time*.8),0.)*1.4);
   float shape=(1.-nx*nx)*(1.-pow(y,1.35))*smoothstep(0.,.18,y);
   float flame=shape*(.55+1.15*n);
   if(flame<.12)discard;
   vec3 red=vec3(1.15,.16,.01);
   vec3 orange=vec3(1.95,.62,.05);
   vec3 core=vec3(2.8,2.1,1.15);
   c=mix(red,orange,smoothstep(.16,.52,flame));
   c=mix(c,core,smoothstep(.52,.92,flame)*(1.-y*.55));
   a*=smoothstep(.12,.55,flame);
 }else if(k< -31.5){
   // Pressurized fire-extinguisher CO2 / dry-foam billowing cloud.
   vec2 p=q*3.1+vec2(sin(time*2.2)*.4,-time*1.3);
   float puff=quality<.5?nz(p*2.1):f(p*1.6+vec2(nz(p+time*.6),nz(p-time*.5))*1.1);
   float rim=pow(1.-d,1.15);
   c=mix(vec3(.84,.90,.96),vec3(.99,.995,1.),smoothstep(.22,.82,puff));
   a*=rim*smoothstep(.08,.76,puff+.26);
 }else if(k< -30.5){
   // Blood drop (chopping wound): dark red with a wet highlight. fract(k) carries the light level.
   float L=clamp((k+31.45)/.9,0.,1.);
   float hi=smoothstep(.5,.05,length(q-vec2(-.3,.35)));
   c=(mix(vec3(.30,.012,.016),vec3(.55,.05,.05),1.-d)+vec3(.5,.3,.3)*hi*.5)*(.3+.7*L);
   a*=smoothstep(1.,.6,d);
 }else if(k< -29.5){
   // Wood chip: pale split wood or a darker bark fleck (variant in fract of the size).
   float L=clamp((k+30.45)/.9,0.,1.);
   float bark=step(.4,fract(attr.x*1000.));
   vec3 pale=mix(vec3(.80,.62,.40),vec3(.95,.82,.60),.5+.5*q.y);
   c=mix(pale,vec3(.30,.20,.13),bark)*(.25+.75*L);
   a*=smoothstep(1.,.55,d);
 }else if(k>=0.){
   // Plumes with a palette slot carry it as seed + 100*(slot+1).
   float slotCode=floor(k/100.+.001);
   k-=slotCode*100.;
   vec2 p=q*2.7+vec2(k*33.,-time*.74);
   float fog;
   if(quality<.5){
     vec2 v=vec2(nz(p+time*.21),nz(p*1.3-time*.23));
     fog=.71*nz(p*1.3+v*1.8)+.29*nz(p*3.+v);
   }else{
     vec2 v=vec2(f(p+time*.21),f(p*1.3-time*.23));
     fog=f(p*1.3+v*3.4);
   }
   a*=smoothstep(.0,.82,1.-d)*smoothstep(.21,.76,fog);
   c=mix(vec3(.84,.875,.91),tint,.29+fog*.4);
   if(slotCode>.5)c=mix(vec3(.84,.875,.91),pal(slotCode-1.),.2+fog*.3);
   c*=steamLight;
 }else if(k< -11.5){
   if(k< -19.5){
     // Palette vapour: like the plain vapour sprite but coloured by ingredient and shimmering.
     c=mix(vec3(.84,.875,.91),pal(floor(-k-20.+.5)),.62);
     a*=smoothstep(0.,1.,1.-d)*f(q*3.+time*.42)*(.9+.2*sin(time*5.+q.x*7.+q.y*5.));
   }else if(k> -12.75){
     // Aroma mote or sparkle: slot in the tenths, +.05 for the crisper sparkle style.
     float v=(-k-12.)*10.+.01;
     float spark=step(.25,fract(v));
     float tw=.55+.45*sin(time*(3.+q.x*2.)+q.y*9.);
     float core=pow(1.-sqrt(d),mix(1.6,3.,spark));
     c=mix(pal(floor(v)),vec3(1.,.97,.9),.35+.4*spark)*(.7+.3*lampColor);
     a*=core*mix(.7,1.,tw);
   }else if(k> -13.5){
     // Smoky tar wisp: brown-grey curls with low density.
     vec2 p=q*2.4+vec2(sin(time*.4)*.4,-time*.5);
     float fog=quality<.5?nz(p*2.1):f(p*1.5+vec2(nz(p+time*.2),nz(p-time*.23))*.9);
     c=mix(vec3(.30,.26,.22),vec3(.56,.5,.43),smoothstep(.2,.85,fog));
     a*=pow(1.-d,1.4)*smoothstep(.14,.8,fog+.2);
   }else if(k> -16.5&&k< -15.5){
     // Cartoon sick: pastel chunks with dark speckles and a glossy highlight.
     float hue=(-k-16.)/.45;
     vec3 beige=vec3(.78,.7,.46),ale=vec3(.86,.72,.28),pale=vec3(.66,.74,.4);
     c=hue<.5?mix(beige,ale,hue*2.):mix(ale,pale,hue*2.-1.);
     float speck=step(.72,nz(q*6.+hue*31.));
     c=mix(c,c*.52,speck*.55);
     float spec=pow(max(0.,1.-length(q-vec2(-.3,-.32))*2.2),2.);
     c+=vec3(.9,.88,.7)*spec*.45;
     a*=smoothstep(1.,.18,d)*.96;
   }else if(k> -17.5&&k< -16.5){
     // Expanding shock ring of a water hit on hot stone.
     float r=sqrt(d);
     float ring=smoothstep(.55,.9,r)*smoothstep(1.,.82,r);
     c=vec3(.93,.95,.97);
     a*=ring*.9;
   }else{
     c=vec3(.84,.875,.91);a*=smoothstep(0.,1.,1.-d)*f(q*3.+time*.42);
   }
 }else if(k< -10.5){
    // Yellowish-amber steamed pee fog / sizzle plume
    vec2 p=q*2.5+vec2(sin(time*.5)*.45,-time*.65);
    float fog=quality<.5?nz(p*2.1):f(p*1.6+vec2(nz(p+time*.24),nz(p-time*.26))*1.2);
    float edge=pow(1.-d,1.35);
    c=mix(vec3(.84,.79,.38),vec3(.98,.94,.62),smoothstep(.18,.82,fog));
    a*=edge*smoothstep(.12,.78,fog+.22);
 }else if(k< -9.5){
    // Bold glistening golden pee stream & lively splash beads
    float spec=smoothstep(.12,.62,abs(q.x+.34*q.y));
    float core=pow(1.-d,1.15);
    c=mix(vec3(.95,.76,.10),vec3(1.,.99,.78),spec*.68+core*.34);
    a*=smoothstep(1.,.12,d)*(.84+.16*core);
 }else if(k< -8.5){
    // Incandescent cigarette ember spark
    float core=pow(1.-d,2.);
    c=mix(vec3(1.,.26,.02),vec3(1.,.96,.72),core);
    a*=pow(1.-d,1.1);
 }else if(k< -7.5){
    // Silky blue-gray tobacco smoke (rings, exhales, sidestream wisps)
    vec2 p=q*2.3+vec2(sin(time*.35)*.4,-time*.48);
    float fog=quality<.5?nz(p*2.1):f(p*1.5+vec2(nz(p+time*.2),nz(p-time*.22))*.9);
    float edge=pow(1.-d,1.45);
    c=mix(vec3(.70,.76,.85),vec3(.94,.95,.97),smoothstep(.2,.82,fog));
    a*=edge*smoothstep(.12,.8,fog+.22);
 }else if(k< -6.5){
    c=mix(vec3(.94,.208,.014),vec3(1.,.87,.29),1.-d);a*=1.-d;
 }else if(k< -5.5){
    c=vec3(.75,.804,.861);a*=smoothstep(0.,1.,1.-d)*f(q*3.+time*.42);
 }else if(k< -4.5){
    c=lampColor;a*=pow(1.-sqrt(d),3.);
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
  /** Palette slot (0-based) of the ingredient this plume carries, or -1. */
  slot: number
}
/** One particle of a stove hiss burst. */
type Hiss = {
  pos: V
  vel: V
  age: number
  life: number
  size: number
  grow: number
  /** 0 vapour, 1 hot droplet, 2 shock ring */
  kind: 0 | 1 | 2
  slot: number
  opacity: number
  /** Droplets disappear when they fall below this height (default: the stove top). */
  floor?: number
}
type SmokeRing = {
  origin: V
  direction: V
  age: number
  life: number
  size: number
  speed: number
  seed: number
  combo: number
}
type SmokePuff = {
  pos: V
  vel: V
  age: number
  life: number
  size: number
  grow: number
  density: number
  seed: number
  buoyancy: number
  /** Rendered with the brown-grey tar wisp sprite instead of tobacco smoke. */
  tar?: boolean
  /** Rendered with silky pale-green fart wisps instead of tobacco smoke. */
  fart?: boolean
}
type Spark = {
  pos: V
  vel: V
  age: number
  life: number
  size: number
  ash: boolean
}
type FoamPuff = {
  pos: V
  vel: V
  age: number
  life: number
  size: number
  grow: number
}
export class Effects {
  /** Extra billboard writers (e.g. the steered ladle stream), called every frame. */
  hooks: ((
    add: (x: number, y: number, z: number, r: number, h: number, type: number, opacity: number) => void,
  ) => void)[] = []
  mesh: Mesh
  material: ShaderMaterial
  cloud: Puff[] = []
  breaths: { origin: V; direction: V; age: number; ring: boolean }[] = []
  rings: SmokeRing[] = []
  smokePuffs: SmokePuff[] = []
  sparks: Spark[] = []
  foamPuffs: FoamPuff[] = []
  emberTip: { pos: V; heat: number } | null = null
  clearSmoke() {
    this.breaths = []
    this.rings = []
    this.smokePuffs = []
    this.sparks = []
    this.foamPuffs = []
    this.hiss = []
    this.emberTip = null
  }
  /** Pressurized fire-extinguisher CO2 / foam cloud puff. */
  emitFoam(nozzle: V, direction: V) {
    const dir = direction.clone().normalize()
    const spread = 0.28
    const speed = 4.2 + Math.random() * 2.4
    this.foamPuffs.push({
      pos: nozzle.clone(),
      vel: new V(
        dir.x * speed + (Math.random() - 0.5) * spread * speed,
        dir.y * speed + (Math.random() - 0.45) * spread * speed,
        dir.z * speed + (Math.random() - 0.5) * spread * speed,
      ),
      age: 0,
      life: 0.65 + Math.random() * 0.45,
      size: 0.045 + Math.random() * 0.03,
      grow: 0.34 + Math.random() * 0.16,
    })
    if (this.foamPuffs.length > 180) this.foamPuffs.shift()
  }
  /** Soft visible exhale mist for the Breathing QTE minigame. */
  emitCalmBreath(eye: V, direction: V) {
    const dir = direction.clone().normalize()
    const origin = eye.add(new V(0, -0.06, 0)).addInPlace(dir.scale(0.18))
    for (let i = 0; i < 8; i++) {
      const spread = 0.22
      const vel = dir
        .scale(0.85 + Math.random() * 0.65)
        .addInPlaceFromFloats(
          (Math.random() - 0.5) * spread,
          (Math.random() - 0.3) * spread,
          (Math.random() - 0.5) * spread,
        )
      this.emitSmokePuff(origin, vel, 0.035, 0.24 + Math.random() * 0.1, 1.9 + Math.random() * 0.6, 0.26, 0.18)
    }
  }
  emitRing(eye: V, direction: V, size = 1, combo = 1) {
    const dir = direction.clone().normalize()
    this.rings.push({
      origin: eye.add(new V(0, -0.055, 0)).addInPlace(dir.scale(0.15)),
      direction: dir,
      age: 0,
      life: 3.9 + size * 0.65,
      size,
      speed: 2.15 + Math.min(combo - 1, 4) * 0.24,
      seed: Math.random() * 40,
      combo,
    })
    if (this.rings.length > 10) this.rings.shift()
  }
  emitSmokePuff(
    pos: V,
    vel: V,
    size: number,
    grow: number,
    life: number,
    density: number,
    buoyancy = 0.24,
    tar = false,
    fart = false,
  ) {
    this.smokePuffs.push({
      tar,
      fart,
      pos: pos.clone(),
      vel: vel.clone(),
      age: 0,
      life,
      size,
      grow,
      density,
      seed: Math.random() * 50,
      buoyancy,
    })
    if (this.smokePuffs.length > 260) this.smokePuffs.shift()
  }
  emitSparks(
    pos: V,
    count: number,
    speed: number,
    ashRatio = 0,
    sizeScale = 1,
  ) {
    for (let i = 0; i < count; i++) {
      const th = Math.random() * Math.PI * 2
      const up = 0.25 + Math.random() * 0.95
      const sp = speed * (0.4 + Math.random() * 0.85)
      const ash = Math.random() < ashRatio
      this.sparks.push({
        pos: pos.clone(),
        vel: new V(
          Math.cos(th) * sp,
          up * sp * (ash ? 0.25 : 0.85),
          Math.sin(th) * sp,
        ),
        age: 0,
        life: ash
          ? 0.6 + Math.random() * 0.45
          : 0.34 + Math.random() * 0.46,
        size:
          (ash
            ? 0.006 + Math.random() * 0.0055
            : 0.0055 + Math.random() * 0.0065) * sizeScale,
        ash,
      })
    }
    if (this.sparks.length > 160) this.sparks.splice(0, this.sparks.length - 160)
  }
  exhale(eye: V, direction: V, ring: boolean) {
    if (ring) {
      this.emitRing(eye, direction, 1, 1)
      return
    }
    const dir = direction.clone().normalize()
    const origin = eye.add(new V(0, -0.06, 0)).addInPlace(dir.scale(0.16))
    for (let i = 0; i < 10; i++) {
      const spread = 0.24
      const v = dir
        .scale(1.15 + Math.random() * 0.95)
        .addInPlaceFromFloats(
          (Math.random() - 0.5) * spread,
          (Math.random() - 0.4) * spread,
          (Math.random() - 0.5) * spread,
        )
      this.emitSmokePuff(origin, v, 0.032, 0.28 + Math.random() * 0.12, 2.5 + Math.random() * 0.9, 0.36, 0.26)
    }
  }
  /** Pooled stove hiss particles (water meeting hot stones). */
  hiss: Hiss[] = []
  /** Slots of the colour palette currently sent to the shader. */
  palette: PaletteEntry[] = []
  private tarAcc = 0
  private fartAcc = 0
  private aromaMix: Mix = {}
  private pourMixRef: Mix = {}
  private aromaRealism = true
  private aromaFx = 1
  private mote: Mote = { x: 0, y: 0, z: 0, size: 0, alpha: 0 }
  private paletteData = new Float32Array(PALETTE_SIZE * 3)
  /** Silky pale-green wisp trail released on a fart (cigarette-smoke subtlety). */
  emitFart(origin: V, backDir: V) {
    const dir = backDir.clone().normalize()
    for (let i = 0; i < 6; i++) {
      const vel = dir
        .scale(0.32 + Math.random() * 0.45)
        .addInPlaceFromFloats(
          (Math.random() - 0.5) * 0.48,
          0.06 + Math.random() * 0.16,
          (Math.random() - 0.5) * 0.48,
        )
      const p = origin.add(
        new V(
          (Math.random() - 0.5) * 0.16,
          (Math.random() - 0.5) * 0.1,
          (Math.random() - 0.5) * 0.16,
        ),
      )
      this.emitSmokePuff(
        p,
        vel,
        0.04 + Math.random() * 0.025,
        0.3 + Math.random() * 0.18,
        2.5 + Math.random() * 1.2,
        0.24 + Math.random() * 0.08,
        0.13,
        false,
        true,
      )
    }
  }
  /**
   * A cough: a few puffs of fog-coloured breath plus tiny spray droplets from the mouth.
   */
  emitCough(mouth: V, forward: V, heavy = false) {
    for (let i = 0; i < (heavy ? 7 : 5); i++) {
      const vel = forward
        .scale(1.4 + Math.random() * 1.3)
        .addInPlaceFromFloats(
          (Math.random() - 0.5) * 0.85,
          (Math.random() - 0.55) * 0.65,
          (Math.random() - 0.5) * 0.85,
        )
      this.emitSmokePuff(mouth, vel, 0.03, 0.28 + Math.random() * 0.14, 1.6 + Math.random() * 0.8, 0.3, 0.22)
    }
    for (let i = 0; i < 5 && this.hiss.length < 90; i++) {
      const v = forward.scale(1 + Math.random() * 1.2)
      this.hiss.push({
        pos: mouth.clone(),
        vel: new V(
          v.x + (Math.random() - 0.5) * 0.7,
          v.y + (Math.random() - 0.5) * 0.5,
          v.z + (Math.random() - 0.5) * 0.7,
        ),
        age: 0,
        life: 0.55,
        size: 0.004 + Math.random() * 0.003,
        grow: 0,
        kind: 1,
        slot: -1,
        opacity: 0.8,
        floor: mouth.y - 0.9,
      })
    }
  }
  /**
   * Water hit a hot stone: burst of fast tinted vapour, a shock ring and
   * sizzling droplets. `evaporated` is the water mass (ml) that hit,
   * `stoneTemp` the temperature (C) of the stone it hit. Called by the
   * current pour and, later, per ladle water hit. Quality gated by `aromaFx`.
   */
  beerBurst(p: V, amount: number, heat: number, temperature: number, quality: number) {
    const power = clamp(heat * amount)
    if (power <= 0.01) return
    this.hissBurst(p.x, 1.14, p.z, 320 * power, temperature, { beer: amount })
    const count = Math.min(245 - this.cloud.length, Math.ceil([14, 26, 38][quality] * power))
    for (let i = 0; i < count; i++) {
      const a = i * 2.4, r = Math.random() * 0.22
      this.cloud.push({
        pos: new V(p.x + Math.cos(a) * r, 1.14 + Math.random() * 0.12, p.z + Math.sin(a) * r),
        vel: new V(Math.cos(a) * 0.42, 0.48 + Math.random() * 1.25, Math.sin(a) * 0.42),
        age: 0, life: 2.1 + Math.random() * 2.8, seed: Math.random() * 40,
        size: (0.52 + Math.random() * 0.56) * Math.sqrt(power), slot: -1,
      })
    }
  }
  hissBurst(
    x: number,
    y: number,
    z: number,
    evaporated: number,
    stoneTemp: number,
    mix: Mix = this.pourMixRef,
  ) {
    const plan = hissPlan(evaporated, stoneTemp, this.aromaFx, this.aromaMix)
    if (plan.vapour <= 0) return
    const r = Math.random
    const palette = this.aromaRealism ? paletteMix(mix, this.aromaMix) : []
    const room = 90 - this.hiss.length
    const power = Math.min(1, plan.power)
    for (let i = 0; i < Math.min(plan.vapour, room); i++) {
      const th = r() * Math.PI * 2,
        speed = 0.8 + r() * 1.4 * (0.6 + 0.4 * power)
      this.hiss.push({
        pos: new V(x + (r() - 0.5) * 0.18, y, z + (r() - 0.5) * 0.18),
        vel: new V(Math.cos(th) * speed, 0.6 + r() * 1.2, Math.sin(th) * speed),
        age: 0,
        life: 0.35 + r() * 0.55,
        size: 0.05,
        grow: 0.14 + r() * 0.1 + 0.05 * power,
        kind: 0,
        slot: pickSlot(palette, r()),
        opacity: 0.2 + 0.18 * power,
      })
    }
    if (plan.ring && this.hiss.length < 90)
      this.hiss.push({
        pos: new V(x, y + 0.03, z),
        vel: V.Zero(),
        age: 0,
        life: 0.35,
        size: 0.35,
        grow: 0.5 + 0.35 * power,
        kind: 2,
        slot: -1,
        opacity: 0.5,
      })
    for (let i = 0; i < Math.min(plan.droplets, 90 - this.hiss.length); i++) {
      const th = r() * Math.PI * 2,
        speed = 0.5 + r() * 1.1
      this.hiss.push({
        pos: new V(x + (r() - 0.5) * 0.14, y + 0.02, z + (r() - 0.5) * 0.14),
        vel: new V(Math.cos(th) * speed, 1.1 + r() * 1.4, Math.sin(th) * speed),
        age: 0,
        life: 0.5,
        size: 0.0055 + r() * 0.0035,
        grow: 0,
        kind: 1,
        slot: -1,
        opacity: 0.9,
      })
    }
    if (plan.embers) this.emitSparks(new V(x, y + 0.04, z), plan.embers, 1.6, 0, 0.9)
  }
  emit = 0
  transferId = -1
  transferStart = V.Zero()
  transferYaw = 0
  tint: RGB = [...pureSteam]
  count = 2600
  pos = new Float32Array(this.count * 12)
  data = new Float32Array(this.count * 16)
  constructor(scene: Scene, grain: Texture) {
    const m = (this.material = new ShaderMaterial(
      'mist',
      scene,
      { vertexSource, fragmentSource },
      {
        attributes: ['position', 'uv', 'color'],
        uniforms: [
          'viewProjection',
          'view',
          'time',
          'tint',
          'drop',
          'lampColor',
          'steamLight',
          'quality',
          'aromaPalette',
        ],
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
    eye = V.Zero(),
    forward = V.Forward(),
    hand = V.Zero(),
    pee?: PeeSystem,
    vomit?: VomitSystem,
    fireHotspots: FireHotspot[] = [],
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
      if (opacity < 0.003) return
      for (let i = 0; i < 4; i++) {
        const a = count * 4 + i
        const p = 3 * a,
          d = 4 * a
        this.pos[p] = x
        this.pos[p + 1] = y
        this.pos[p + 2] = z
        this.data[d] = r
        this.data[d + 1] = h
        this.data[d + 2] = type
        this.data[d + 3] = opacity
      }
      count++
    }
    this.aromaRealism = c.aromaRealism
    this.aromaFx = c.autoQuality ? Math.min(c.aromaFx, c.quality) : c.aromaFx
    this.aromaMix = s.aromas
    this.pourMixRef = s.pourMix
    this.palette =
      c.aromaRealism && this.aromaFx > 0 ? paletteMix(s.pourMix, s.aromas) : []
    {
      const d = this.paletteData
      d.fill(1)
      this.palette.forEach((e, i) => d.set(e.color, i * 3))
      this.material.setArray3('aromaPalette', d as unknown as number[])
    }
    const { w, rear, door: entry, sx, sz, bx, bz } = dimensions(c),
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
    const quick = s.transfer === 'saunaQuick'
    const a = s.woodAge
    const door = Math.min(s.woodAge, s.matchAge)
    const auto = quick
      ? smooth(s.transferAge / 0.15) * (1 - smooth((s.transferAge - 0.46) / 0.24))
      : smooth(door / 0.33) * (1 - smooth((door - 1.09) / 0.4))
    props.hatch.rotation.y +=
      (1.51 * (s.hatchOpen ? 1 : auto) - props.hatch.rotation.y) *
      (1 - Math.exp(-dt * (quick ? 20 : 12)))
    const manual = !!s.transfer
    log.setEnabled(
      quick ? s.transferAge < 0.44 : manual ? s.transferAge < 0.29 : a < 1.04,
    )
    if (manual) {
      if (this.transferId !== s.transferId || s.transferAge < dt) {
        this.transferId = s.transferId
        this.transferStart.copyFrom(hand)
        this.transferYaw = Math.atan2(forward.x, forward.z) - Math.PI / 2 - 0.24
      }
      const tub = s.transfer === 'tub'
      const dest = tub ? yard(c.level).stove : { x: sx, z: sz }
      const f = quick
        ? smooth((s.transferAge - 0.1) / 0.34)
        : smooth(s.transferAge / 0.29)
      const lip = new V(
        dest.x,
        tub ? 0.455 : 0.52,
        dest.z + (tub ? 0.44 : -0.64),
      )
      const inner = new V(
        dest.x,
        tub ? 0.38 : 0.47,
        dest.z + (tub ? 0.144 : -0.25),
      )
      const start = this.transferStart
      log.position.copyFrom(
        f < 0.72
          ? V.Lerp(start, lip, f / 0.72)
          : V.Lerp(lip, inner, (f - 0.72) / 0.28),
      )
      log.position.y += 0.043 * Math.sin(f * Math.PI)
      const spin =
        this.transferYaw - Math.round(this.transferYaw / Math.PI) * Math.PI
      log.rotation.set(
        0,
        spin * (1 - smooth(f / 0.72)),
        0.13 * Math.sin(f * Math.PI),
      )
      log.scaling.setAll(tub ? 1 - 0.19 * f : 1)
    } else if (a < 1.04) {
      log.scaling.setAll(1)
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
      add(
        d.pos.x,
        d.pos.y,
        d.pos.z,
        d.id === 'beer' ? 0.011 : 0.0055,
        d.id === 'beer'
          ? 0.015 + Math.abs(d.vel.y) * 0.0065
          : 0.0075 + Math.abs(d.vel.y) * 0.004,
        -4,
        0.95,
      )
      this.material.setVector3('drop', new V(...d.color))
    }
    const lamp = new V(...lampRGB(c))
    this.material.setVector3('lampColor', lamp)
    const scatter = c.aromaRealism ? .24 * clamp(c.lamps) : 0
    this.material.setVector3('steamLight', V.Lerp(V.One(), lamp, scatter))
    const land = yard(c.level)
    const { stove, tub } = land
    // Volumetric toroidal smoke rings — drift, expand, swirl and leapfrog in world space.
    this.rings = this.rings.filter((r) => r.age < r.life)
    for (const r of this.rings) {
      r.age += dt
      const u = clamp(r.age / r.life)
      const axis = r.direction
      const refUp = Math.abs(axis.y) > 0.92 ? V.Right() : V.Up()
      const right = V.Cross(axis, refUp).normalize()
      const up = V.Cross(right, axis).normalize()
      const travel = 0.06 + r.speed * (1 - Math.exp(-1.12 * r.age))
      const center = r.origin.add(axis.scale(travel))
      center.y += 0.48 * u * u
      center.x += (s.outdoors ? 0.36 : 0.14) * u * u
      if (s.breeze > 0.02 && !s.outdoors) {
        const toRing = center.subtract(eye)
        const push = dt * s.breeze * Math.exp(-0.4 * toRing.lengthSquared()) * 2.2
        r.origin.addInPlace(forward.scale(push))
      }
      const segs = c.steamQuality < 1 ? 28 : 42
      const radius = (0.026 + 0.32 * Math.sqrt(u)) * r.size
      const tube = (0.014 + 0.105 * u) * r.size
      const fadeIn = smooth(r.age * 7.5)
      const alpha = fadeIn * 0.62 * Math.pow(1 - u, 1.38)
      for (let j = 0; j < segs; j++) {
        const a = (j * 2 * Math.PI) / segs
        // Poloidal vortex roll around the ring cross-section + gentle organic undulation.
        const curlPhase = r.age * 4.2 + j * 0.55 + r.seed
        const radialCurl = Math.cos(curlPhase) * tube * 0.28
        const axialCurl = Math.sin(curlPhase) * tube * 0.32
        const wave = 0.048 * u * u * Math.sin(5 * a + 2.4 * t + r.seed)
        const rad = radius + radialCurl
        const p = center
          .add(right.scale(Math.cos(a) * rad))
          .addInPlace(up.scale(Math.sin(a) * rad))
          .addInPlace(axis.scale(axialCurl + wave))
        p.y += u * u * 0.08 * Math.cos(j * 2.3 + t + r.seed)
        add(p.x, p.y, p.z, tube, tube, -8, alpha)
      }
    }
    // Continuous exhale clouds, cough bursts & delicate sidestream wisps.
    this.smokePuffs = this.smokePuffs.filter((o) => o.age < o.life)
    for (const o of this.smokePuffs) {
      o.age += dt
      const u = clamp(o.age / o.life)
      const drag = Math.exp(-dt * 2.15)
      o.vel.scaleInPlace(drag)
      const q = o.pos
      q.x +=
        dt *
        (o.vel.x +
          0.11 * Math.sin(t * 2.2 + q.y * 3.1 + o.seed) +
          (s.outdoors ? 0.14 * u : 0))
      q.z += dt * (o.vel.z + 0.11 * Math.cos(t * 1.9 + q.x * 3.1 + o.seed))
      q.y += dt * (o.vel.y + o.buoyancy * (0.45 + 0.7 * u))
      if (s.breeze > 0.02 && !s.outdoors) {
        const d = q.subtract(eye)
        const force = dt * s.breeze * Math.exp(-0.5 * d.lengthSquared()) * 4.5
        q.x += force * forward.x
        q.z += force * forward.z
        q.y += force * (forward.y - 0.35)
      }
      if (!s.outdoors && ventOpen > 0.05) {
        const toV = vent.subtract(q),
          far = Math.max(0.25, toV.length()),
          pull = (dt * ventOpen * 0.38) / (0.35 + far * far)
        q.addInPlace(toV.scale(pull / far))
      }
      const distCam = V.Dot(q.subtract(eye), forward)
      if (distCam < 0.04) continue
      const r = o.size + o.grow * Math.sqrt(u)
      const fade = smooth(o.age * 8.5) * Math.pow(1 - u, 1.45) * smooth(distCam / 0.11)
      add(q.x, q.y, q.z, r, r * (1.06 + 0.14 * u), o.fart ? -35 : o.tar ? -13 : -8, o.density * fade)
    }
    // Pressurized fire-extinguisher CO2 / foam clouds.
    this.foamPuffs = this.foamPuffs.filter((fp) => fp.age < fp.life)
    for (const fp of this.foamPuffs) {
      fp.age += dt
      const u = clamp(fp.age / fp.life)
      const drag = Math.exp(-dt * 4.4)
      fp.vel.scaleInPlace(drag)
      fp.vel.y -= 0.75 * dt
      fp.pos.addInPlace(fp.vel.scale(dt))
      const r = fp.size + fp.grow * Math.sqrt(u)
      const fade = smooth(fp.age * 16) * Math.pow(1 - u, 1.25)
      add(fp.pos.x, fp.pos.y, fp.pos.z, r, r * 0.96, -32, 0.78 * fade)
    }
    // Dynamic spreading cabin fire hotspots: volumetric flame tongues, dark smoke & rising embers!
    if (fireHotspots.length > 0) {
      const qualMul = c.steamQuality === 0 ? 1 : c.steamQuality === 1 ? 2 : 3
      for (let hi = 0; hi < fireHotspots.length; hi++) {
        const hs = fireHotspots[hi]
        const flames = Math.max(2, Math.round(qualMul * (1.2 + hs.intensity * 1.4)))
        for (let fi = 0; fi < flames; fi++) {
          const ph = (t * (1.9 + 0.35 * (fi % 3)) + hi * 0.37 + fi * 0.29) % 1
          const ang = hi * 2.3 + fi * 2.1 + Math.sin(t * 2.4 + fi) * 0.4
          const rad = hs.radius * (0.25 + 0.65 * ((fi * 0.618) % 1))
          const fx = hs.x + Math.cos(ang) * rad
          const fz = hs.z + Math.sin(ang) * rad
          const hScale = (0.24 + 0.48 * hs.intensity) * (0.75 + 0.45 * Math.sin(t * 9 + hi + fi))
          const fy = hs.y + 0.08 + ph * hScale * 0.65
          add(
            fx,
            fy,
            fz,
            0.14 + 0.16 * hs.intensity,
            hScale,
            -33,
            (1 - ph * 0.75) * clamp(0.45 + hs.intensity * 0.65),
          )
        }
        // Dark-amber curling fire smoke rising above each hotspot
        const sm = (t * 0.55 + hi * 0.43) % 1
        add(
          hs.x + 0.14 * Math.sin(t * 1.4 + hi),
          hs.y + 0.35 + sm * 1.85,
          hs.z + 0.14 * Math.cos(t * 1.1 + hi),
          0.22 + sm * 0.48,
          0.24 + sm * 0.46,
          -34,
          (1 - sm) * hs.intensity * 0.68,
        )
        // Lively rising glowing ember sparks
        for (let ei = 0; ei < 2; ei++) {
          const eu = (t * 0.95 + hi * 0.51 + ei * 0.47) % 1
          add(
            hs.x + 0.22 * Math.sin(t * 4.2 + hi * 3 + ei * 7),
            hs.y + 0.18 + eu * 1.65,
            hs.z + 0.22 * Math.cos(t * 3.7 + hi * 5 + ei * 4),
            0.008 * (1 - 0.5 * eu),
            0.014 * (1 - 0.5 * eu),
            -9,
            (1 - eu * eu) * hs.intensity,
          )
        }
      }
    }
    // Glowing cigarette ember sparks & falling ash flecks.
    this.sparks = this.sparks.filter((sp) => sp.age < sp.life)
    for (const sp of this.sparks) {
      sp.age += dt
      const u = clamp(sp.age / sp.life)
      sp.vel.y -= (sp.ash ? 2.4 : 6.8) * dt
      sp.vel.scaleInPlace(Math.exp(-dt * (sp.ash ? 3.2 : 1.4)))
      sp.pos.addInPlace(sp.vel.scale(dt))
      if (sp.ash) {
        sp.pos.x += Math.sin(t * 9 + sp.life * 20) * 0.08 * dt
      }
      add(
        sp.pos.x,
        sp.pos.y,
        sp.pos.z,
        sp.size * (1 - 0.45 * u),
        sp.size * (sp.ash ? 1.15 : 1.55) * (1 - 0.4 * u),
        sp.ash ? -6 : -9,
        (sp.ash ? 0.65 : 0.98) * (1 - u * u),
      )
    }
    // Subtle cozy ember glow halo at the live cigarette tip.
    if (this.emberTip && this.emberTip.heat > 0.08) {
      const h = this.emberTip.heat
      const p = this.emberTip.pos
      const rad = 0.016 + 0.042 * h * h
      add(p.x, p.y, p.z, rad, rad, -3, 0.14 + 0.44 * h * h)
    }
    // Store the release direction in world space so you can walk around a ring.
    this.breaths = this.breaths.filter((b) => b.age < 3.2)
    for (const b of this.breaths) {
      b.age += dt
      const u = b.age / 3.2,
        axis = b.direction
      const right = V.Cross(axis, V.Up()).normalize(),
        up = V.Cross(right, axis)
      const center = b.origin.add(
        axis.scale(0.19 + 1.94 * (1 - Math.exp(-1.6 * b.age))),
      )
      center.y += 0.53 * u * u
      center.x += 0.23 * u * u
      const count = b.ring ? 52 : 24
      for (let j = 0; j < count; j++) {
        const a = (j * 2 * Math.PI) / count
        const radius = b.ring ? 0.035 + 0.29 * Math.sqrt(u) : 0.018 + u * 0.17
        const p = center
          .add(right.scale(Math.cos(a) * radius))
          .addInPlace(up.scale(Math.sin(a) * radius))
        p.addInPlace(
          axis.scale(
            b.ring
              ? 0.044 * u * Math.sin(5 * a + 3 * t)
              : -j * (0.002 + 0.045 * u),
          ),
        )
        p.y += u * u * 0.12 * Math.cos(j * 2.7 + t)
        const r = b.ring ? 0.016 + u * 0.13 : 0.039 + u * 0.34
        add(p.x, p.y, p.z, r, r, -6, (b.ring ? 0.69 : 0.24) * (1 - u) ** 1.35)
      }
    }
    for (let i = 0; i < 2; i++) {
      const food = s.grill[i],
        p = grate(c, i)
      if (!s.cookingPower(i)) continue
      if (!food || food.flight) continue
      const burnt = food.state === 'Burnt'
      for (let j = 0; j < 16; j++) {
        const u = (j / 16 + t * 0.63) % 1
        const x = p.x + 0.104 * Math.sin(j * 3.8) + u * u * 0.18
        const z = p.z + 0.057 * Math.cos(j * 7.9)
        const r = 0.034 + 0.134 * u
        add(
          x,
          p.y + 0.015 + u * (burnt ? 1.03 : 0.64),
          z,
          r,
          r * 1.45,
          -6,
          (1 - u) * (burnt ? 0.62 : 0.23),
        )
        if (j < 5)
          add(x, p.y + 0.026 + u * 0.23, z, 0.003, 0.009, -7, 0.93 * (1 - u))
      }
    }
    for (let i = 0; i < 34; i++) {
      const u = (i / 34 + t * 0.28) % 1,
        a = i * 13.97
      const drift = 0.6 * u * u + 0.11 * Math.sin(t + i)
      if (s.tubWater > 17)
        add(
          tub.x + 0.73 * Math.sin(a) + drift,
          0.87 + u * 0.88,
          tub.z + 0.73 * Math.cos(a),
          0.21 + 0.42 * u,
          0.49,
          -6,
          (1 - u) * clamp((s.tubWater - 17) / 17) * 0.45,
        )
      if (s.tubHeat > 0.01)
        add(
          stove.x + drift,
          2.95 + u * 1.86,
          stove.z - 0.12,
          0.129 + u * 0.49,
          0.32 + u * 0.31,
          -6,
          (1 - u) * s.tubHeat * 0.39,
        )
      if (s.burn > 0.01)
        add(
          sx + drift,
          4.78 + u * 2.35,
          sz + 0.218,
          0.18 + u * 0.57,
          0.38 + u * 0.35,
          -6,
          (1 - u) * s.burn * 0.39,
        )
      if (s.fire > 0.15 && fireHotspots.length === 0) {
        const h = u * (s.fire - 0.15)
        add(
          sx + 0.44 * Math.sin(a),
          0.16 + h,
          sz - 0.65 + 0.125 * Math.cos(a),
          0.16,
          0.34,
          -33,
          (1 - u) * s.fire,
        )
        add(
          sx + 0.42 * Math.sin(a),
          0.47 + u * 1.92,
          sz - 0.64,
          0.31,
          0.41,
          -34,
          s.fire * (1 - u) * 0.6,
        )
      }
      if ((s.doorOpen || s.doorPuff > 0) && s.ceilingSteam + s.mist > 0.02) {
        const puffScale = s.doorOpen ? 1 : clamp(s.doorPuff / 0.85) * 0.72
        add(
          entry + 0.39 * Math.sin(a) + drift,
          1.39 + 0.42 * Math.cos(a) + u * 0.96,
          rear - 0.16 - u * 2.1,
          0.37 + 0.54 * u,
          0.34 + u * 0.52,
          -6,
          (1 - u) * clamp((s.ceilingSteam + s.mist) * 0.42) * 0.65 * puffScale,
        )
      }
    }
    for (const x of [-w + 0.28, w - 0.28])
      for (const z of [1.46, rear + 0.5])
        add(x, 1.76, z, 0.81, 0.9, -5, c.lamps * 0.54)
    if (s.cold > 0.2 && s.outdoors && !s.diving) {
      for (let j = 0; j < 8; j++) {
        const f = (t * 0.42 + j * 0.019) % 1
        if (f > 0.53) continue
        const breath = eye.add(forward.scale(0.21 + 0.7 * f))
        add(
          breath.x + 0.085 * Math.sin(17 * j) * f,
          breath.y - 0.13 + 0.46 * f,
          breath.z,
          0.052 + 0.33 * f,
          0.051 + 0.32 * f,
          -6,
          s.cold * (0.6 - f),
        )
      }
    }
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
    for (const hook of this.hooks) hook(add)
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
    if (s.refillLeft > 0)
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
    // Ballistic pee stream (smoothly sub-sampled for an unbroken glistening arc), splashes & steam wisps.
    if (pee) {
      const ps = pee.parcels
      for (let i = 0; i < ps.length; i++) {
        const cur = ps[i]
        const prev = i > 0 ? ps[i - 1] : undefined
        const connected =
          prev &&
          cur.id === prev.id + 1 &&
          cur.age < 0.46 &&
          Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z) < 0.36
        const segs = connected ? 4 : 1
        for (let sIdx = 0; sIdx < segs; sIdx++) {
          const frac = segs > 1 ? sIdx / segs : 0
          const x = connected ? prev.x + (cur.x - prev.x) * frac : cur.x
          const y = connected ? prev.y + (cur.y - prev.y) * frac : cur.y
          const z = connected ? prev.z + (cur.z - prev.z) * frac : cur.z
          const breakup = clamp(1 - cur.age * 0.42, 0.62, 1)
          const r = cur.radius * breakup
          const stretch =
            r * (1.28 + Math.min(1.85, Math.hypot(cur.vx, cur.vy, cur.vz) * 0.28))
          add(x, y, z, r, stretch, -10, 0.92 * breakup)
        }
      }
      for (const sp of pee.splashes) {
        const u = clamp(sp.age / sp.life)
        const r = sp.size * (1 - 0.38 * u)
        add(sp.x, sp.y, sp.z, r, r * 1.32, -10, 0.85 * (1 - u))
      }
      for (const wisp of pee.wisps) {
        const u = clamp(wisp.age / wisp.life)
        const distCam =
          (wisp.x - eye.x) * forward.x +
          (wisp.y - eye.y) * forward.y +
          (wisp.z - eye.z) * forward.z
        if (distCam < 0.05) continue
        const r = wisp.size + wisp.grow * Math.sqrt(u)
        const fade =
          smooth(wisp.age * 6.5) * Math.pow(1 - u, 1.35) * smooth(distCam / 0.14)
        add(
          wisp.x,
          wisp.y,
          wisp.z,
          r,
          r * (1.15 + 0.2 * u),
          wisp.yellow ? -11 : -6,
          wisp.density * fade,
        )
      }
    }
    // Cartoon vomit: stretched chunks and spray, droplets and steam wisps.
    if (vomit) {
      for (const q of vomit.parcels) {
        const type = -16 - q.hue * 0.45
        const speed = Math.hypot(q.vx, q.vy, q.vz)
        const stretch = q.radius * (1.1 + Math.min(1.2, speed * 0.16))
        add(q.x, q.y, q.z, q.radius * (q.chunk ? 1.25 : 1), stretch, type, 0.95)
      }
      for (const sp of vomit.splashes) {
        const u = clamp(sp.age / sp.life)
        add(sp.x, sp.y, sp.z, sp.size * (1 - 0.3 * u), sp.size * 1.3, -16 - sp.hue * 0.45, 0.85 * (1 - u))
      }
      for (const w of vomit.wisps) {
        const u = clamp(w.age / w.life)
        const distCam = (w.x - eye.x) * forward.x + (w.y - eye.y) * forward.y + (w.z - eye.z) * forward.z
        if (distCam < 0.05) continue
        const r = w.size + w.grow * Math.sqrt(u)
        add(w.x, w.y, w.z, r, r * 1.2, -11, w.density * smooth(w.age * 6.5) * Math.pow(1 - u, 1.35) * smooth(distCam / 0.14))
      }
    }
    const plume = [0.27, 0.63, 1][c.steamQuality]
    const plumeSlot = this.aromaRealism && this.aromaFx > 0 && this.palette.length > 0
    this.material.setFloat('quality', c.steamQuality)
    this.emit +=
      plume * dt * (s.lastVapor * 0.29 + s.snowVapor * 0.28 + clamp((s.stones - 90) / 115) * 3)
    while (this.emit > 1 && this.cloud.length < 245) {
      this.emit--
      const r = Math.random
      this.cloud.push({
        // Steam rises where the water actually boils (stone grid centroid).
        pos:
          s.snowVapor > 0 || s.grid.boilRate > 0.5 || s.pot.location === 'stove' && s.pot.temp >= 99.9
            ? new V(s.steamX + r() * 0.24 - 0.12, 1.1, s.steamZ + r() * 0.2 - 0.1)
            : new V(sx + r() * 0.4 - 0.2, 1.09, sz - 0.15 + r() * 0.28 - 0.14),
        vel: new V((r() - 0.59) * 0.64, 0.52 + r() * 0.63, -r() * 0.41),
        age: 0,
        life: 2.6 + r() * 3.8,
        seed: r() * 40,
        size: (0.45 + r() * 0.47) * (s.lastVapor > 3 ? 1 : 0.52),
        slot: plumeSlot ? pickSlot(this.palette, r()) : -1,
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
      // Tinted plumes spiral gently so different aromas read as bands in the column.
      const swirl = o.slot >= 0 ? 0.05 : 0
      q.x +=
        dt *
        (o.vel.x +
          0.16 * Math.sin(t * 2.4 + q.y * 2 + k * 0.27) +
          swirl * Math.sin(t * 3 + k) +
          (to.x / far) * pull)
      q.z +=
        dt *
        (o.vel.z +
          0.15 * Math.cos(q.x * 4 + t + k * 0.23) +
          swirl * Math.cos(t * 3 + k) +
          (to.z / far) * pull)
      q.y +=
        dt *
        (o.vel.y * (1 - smooth((q.y - 1.85) / 0.62)) +
          (to.y / far) * pull * 0.6)
      // Fan strokes push a cone of air forward and roll the upper plume down.
      if (s.breeze > 0.01 && !s.outdoors) {
        const d = q.subtract(eye),
          along = V.Dot(d, forward)
        const force =
          dt *
          s.breeze *
          clamp(along + 0.46) *
          Math.exp(-0.59 * d.lengthSquared()) *
          6
        q.x += force * (forward.x - 0.5 * d.z)
        q.z += force * (forward.z + 0.5 * d.x)
        q.y = Math.max(0.16, q.y + force * (forward.y - 0.76))
      }
      if (s.doorOpen) {
        const force = (dt * 1.56) / (0.46 + Math.hypot(entry - q.x, q.z - rear))
        q.x += (entry - q.x) * force
        q.z += (rear - q.z) * force
        if (q.z < rear + 0.36) o.age += dt * 6
      }
      // Puffs that reach the opening are carried away.
      if (far < 0.3 && ventOpen > 0.05) o.age += dt * 3 * ventOpen
      q.x = clamp(q.x, -w + 0.1, w - 0.1)
      q.z = clamp(q.z, rear + 0.1, 1.91)
      // Avoid overdraw from billboards behind or right on the camera.
      const distance = V.Dot(q.subtract(eye), forward)
      if (distance < 0.045 || (s.outdoors && !s.doorOpen)) continue
      const r = o.size * (0.18 + 1.46 * smooth(u * 1.7))
      add(
        q.x,
        q.y,
        q.z,
        r,
        r * (1.49 - 0.74 * u),
        o.slot >= 0 ? k + 100 * (o.slot + 1) : k,
        (smooth(distance / 0.17) *
          smooth(o.age * 5) *
          Math.pow(1 - u, 1.55) *
          0.32) /
          Math.sqrt(plume),
      )
    }
    // ---- Aroma effects: hiss burst, motes, tar wisps, ceiling layering (quality gated) ----
    {
      const caps = aromaCaps(this.aromaFx)
      const visible = !(s.outdoors && !s.doorOpen)
      const behind = (x: number, y: number, z: number) =>
        (x - eye.x) * forward.x + (y - eye.y) * forward.y + (z - eye.z) * forward.z < 0.05
      // Stove hiss burst particles. Always integrated so a burst drains even if the setting changes.
      for (let i = this.hiss.length - 1; i >= 0; i--) {
        const h = this.hiss[i]
        h.age += dt
        if (h.age >= h.life) {
          this.hiss[i] = this.hiss[this.hiss.length - 1]
          this.hiss.pop()
          continue
        }
        const u = h.age / h.life
        if (h.kind === 0) {
          h.vel.scaleInPlace(Math.exp(-dt * 2.6))
          h.vel.y += dt * 0.5
          h.pos.addInPlace(h.vel.scale(dt))
        } else if (h.kind === 1) {
          h.vel.y -= 9.81 * dt
          h.pos.addInPlace(h.vel.scale(dt))
          if (h.pos.y < (h.floor ?? 1.04) && h.vel.y < 0) {
            h.age = h.life
            continue
          }
        }
        if (!visible || this.count - count < 40 || behind(h.pos.x, h.pos.y, h.pos.z)) continue
        if (h.kind === 0) {
          const r = h.size + h.grow * Math.sqrt(u)
          add(
            h.pos.x,
            h.pos.y,
            h.pos.z,
            r,
            r * 1.1,
            h.slot >= 0 ? -20 - h.slot : -6,
            h.opacity * Math.pow(1 - u, 1.2) * smooth(h.age * 16),
          )
        } else if (h.kind === 1) {
          add(h.pos.x, h.pos.y, h.pos.z, h.size, h.size * 1.4, -1, h.opacity * (1 - u * u))
        } else {
          const r = h.size + h.grow * smooth(u)
          add(h.pos.x, h.pos.y, h.pos.z, r, r * 0.6, -17, h.opacity * (1 - u) * (1 - u))
        }
      }
      if (caps.motes > 0 && !s.outdoors && total(s.aromas) > 0.02) {
        // Stateless twinkling motes and sparkles, lit by the lamps.
        let left = Math.max(0, this.count - count - 250)
        const mt = moteBudget(s.aromas, caps.motes)
        for (let b = 0; b < mt.length && left > 0; b++) {
          const o = mt[b]
          const found = this.palette.findIndex((e) => e.id === o.id)
          const slot = Math.max(0, found),
            type = -12 - 0.1 * slot - (o.sparkle ? 0.05 : 0)
          for (let i = 0; i < o.n && left > 0; i++) {
            const m = moteField(i + b * 977, t, w, rear, this.mote)
            if (m.alpha < 0.02 || behind(m.x, m.y, m.z)) continue
            const size = m.size * (o.sparkle ? 1.3 : 2.1)
            add(m.x, m.y, m.z, size, size, type, m.alpha * (o.sparkle ? 0.95 : 0.7))
            left--
          }
        }
      }
      // Tar wisps curl up from the stones while scorched oil or burnt meat hangs in the air.
      const tarK = clamp((s.aromas.tar || 0) + 0.6 * (s.aromas.char || 0))
      if (caps.tar > 0 && tarK > 0.04 && !s.outdoors) {
        this.tarAcc += dt * (4 + 5 * tarK)
        let live = 0
        for (const o of this.smokePuffs) if (o.tar) live++
        const r = Math.random
        while (this.tarAcc >= 1) {
          this.tarAcc--
          if (live >= caps.tar || this.smokePuffs.length > 230) continue
          live++
          this.emitSmokePuff(
            new V(sx + r() * 0.4 - 0.2, 1.12, sz - 0.15 + r() * 0.3 - 0.15),
            new V((r() - 0.5) * 0.2, 0.18 + r() * 0.2, (r() - 0.5) * 0.2),
            0.04,
            0.2 + r() * 0.1,
            2.2 + r() * 1.6,
            0.18,
            0.26,
            true,
          )
        }
      } else this.tarAcc = 0
      // Subtle low-hanging pale-green wisps while fart gas lingers indoors.
      const fartK = clamp((s.aromas.fart || 0) * 0.65)
      if (caps.tar > 0 && fartK > 0.12 && !s.outdoors) {
        this.fartAcc += dt * (1.4 + 3.2 * fartK)
        let live = 0
        for (const o of this.smokePuffs) if (o.fart) live++
        const maxFart = Math.max(8, Math.floor(caps.tar * 0.45))
        const r = Math.random
        while (this.fartAcc >= 1) {
          this.fartAcc--
          if (live >= maxFart || this.smokePuffs.length > 230) continue
          live++
          this.emitSmokePuff(
            new V((r() * 2 - 1) * (w - 0.45), 0.38 + r() * 0.85, rear + 0.35 + r() * (1.9 - rear - 0.5)),
            new V((r() - 0.5) * 0.12, 0.06 + r() * 0.1, (r() - 0.5) * 0.12),
            0.055,
            0.28 + r() * 0.14,
            2.6 + r() * 1.5,
            0.11 + 0.09 * fartK,
            0.1,
            false,
            true,
          )
        }
      } else this.fartAcc = 0
      // Ceiling layering: big slow billboards under the roof tinted by the lightest aroma, drifting to the vent.
      if (caps.ceiling > 0 && this.palette.length > 0 && !s.outdoors && s.ceilingSteam > 0.1) {
        let best = 0,
          bestLift = -1
        this.palette.forEach((e, i) => {
          const lift = (ingredient(e.id)?.lift ?? 0) * e.share
          if (lift > bestLift) {
            bestLift = lift
            best = i
          }
        })
        const n = Math.min(
          Math.round(caps.ceiling * clamp(s.ceilingSteam / 2.5)),
          Math.max(0, this.count - count - 250),
        )
        const h01 = (k: number) => {
          const x = Math.sin(k * 12.9898) * 43758.5453
          return x - Math.floor(x)
        }
        for (let i = 0; i < n; i++) {
          const life = 14 + 6 * h01(i + 3),
            u = (t / life + h01(i * 3.1)) % 1,
            cycle = Math.floor(t / life + h01(i * 3.1)),
            sd = i * 7 + cycle * 31
          const x0 = (h01(sd + 1) * 2 - 1) * (w - 0.4),
            z0 = rear + 0.4 + h01(sd + 2) * (2 - rear - 0.8)
          const dx = vent.x - x0,
            dz = vent.z - z0,
            dl = Math.max(0.3, Math.hypot(dx, dz))
          const travel = (0.05 + 0.1 * h01(sd + 3)) * u * life
          const x = x0 + (dx / dl) * Math.min(travel, dl * 0.85),
            z = z0 + (dz / dl) * Math.min(travel, dl * 0.85),
            y = 2.15 + 0.35 * h01(sd + 4)
          if (behind(x, y, z)) continue
          const r = 0.45 + 0.4 * h01(sd + 5)
          add(x, y, z, r, r * 0.7, -20 - best, Math.sin(Math.PI * u) * 0.11 * clamp(s.ceilingSteam / 3))
        }
      }
    }
    // Steam takes the share-weighted colour of the oils in the last pour (or steamed pee!).
    let goal: RGB
    if (c.aromaRealism) {
      // Chroma-limited scatter tint of the air, easing back to warm pure steam.
      const fp = fogParams(s.aromas, s.scent),
        pour = fogParams(s.pourMix),
        k = Math.max(fp.tintAmt, 0.5 * pour.tintAmt * (s.pourAge < 6 ? 1 : 0))
      const aim: RGB = fp.tintAmt >= 0.5 * pour.tintAmt ? fp.tint : pour.tint
      goal = [0, 1, 2].map((i) => pureSteam[i] + (aim[i] - pureSteam[i]) * k) as RGB
    } else {
      const baseGoal = blend(s.pourMix, (i) => i.steam, pureSteam)
      goal =
        s.aromas.pee && s.aromas.pee > 0.05
          ? blend(s.aromas, (i) => i.steam, baseGoal)
          : baseGoal
    }
    const ease = 1 - Math.exp(-dt * 2)
    for (let i = 0; i < 3; i++) this.tint[i] += (goal[i] - this.tint[i]) * ease
    this.material.setFloat('time', t).setVector3('tint', new V(...this.tint))
    this.mesh.subMeshes[0].indexCount = count * 6
    this.mesh.updateVerticesData('position', this.pos)
    this.mesh.updateVerticesData('color', this.data)
  }
}
