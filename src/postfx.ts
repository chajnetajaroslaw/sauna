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

void main(void) {
  vec2 uv = vUV;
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
        ['fxA', 'fxB', 'tint', 'motion'],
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
