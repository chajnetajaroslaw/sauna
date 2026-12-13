import { Batch, Surface as S, V, pi } from './geometry'
// Near shore in world space. The panorama supplies distant radiance only.
export function lakeside(g: Batch, w: number) {
  const rand = g.rnd
  g.box(0, 0, 45, 450, 230, 0.1, S.Glass, 1, 0)
  for (const dir of [-1, 1]) g.box(42 * dir, 0, 23, 0.1, 230, 44, S.Glass, 1, 0)
  g.box(0, -29, 22, 100, 0.1, 44, S.Glass, 1, 0)
  g.box(0, 36, 22, 100, 0.1, 44, S.Glass, 1, 0)
  g.box(0, -0.55, 2.65, 46, 1.3, 1.32, S.Bank, 1, 0)
  for (let j = 0; j < 125; j++) {
    const x = rand() * 22 - 11,
      z = rand() * 1.04 + 2.42
    g.oval(
      x,
      -0.25,
      z,
      0.21 + rand() * 0.45,
      0.27 + rand() * 0.32,
      0.24 + rand() * 0.34,
      S.Bank,
      rand() * 0.28 + 0.73,
      0.14,
      0,
      0,
      8,
    )
  }
  function pine(x: number, z: number, h: number, r: number) {
    const root = new V(x, -0.17, z)
    g.rod(root, new V(x, h, z), r * 0.12, S.Trunk, 1, 0.019, 9)
    for (let j = 0; j < 27; j++) {
      const y = h * (0.12 + j * 0.032),
        rad = (1 - y / h) * r * 1.35
      for (let i = 0; i < 8; i++) {
        const a = (i / 4) * pi + rand() * 0.69,
          dir = new V(Math.cos(a), 0, Math.sin(a)),
          side = new V(-dir.z, 0, dir.x)
        const length = (0.63 + rand() * 0.49) * rad,
          base = new V(x, y, z),
          slope = 0.22 + rand() * 0.38
        for (let f = 0; f < 10; f++) {
          const u = f / 10,
            p = base.add(dir.scale(length * u))
          p.y -= slope * length * (u - u * u * 0.43)
          const end = p.add(dir.scale(length * (0.12 + 0.09 * rand())))
          end.y -= 0.036 + rand() * 0.064
          const width = (0.1 + rand() * 0.22) * length * (1 - u * 0.79)
          for (const k of [-1, 1]) {
            const left = end.add(side.scale(k * width))
            left.y -= width * 0.54
            const norm = V.Cross(end.subtract(p), left.subtract(p))
              .normalize()
              .scale(-k)
            const start = g.pos.length / 3,
              shade = 0.61 + 0.37 * rand()
            g.vertex(p, norm, 0, 0, S.Pine, shade, u)
            g.vertex(end, norm, 1, 0, S.Pine, shade, u)
            g.vertex(left, norm, 1, 1, S.Pine, shade, u)
            g.idx.push(start, start + 1, start + 2)
          }
        }
      }
    }
  }
  pine(-w - 1.11, 3.83, 5.75, 1.03)
  pine(w - 0.98, 3.64, 4.35, 0.84)
  pine(-w - 1.98, 4.42, 3.38, 0.8)
  pine(w + 0.62, 4.42, 5.83, 1.04)
  for (let j = 0; j < 5; j++)
    for (const a of [-1, 1])
      pine(a * (w + 2.6 + j * 2.35), 3.7 + rand(), 3 + rand() * 5, 1.31)
  // Screen-facing quads with world-space trajectories.
  for (let i = 0; i < 4100; i++) {
    const start = g.pos.length / 3,
      seed = rand() * 33,
      p = new V(rand() * 24 - 12, rand() * 8, rand() * 15 + 2.22)
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      g.vertex(p, V.Up(), u, v, S.Snow, seed)
    g.quad(start, 2)
  }
}
