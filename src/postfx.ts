// Screen impairment: one Babylon post-process on top of the finished frame,
// attached only while a channel is visible, so sober play costs nothing.
// The scene, the saunaAir() raymarch and the Effects mist are untouched;
// this only re-samples the final image. Quality 0 keeps the CSS path.
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess'
import { Effect } from '@babylonjs/core/Materials/effect'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Camera } from '@babylonjs/core/Cameras/camera'
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine'
import { channelsActive, type ScreenChannels } from './impairment'

const fragment = /* glsl */ `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D previousFrame;
uniform vec4 thermal; // frost, cold shock, heat, rebound
uniform vec4 pulse;   // time, motion comfort, remaining plunge wave, water film
uniform vec4 fxA;    // blur px, double-vision uv, ghost, chroma uv
uniform vec4 fxB;    // vignette, saturation, brightness, history available
uniform vec4 tint;   // rgb, amount
uniform vec4 motion; // smear direction (uv), texel size

vec3 soft(vec2 uv) {
  vec3 c = texture2D(textureSampler, uv).rgb;
  if (fxA.x < 0.06) return c;
  // Six golden-angle taps around the centre: a round, grain-free blur.
  vec2 r = motion.zw * fxA.x;
  vec3 sum = c * 1.6;
  float w = 1.6;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 2.39996 + 0.5;
    float d = sqrt((float(i) + 0.5) / 6.0);
    sum += texture2D(textureSampler, uv + vec2(cos(a), sin(a)) * r * d).rgb;
    w += 1.0;
  }
  return sum / w;
}

vec2 hash22(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

// Distances to two neighbouring ice grains give faceted boundaries. The
// displacement is constant per grain, so ice refracts rather than sparkles.
vec4 grains(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  float nearD = 9., nextD = 9.;
  vec2 facet = vec2(0.);
  for (int j=-1; j<=1; ++j) {
    for (int i=-1; i<=1; ++i) {
      vec2 b = vec2(float(i),float(j));
      vec2 h = hash22(cell + b);
      vec2 d = b + .12 + .76*h - f;
      float r = dot(d,d);
      if (r < nearD) {
        nextD = nearD;
        nearD = r;
        facet = h - .5;
      } else nextD = min(nextD, r);
    }
  }
  return vec4(facet, nextD - nearD, nearD);
}

void main(void) {
  vec2 uv = vUV;
  vec2 p = (vUV - .5) * 2.;
  float t = pulse.x;
  float edgeDist = length(p);
  float periphery = smoothstep(.34,1.22,edgeDist);
  float swell = 0.;
  float ice = 0., glint = 0.;
  if (thermal.y > .005) {
    float wave = (edgeDist - (1. - pulse.z) * 1.65) * 6.;
    swell = exp(-wave*wave) * pulse.z * min(1.,thermal.y*1.8) * pulse.y;
    float beat = .5 + .5 * sin(t*8.5);
    uv -= p * (.032*swell + .003*periphery*thermal.y*pulse.y*beat*beat*beat);
  }
  if (thermal.z > .005) {
    vec2 wobble = vec2(sin(p.y*22.-t*3.+sin(p.x*11.+t)),
                       sin(p.x*15.+t*1.7+sin(p.y*17.-t*4.)));
    uv += wobble * .0045 * thermal.z * periphery * pulse.y;
  }
  // Beads stick briefly, then run down at different speeds. Keep a clear
  // sightline around the reticle and drain the film as the player dries.
  float waterLight = 0.;
  if (pulse.w > .01 && periphery > .03) {
    vec2 grid = p * vec2(motion.w / motion.z, 1.) * 6.;
    float column = hash22(vec2(floor(grid.x), 21.)).x;
    grid.y += (1. - pulse.z) * (.4 + column*1.65) * pulse.y + column*8.;
    vec2 h = hash22(floor(grid));
    vec2 delta = fract(grid) - .5 + .52*(h - .5);
    delta.y *= .77 + .21*h.y;
    float size = .048 + .148*pow(h.x, 3.);
    vec2 normal = delta / size;
    float d = dot(normal,normal);
    float drop = (1. - smoothstep(.62,1.,d)) * periphery * pulse.w;
    uv -= normal * drop * .027 * pulse.y;
    float shine = length(normal - vec2(-.28,.45));
    waterLight = drop * (.85*exp(-shine*shine*27.) - .28*normal.y + .2*d);
  }
  if (thermal.x > .01 && periphery > .08) {
    vec2 q = p * vec2(motion.w / motion.z, 1.);
    vec2 bend = sin(q.yx*6.3 + sin(q*4.2)) + .33*sin(q.yx*22.);
    float rim = max(abs(p.x),abs(p.y))*.62 + edgeDist*.38;
    float depth = rim + .045*(bend.x+bend.y) + .38*thermal.x - 1.12;
    if (depth > -.13) {
      vec4 coarse = grains(q*8. + bend*.36);
      vec4 fine = grains(q*32. + bend*1.15 + coarse.xy);
      float growth = depth + .105*coarse.x + .06*fine.y - .06*coarse.w;
      ice = smoothstep(-.05,.24,growth) * thermal.x;
      float vein = 1. - smoothstep(.004,.045,coarse.z);
      float rime = 1. - smoothstep(.012,.13,fine.z);
      glint = ice * (.26*vein + .18*rime + .22*fine.x + .15*coarse.y);
      uv += ice * (.018*coarse.xy + .008*fine.xy) * pulse.y;
    }
  }
  uv = clamp(uv,vec2(.001),vec2(.999));
  vec3 col = soft(uv);
  // Double vision: a second, offset image drifting in and out.
  if (fxA.y > 0.00005) {
    float k = smoothstep(0.0, 0.0018, fxA.y) * 0.5;
    col = mix(col, soft(uv + vec2(fxA.y, fxA.y * 0.32)), k);
  }
  // Chromatic fringe, growing toward the edges.
  if (fxA.w > 0.00005) {
    vec2 d = (uv - 0.5) * fxA.w * 2.0;
    col.r = mix(col.r, texture2D(textureSampler, uv + d).r, 0.7);
    col.b = mix(col.b, texture2D(textureSampler, uv - d).b, 0.7);
  }
  // High keeps the last unfiltered frame. Balanced uses a short directional smear.
  if (fxA.z > 0.01 && fxB.w > .5) {
    col = mix(col, texture2D(previousFrame, uv - motion.xy * .35).rgb, fxA.z);
  } else if (fxA.z > 0.01 && dot(motion.xy, motion.xy) > 1e-8) {
    vec3 g = texture2D(textureSampler, uv - motion.xy * 0.35).rgb
      + texture2D(textureSampler, uv - motion.xy * 0.7).rgb
      + texture2D(textureSampler, uv - motion.xy).rgb;
    col = mix(col, g / 3.0, fxA.z);
  }
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, fxB.y) * fxB.z;
  // Rim like the #veil radial gradient: clear centre, coloured edge.
  vec2 e = (uv - 0.5) * 2.0;
  float rim = smoothstep(0.12, 0.82, length(e) * 0.7071);
  vec3 edge = mix(vec3(0.02, 0.012, 0.024), tint.rgb, clamp(tint.a * 2.5, 0.0, 1.0));
  col = mix(col, edge, rim * fxB.x);
  col += tint.rgb * tint.a * 0.05;
  col += vec3(.24,.56,.67) * swell * .52;
  col += vec3(.73,.92,1.) * waterLight;
  col += periphery * (vec3(.17,.067,.018)*thermal.w + vec3(.12,.035,.01)*thermal.z);
  vec3 frozen = vec3(.34,.66,.82) * (.52 + .65*l) + vec3(.72,.93,1.)*glint;
  col = mix(col, frozen, .65*ice);
  col += vec3(.52,.81,.94)*max(0.,glint);
  gl_FragColor = vec4(col, 1.0);
}
`

export type ScreenFx = ReturnType<typeof createScreenFx>

export function createScreenFx(cam: Camera, engine: AbstractEngine) {
  let pp: PostProcess | null = null
  let attached = false
  let failed = false
  let ch: ScreenChannels | null = null
  let motion = { x: 0, y: 0 }
  let historyValid = false
  function ensure(history: boolean) {
    if (pp || failed) return pp
    try {
      Effect.ShadersStore['saunaImpairFragmentShader'] = fragment
      pp = new PostProcess(
        'impairment',
        'saunaImpair',
        ['fxA', 'fxB', 'tint', 'motion', 'thermal', 'pulse'],
        ['previousFrame'],
        1,
        null,
        Texture.BILINEAR_SAMPLINGMODE,
        engine,
        history,
      )
      // Reusable post-process targets alternate on activation. Capture the
      // current input before Babylon advances its index to the previous one.
      // Only a visible High-quality ghost needs two targets, with no CPU copy.
      const pass = pp
      let current: PostProcess['inputTexture'] | undefined
      pass.onActivate = () => { current = pass.inputTexture }
      pass.onSizeChangedObservable.add(() => { historyValid = false })
      if (engine.getCaps().maxMSAASamples > 1)
        pp.samples = Math.min(history ? 2 : 4, engine.getCaps().maxMSAASamples)
      pp.onApply = (e) => {
        const c = ch
        if (!c || !current) return
        const previous = history && historyValid ? pass.inputTexture : current
        e._bindTexture('textureSampler', current.texture)
        e._bindTexture('previousFrame', previous.texture)
        const b = c.thermal
        e.setFloat4('thermal', b.frost, b.gasp, b.heat, b.glow)
        e.setFloat4('pulse', b.time, b.motion, b.impact, b.droplets)
        e.setFloat4('fxA', c.blur, c.doubleVision, c.ghost, c.chroma)
        e.setFloat4(
          'fxB',
          c.vignette,
          c.saturation,
          c.brightness,
          Number(history && historyValid),
        )
        historyValid = history
        e.setFloat4('tint', c.tint[0], c.tint[1], c.tint[2], c.tint[3])
        e.setFloat4(
          'motion',
          motion.x,
          motion.y,
          1 / Math.max(1, engine.getRenderWidth()),
          1 / Math.max(1, engine.getRenderHeight()),
        )
      }
    } catch {
      failed = true
      pp = null
    }
    return pp
  }
  return {
    /** False when the post-process could not be created (use CSS). */
    get supported() {
      return !failed
    },
    get active() {
      return attached
    },
    /**
     * Show `channels` (null or sober: detach). `turn` is the per-frame camera
     * turn in uv units, for ghost trails.
     */
    apply(channels: ScreenChannels | null, turn = { x: 0, y: 0 }, high = false) {
      const on = !!channels && channelsActive(channels)
      const history = high && on && channels.ghost > .01
      if (pp && pp.isReusable() !== history) {
        if (attached) cam.detachPostProcess(pp)
        attached = historyValid = false
        pp.dispose()
        pp = null
      }
      ch = channels
      motion = turn
      // Babylon redirects the scene to an offscreen target immediately on
      // attach, but skips the final blit while the shader is still compiling.
      // Keep rendering directly (with the CSS fallback) until it can draw.
      const p = on ? ensure(history) : null
      if (p?.isReady()) {
        if (!attached) cam.attachPostProcess(p)
        attached = true
      } else if (attached && pp) {
        cam.detachPostProcess(pp)
        attached = historyValid = false
      }
      return attached
    },
  }
}

const hex2 = (x: number) =>
  Math.round(Math.min(1, Math.max(0, x)) * 255)
    .toString(16)
    .padStart(2, '0')

/** CSS fallback (quality 0): the original filter + #veil path, channel-driven. */
export function cssScreen(ch: ScreenChannels) {
  return {
    filter:
      (ch.blur > 0.04 ? 'blur(' + ch.blur.toFixed(2) + 'px) ' : '') +
      'saturate(' +
      ch.saturation.toFixed(3) +
      ') brightness(' +
      ch.brightness.toFixed(3) +
      ')',
    veil: ch.vignette,
    rim:
      ch.tint[3] > 0.05
        ? '#' + hex2(ch.tint[0]) + hex2(ch.tint[1]) + hex2(ch.tint[2])
        : '#050306',
  }
}
