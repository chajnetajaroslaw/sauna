// Browser check for the steered ladle. Start `npx vite --port 5173` first.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const out = process.argv[2] || 'checks/ladle'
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
  await page.routeWebSocket('**/*', () => {})
  await page.addInitScript(quality => localStorage.setItem("loyly-design-v1", JSON.stringify({quality})), Number(process.env.QUALITY ?? 2))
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
  // Force the very first heat flash. A screenshot taken after shader compilation
  // misses the blank frames, so sample the back buffer on each render instead.
  const flash = await page.evaluate(() => new Promise(resolve => {
    const scene = cam.getScene(), gl = scene.getEngine()._gl
    const px = new Uint8Array(4)
    let frames = 0, blank = 0, active = 0
    const observer = scene.onAfterRenderObservable.add(() => {
      const colors = new Set()
      for (let x = 1; x < 10; x += 2) {
        gl.readPixels(x * gl.drawingBufferWidth / 10, gl.drawingBufferHeight / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
        colors.add(px.slice(0, 3).join())
      }
      if (colors.size < 2) blank++
      if (qa.view.screenFx.active) active++
      if (++frames < 26) qa.s.events.push({kind:'wave',value:8})
      else {
        scene.onAfterRenderObservable.remove(observer)
        resolve({blank, active, quality: qa.c.quality})
      }
    })
  }))
  console.log('first heat flash', flash)
  assert.equal(flash.blank, 0)
  assert.equal(flash.active > 0, flash.quality !== 0)
  if (flash.quality === 2) {
    // History requires a different target layout. Check first activation and
    // switch back while the heat tint is still enabled.
    await page.evaluate(() => { qa.s.alcohol = .9 })
    await page.waitForFunction(() => cam._postProcesses.some(p => p?.isReusable() && p.isReady()))
    await frames(5)
    await capture('history')
    assert.equal(await page.evaluate(() => cam.getScene().getEngine()._gl.getError()), 0)
    await page.evaluate(() => {
      qa.s.alcohol = 0
      qa.s.events.push({kind:'wave', value:8})
    })
    await page.waitForFunction(() => !cam._postProcesses.some(p => p?.isReusable()))
  }
  const bucket = () => aim([d.bx - 0.9, 1.44, d.bz], [d.bx, 0.72, d.bz])
  const stones = () => aim([d.sx - 1.05, 1.5, d.sz - 0.35], [d.sx, 1.1, d.sz - 0.1])
  const use = () => page.keyboard.press('KeyE')
  const loaded = () => page.evaluate(() => qa.s.loaded)
  await page.mouse.move(480, 300)
  assert.match(await bucket(), /Scoop 200/)
  await page.mouse.wheel(0,-100)
  await page.waitForFunction(() => qa.c.dose === 350)
  await page.waitForTimeout(120)
  await page.mouse.wheel(0,100)
  await page.waitForFunction(() => qa.c.dose === 200)
  await use()
  assert.equal(await loaded(),200)
  console.log(await stones())
  await frames(6)
  assert.equal(await page.evaluate(() => qa.view.hands.pourMode.active), false)
  await page.mouse.down()
  await page.waitForFunction(() => qa.s.loaded < 185, null, {timeout: 5000})
  await page.mouse.move(550, 313, {steps: 6})
  await capture('ladle-pour')
  await page.mouse.up()
  const remaining = await loaded()
  assert.ok(remaining > 40 && remaining < 185)
  await page.waitForTimeout(600)
  assert.equal(await loaded(), remaining)
  assert.ok(await page.evaluate(() => qa.s.vapour > 7 && Math.max(...qa.s.grid.deficit) > 0))
  await stones()
  await page.mouse.click(480,300)
  assert.equal(await loaded(),0)
  assert.equal(await page.evaluate(() => qa.s.amount),remaining)
  await page.waitForFunction(() => qa.s.pourAge > 1.5)
  await capture('ladle-steam')
  await page.waitForFunction(() => qa.s.pourAge > 2.3)
  await bucket()
  await use()
  await stones()
  await page.evaluate(() => { qa.c.ladleSteer = false })
  await page.mouse.down()
  await page.waitForTimeout(500)
  assert.equal(await loaded(), 200)
  await page.mouse.up()
  assert.equal(await loaded(),0)
  await page.waitForFunction(() => qa.s.pourAge > 2.3)
  await bucket()
  await use()
  await page.evaluate(() => { qa.c.ladleSteer = true })
  await stones()
  await page.mouse.down()
  await page.waitForFunction(() => qa.s.loaded === 0, null, {timeout: 15000})
  await page.mouse.up()
  await page.waitForFunction(() => !qa.view.hands.holding)
  assert.ok(await page.evaluate(() => qa.s.pourAge > 3 && qa.s.water === 1400))
  // Mouse cancellation preserves the scoop for keyboard quick-pour.
  await bucket()
  await use()
  await stones()
  await page.mouse.down()
  await page.evaluate(() => document.getElementById('room').dispatchEvent(new PointerEvent('pointercancel')))
  await page.waitForTimeout(300)
  assert.equal(await loaded(), 200)
  await page.mouse.up()
  assert.equal(await loaded(), 200)
  await page.keyboard.press('Space')
  assert.equal(await loaded(), 0)
  assert.equal(errors.length, 0)
  console.log('Ladle passed, saved', remaining.toFixed(1), 'ml on release')
} finally {
  await browser.close()
}
