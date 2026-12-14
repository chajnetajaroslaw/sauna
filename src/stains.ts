import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import { StainField, type StainWhere } from './stainfield'

export { StainField }

/**
 * Stain textures (yard ground + cabin floor and benches) sampled in surface.frag.
 * Same RawTexture / dirty-flag pattern as glass.ts.
 */
export function stains(scene: Scene) {
  const field = new StainField()
  const make = (where: StainWhere) => {
    const m = field.map(where)
    const tex = RawTexture.CreateRGBATexture(
      m.data,
      m.size,
      m.size,
      scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    )
    tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE
    return tex
  }
  const yard = make('yard'),
    room = make('indoor')
  /** Upload what changed. Cheap when nothing did. */
  function flush() {
    if (field.takeDirty('yard')) yard.update(field.yard.data)
    if (field.takeDirty('indoor')) room.update(field.indoor.data)
  }
  return {
    field,
    yard,
    room,
    flush,
    clear() {
      field.clear()
      flush()
    },
  }
}
export type Stains = ReturnType<typeof stains>
