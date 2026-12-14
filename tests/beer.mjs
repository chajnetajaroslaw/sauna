// Browser scenario (needs npm run dev on :5173, or set PORT): check for multi-beer, spilling, tub exit and YouTube history.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'

const port = process.env.PORT || '5173'
const outDir = process.env.SMOKE_SHOTS || '.'
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] })
const A = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const B = 'https://youtu.be/9bZkp7q19f0'
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 700 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(
    ([a, b]) =>
      localStorage.setItem(
        'loyly-youtube-v1',
        JSON.stringify({ recent: [a, b], favourites: [] }),
      ),
    [A, B],
  )
  await page.route('**/src/main.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      body: (await response.text()) + '\nwindow.qa={c,s,view,sound,handle};',
    })
  })
  await page.route('**/src/view.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      body: (await response.text()).replace('cam.minZ =', 'window.cam=cam;cam.minZ ='),
    })
  })
  await page.goto('http://localhost:' + port + '/')
  await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 })
  const frames = (n) =>
    page.evaluate(async (n) => {
      while (n-- > 0) await new Promise((r) => requestAnimationFrame(r))
    }, n)
  const snap = async (name) => {
    await frames(3)
    await page.screenshot({ path: path.join(outDir, name + '.jpg'), quality: 88 })
  }
  const aim = (pos, at) =>
    page.evaluate(
      async ([p, t]) => {
        cam.position.set(...p)
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        cam.setTarget(cam.position.clone().set(...t))
        cam.getViewMatrix(true)
        return qa.view.hands.prompt()
      },
      [pos, at],
    )
  const H = (expr) => page.evaluate(expr)

  // --- YouTube history in the music panel ---
  await H(() => qa.handle('music'))
  await frames(2)
  assert.equal(await page.locator('.ytRow').count(), 2)
  await page.locator('[data-a="ytfav-r-0"]').click()
  assert.equal(await page.locator('.ytHead').count(), 2, 'favourites section appears')
  assert.equal(await page.locator('[data-a="ytfav-r-0"]').getAttribute('class'), 'ytIcon faved')
  await page.locator('[data-a="ytdel-r-1"]').click()
  assert.equal(await page.locator('.ytRow').count(), 2, '1 recent + 1 favourite')
  const stored = await H(() => JSON.parse(localStorage.getItem('loyly-youtube-v1')))
  assert.deepEqual(stored, { recent: [A], favourites: [A] })
  await snap('yt_history')
  await H(() => qa.handle('close'))

  // --- Configurator renders 8 fittings incl. Beer Inside ---
  await H(() => qa.handle('design'))
  await frames(2)
  assert.equal(await page.locator('.fittingCard').count(), 8)
  assert.equal(await page.locator('[data-a="switch-saunaBeer"]').count(), 1)
  await snap('configurator')
  await H(() => qa.handle('undo'))
  await H(() => qa.handle('close'))

  await H(() => {
    qa.c.hour = 12
    qa.handle('walk')
  })
  await frames(4)

  // --- Two beers from the endless table crate ---
  const table = [[4.1, 1.44, -5.35], [3.97, 0.97, -6.38]]
  assert.match(await aim(...table), /Take Beer/)
  await H(() => qa.view.hands.use())
  await frames(4)
  assert.equal(await H(() => qa.view.hands.altLabel()), '')
  assert.match(await aim(...table), /Take Beer/)
  await H(() => qa.view.hands.use())
  await frames(6)
  assert.equal(await H(() => qa.view.hands.holding), 'beer')
  assert.equal(await H(() => qa.view.hands.offhand), 'beer')
  assert.equal(
    await H(() => cam.getScene().getMeshByName('left beer').isEnabled()),
    true,
  )
  // Pop the right cap while looking at the sky, then pour some out.
  await aim([4.0, 1.44, -5.15], [2.0, 1.85, -8.5])
  await H(() => qa.view.hands.use())
  await frames(50)
  assert.equal(await H(() => qa.view.hands.beerState().opened), true)
  assert.equal(await H(() => qa.view.hands.altLabel()), 'Spill beer')
  await H(() => qa.view.hands.beerSpill(true))
  await page.waitForTimeout(700)
  const midSpill = await H(() => ({
    drops: qa.view.hands.drops.filter((d) => d.id === 'beer').length,
    st: qa.view.hands.beerState(),
  }))
  await snap('spilling_outside')
  await page.waitForTimeout(500)
  await H(() => qa.view.hands.beerSpill(false))
  await frames(20)
  const after = await H(() => qa.view.hands.beerState())
  console.log('mid spill', midSpill, 'after', after.level)
  assert.ok(midSpill.drops > 3, 'beer drops are falling')
  assert.equal(midSpill.st.spilling, true)
  assert.ok(after.level < 0.95 && after.level > 0, 'spilling drains the bottle')
  assert.equal(after.spilling, false)

  // --- Put both down on the table (left first), then fill to 5 → FIFO keeps 4 ---
  await aim([4.1, 1.44, -5.35], [3.85, 0.87, -6.48])
  await page.keyboard.down('KeyG')
  await page.waitForFunction(() => cam.getScene().getMeshByName('beer placement preview')?.isEnabled())
  const ghost = () => H(() => cam.getScene().getMeshByName('beer placement preview').position.asArray())
  const first = await ghost()
  await aim([4.1, 1.44, -5.35], [3.7, 0.87, -6.48])
  await frames(3)
  const last = await ghost()
  assert.ok(Math.abs(last[0] - first[0]) > .08)
  assert.equal(await H(() => qa.s.placedBeers.length), 0)
  await snap('beer_preview')
  await page.keyboard.up('KeyG')
  const landing = await H(() => qa.s.placedBeers.map(b => [b.x, b.y, b.z])[0])
  // The disabled mesh retains the last rendered position, including breathing.
  assert.deepEqual(landing, await ghost())
  await frames(3)
  await aim([4.1, 1.44, -5.35], [3.85, 0.87, -6.48])
  await page.keyboard.press('KeyG')
  await frames(3)
  assert.equal(await H(() => qa.s.placedBeers.length), 2)
  assert.equal(await H(() => qa.view.hands.holding), '')
  const footBottle = await H(() => {
    const b = qa.s.placedBeers[1]
    return { d: Math.hypot(b.x - cam.position.x, b.z - cam.position.z), y: b.y }
  })
  assert.ok(footBottle.d < 0.5, 'short-press G places beer safely near feet: ' + footBottle.d)
  assert.ok(footBottle.y < 0.3, 'short-press G places beer on ground at feet, not table: ' + footBottle.y)
  for (let i = 0; i < 3; i++) {
    await aim(...table)
    await H(() => qa.view.hands.use())
    await frames(3)
    await aim([4.1 + 0.12 * i, 1.44, -5.35], [3.7 + 0.12 * i, 0.87, -6.5])
    await H(() => qa.view.hands.putBeerDown())
    await frames(3)
  }
  const placed = await H(() => ({
    n: qa.s.placedBeers.length,
    levels: qa.s.placedBeers.map((b) => +b.level.toFixed(2)),
    visible: [0, 1, 2, 3].map((i) =>
      cam.getScene().getMeshByName(i ? 'beer ' + i : 'beer').isEnabled(),
    ),
  }))
  console.log('placed', placed)
  assert.equal(placed.n, 4)
  assert.deepEqual(placed.visible, [true, true, true, true])
  await snap('four_bottles')

  // Pick a placed (partly spilled) bottle back up: keeps its level & open state.
  const spilledIdx = await H(() => qa.s.placedBeers.findIndex((b) => b.opened))
  assert.ok(spilledIdx >= 0)
  const sb = await page.evaluate((i) => qa.s.placedBeers[i], spilledIdx)
  assert.match(await aim([sb.x + 0.2, 1.44, sb.z + 0.9], [sb.x, sb.y + 0.02, sb.z]), /Take Beer · \d+%/)
  await H(() => qa.view.hands.use())
  await frames(3)
  const picked = await H(() => qa.view.hands.beerState())
  assert.equal(picked.opened, true)
  assert.ok(Math.abs(picked.level - sb.level) < 0.01)

  // --- Indoors: pour it on hot stones → Steamed beer ---
  const stonesAim = await H(async () => {
    const { dimensions } = await import('/src/model.ts')
    const { sx, sz } = dimensions(qa.c)
    qa.s.doorOpen = false
    qa.s.stones = 185
    return [sx, sz]
  })
  const [sx, sz] = stonesAim
  await aim([sx - 0.55, 1.5, sz - 0.6], [sx, 1.1, sz])
  await frames(10)
  assert.equal(await H(() => qa.s.outdoors), false)
  await H(() => qa.view.hands.beerSpill(true))
  await page.waitForTimeout(1500)
  await snap('stones_spill')
  await H(() => qa.view.hands.beerSpill(false))
  await frames(10)
  const inside = await H(() => ({ beer: qa.s.aromas.beer || 0, scent: qa.s.scent }))
  console.log('indoor aroma', inside)
  assert.ok(inside.beer > 0.05, 'beer on stones builds Steamed beer aroma')

  // --- Tub: cigarette rings and C to climb out ---
  await H(() => qa.view.hands.toss())
  await frames(30)
  assert.match(await aim([4.4, 1.44, -5.35], [4.445, 0.909, -6.555]), /Take Cigarette/)
  await H(() => qa.view.hands.use())
  await frames(6)
  await aim([-2.35, 1.44, -5.41], [-2.35, 0.91, -7.3])
  await H(() => qa.view.hands.use())
  await frames(12)
  assert.equal(await H(() => qa.s.bathing), true)
  assert.match(await H(() => qa.view.hands.altLabel()), /ring/)
  assert.equal(await H(() => document.getElementById('exitTubBtn').hidden), false)
  await H(() => qa.view.hands.alternate()) // unlit: announces instead of crashing
  await page.keyboard.press('KeyC')
  await frames(6)
  assert.equal(await H(() => qa.s.bathing), false)

  console.log('errors', errors)
  assert.deepEqual(errors, [])
  console.log('BEER CHECK OK')
} finally {
  await browser.close()
}
