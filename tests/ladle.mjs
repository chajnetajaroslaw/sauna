// Browser check for the steered ladle. Start `npx vite --port 5173` first.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const out = process.argv[2] || 'C:/Users/user/AppData/Local/Temp/claude/s/361421059667/scratchpad/shots'
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] })
const page = await browser.newPage({ viewport: { width: 960, height: 620 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e)
  console.log('PAGEERROR', e.message)
})
page.on('console', (m) => {
  if (m.type() === 'error') console.log('console.error', m.text().slice(-400))
})
try {
  await page.addInitScript(() => localStorage.setItem('loyly-design-v1', '{"quality":2,"steamQuality":2}'))
  await page.route('**/src/main.ts*', async (route) => {
    const response = await route.fetch()
    const code = (await response.text()) + '\nwindow.qa={c,s,view,sound};'
    await route.fulfill({ response, body: code })
  })
  await page.route('**/src/view.ts*', async (route) => {
    const response = await route.fetch()
    const code = (await response.text()).replace('cam.minZ =', 'window.cam=cam;window.dims=dimensions;cam.minZ =')
    await route.fulfill({ response, body: code })
  })
  await page.goto('http://localhost:' + (process.env.PORT || 5173) + '/')
  await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 })
  const frames = (n = 2) =>
    page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r(0) : requestAnimationFrame(f)); requestAnimationFrame(f) }), n)
  const capture = async (name) => {
    await frames(2)
    await page.screenshot({ path: out + '/' + name + '.jpg', quality: 90 })
    console.log('saved', name)
  }
  await page.evaluate(() => document.querySelector('[data-a="walk"]').click())
  const d = await page.evaluate(() => { const d = dims(qa.c); return { sx: d.sx, sz: d.sz, bx: d.bx, bz: d.bz } })
  console.log('dims', d)
  await page.evaluate(() => Object.assign(qa.s, { stones: 360, air: 80, wall: 60, lit: true, fuel: 3 }))
  const aim = (from, to) =>
    page.evaluate(([from, to]) => {
      cam.position.set(...from)
      cam.setTarget(cam.position.clone().set(...to))
      cam.getViewMatrix(true)
      return qa.view.hands.prompt()
    }, [from, to])
  // Scoop from the bucket.
  console.log(await aim([d.bx - 0.9, 1.44, d.bz], [d.bx, 0.72, d.bz]))
  await page.keyboard.press('KeyE')
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'water')
  // Stand in front of the stove, look at the stones.
  const eye = [d.sx - 1.05, 1.5, d.sz - 0.35]
  console.log(await aim(eye, [d.sx, 1.1, d.sz - 0.1]))
  await page.waitForTimeout(600)
  const active = await page.evaluate(() => qa.view.hands.pourMode.active)
  console.log('pour mode active', active)
  assert.ok(active)
  await capture('ladle-hover')
  const before = await page.evaluate(() => ({ loaded: qa.s.loaded, vapour: qa.s.vapour }))
  await page.evaluate(() => qa.view.hands.pourMode.pour(true))
  for (let i = 0; i < 6; i++) {
    await page.evaluate((i) => { for (let k = 0; k < 6; k++) qa.view.hands.pourMode.look(i % 2 ? -14 : 14, 3, 1) }, i)
    await page.waitForTimeout(140)
    if (i === 2) await capture('ladle-pour')
  }
  await capture('ladle-pour2')
  await page.waitForTimeout(1500)
  await page.evaluate(() => qa.view.hands.pourMode.pour(false))
  await capture('ladle-steam')
  const after = await page.evaluate(() => ({ loaded: qa.s.loaded, vapour: qa.s.vapour, holding: qa.view.hands.holding, boil: qa.s.grid.boilRate, maxDef: Math.max(...qa.s.grid.deficit) }))
  console.log('before', before, 'after', after)
  assert.ok(after.loaded < before.loaded)
  assert.ok(after.vapour > before.vapour)
  await page.waitForTimeout(2500)
  console.log('holding after empty:', await page.evaluate(() => qa.view.hands.holding))
  // Cost of the pour mode step + draw, measured in page.
  const cost = await page.evaluate(() => {
    const pm = qa.view.hands.pourMode
    const t0 = performance.now()
    for (let i = 0; i < 200; i++) pm.step(1 / 60, true, true)
    return (performance.now() - t0) / 200
  })
  console.log('pourMode.step ms/frame', cost.toFixed(4))
  assert.equal(errors.length, 0)
  console.log('Ladle passed')
} finally {
  await browser.close()
}
