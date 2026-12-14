import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import { FireField } from './firefield'

export { FireField }

/**
 * GPU texture wrapper for FireField (RGBA = fire, char, foam, ember heat)
 * sampled in surface.frag for dynamic burning, charred timber, glowing ember
 * cracks and white extinguisher foam residue.
 */
export function fireMap(scene: Scene) {
  const field = new FireField()
  const room = RawTexture.CreateRGBATexture(
    field.data,
    field.size,
    field.size,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  )
  room.wrapU = room.wrapV = Texture.CLAMP_ADDRESSMODE
  function flush() {
    if (field.takeDirty()) room.update(field.data)
  }
  return {
    field,
    room,
    flush,
    clear() {
      field.clear()
      flush()
    },
  }
}
export type FireMap = ReturnType<typeof fireMap>
