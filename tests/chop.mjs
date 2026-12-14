// Browser check for the chopping minigame. Needs a vite dev server (PORT env, default 5173).
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const out = process.argv[2] || 'checks'
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] })
const page = await browser.newPage({ viewport: { width: 960, height: 620 } })
const errors = []
page.on('pageerror', (e) => { errors.push(e); console.log('PAGEERROR', e.message) })
try {
  await page.route('**/src/main.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()) + '\nwindow.qa={c,s,view,sound};' })
  })
  await page.route('**/src/view.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replace('cam.minZ =', 'window.cam=cam;cam.minZ =') })
  })
  await page.goto('http://localhost:' + (process.env.PORT || 5173) + '/')
  await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 })
  const wait = (ms) => page.waitForTimeout(ms)
  const shot = async (n) => { await wait(120); await page.screenshot({ path: out + '/' + n + '.jpg', quality: 88 }); console.log('saved', n) }
  await page.evaluate(() => document.querySelector('[data-a="walk"]').click())
  await page.evaluate(() => Object.assign(qa.c, { hour: 13, chopInjury: 1 }))
  const yard = { stump: { x: 2.45, z: -6.8 } }
  const aim = (from, to) => page.evaluate(([f, t]) => {
    cam.position.set(...f); cam.setTarget(cam.position.clone().set(...t)); cam.getViewMatrix(true)
  }, [from, to]).then(() => wait(300)).then(() => page.evaluate(() => qa.view.hands.prompt()))
  const { x, z } = yard.stump
  console.log(await aim([x, 1.44, z + 1.0], [x, 1.0, z]))
  await page.keyboard.press('KeyE') // take axe
  await wait(400)
  console.log('holding', await page.evaluate(() => qa.view.hands.holding))
  console.log(await aim([x, 1.44, z + 0.95], [x, 1.0, z]))
  await shot('chop-1-aim')
  assert.ok(await page.evaluate(() => qa.view.hands.chopHold(true)))
  await wait(700)
  await shot('chop-2-windup')
  await page.evaluate(() => qa.view.hands.chopHold(false))
  await wait(260)
  await shot('chop-3-impact')
  console.log('outcome', await page.evaluate(() => qa.view.hands.chop.lastOutcome))
  await page.evaluate(() => { for (let i = 0; i < 30 && qa.view.hands.chop.phase === 'stuck'; i++) qa.view.hands.chopWiggle(i % 2 ? -120 : 120) })
  await wait(900)
  // Fetch a new round from the pile and set it.
  console.log(await aim([x, 1.44, z - 0.7], [x, 0.6, z - 1.25]))
  await page.keyboard.press('KeyE')
  await wait(300)
  console.log('holding', await page.evaluate(() => qa.view.hands.holding))
  await shot('chop-4-carry')
  console.log(await aim([x, 1.44, z + 0.95], [x, 0.57, z]))
  await page.keyboard.press('KeyE')
  await wait(1200)
  console.log('phase', await page.evaluate(() => qa.view.hands.chop.phase))
  await page.evaluate(() => { qa.s.wound(0.5, 'shin'); qa.s.blood = 0.55 })
  await aim([x, 1.44, z + 0.95], [x + 0.1, 0.2, z + 1.1])
  await wait(800)
  await shot('chop-5-bleeding')
  assert.equal(errors.length, 0)
  console.log('Chop passed')
} finally { await browser.close() }
