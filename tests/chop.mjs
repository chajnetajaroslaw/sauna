// Browser check for the chopping minigame. Needs a vite dev server (PORT env, default 5173).
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const out = process.argv[2] || 'checks'
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] })
const page = await browser.newPage({ viewport: { width: 960, height: 620 } })
const errors = []
page.on('pageerror', (e) => { errors.push(e); console.log('PAGEERROR', e.message) })
try {
  // Keep the test session stable when a running development server reloads.
  await page.routeWebSocket('**/*', () => {})
  await page.route('**/src/main.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()) + '\nwindow.qa={c,s,view,sound};' })
  })
  await page.route('**/src/view.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replace('cam.minZ =', 'window.cam=cam;window.eyeY=(x,z)=>1.44+ground(yard(0),x,z);cam.minZ =') })
  })
  await page.goto('http://localhost:' + (process.env.PORT || 5173) + '/')
  await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 })
  const wait = (ms) => page.waitForTimeout(ms)
  const shot = async (n) => { await wait(120); await page.screenshot({ path: out + '/' + n + '.jpg', quality: 88 }); console.log('saved', n) }
  await page.evaluate(() => document.querySelector('[data-a="walk"]').click())
  await page.evaluate(() => Object.assign(qa.c, { hour: 13, chopInjury: 1, motion: false }))
  const yard = { stump: { x: 2.45, z: -6.8 } }
  const aim = (from, to) => page.evaluate(([f, t]) => {
    cam.position.set(f[0], eyeY(f[0], f[2]), f[2]); cam.setTarget(cam.position.clone().set(...t)); cam.getViewMatrix(true)
  }, [from, to]).then(() => wait(300)).then(() => page.evaluate(() => qa.view.hands.prompt()))
  const { x, z } = yard.stump
  const firstTop = await page.evaluate(() => 0.57 + qa.view.hands.chop.billet.length)
  console.log(await aim([x, 1.44, z + 1.0], [x, firstTop, z]))
  await page.keyboard.press('KeyE') // take axe
  await wait(400)
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'axe')
  const aimAtRound = async () => {
    const b = await page.evaluate(() => qa.view.hands.chop.billet)
    await aim([x, 1.44, z + 0.95], [x + b.sweet.x, 0.57 + b.length, z + b.sweet.z])
  }
  await aimAtRound()
  await shot('chop-1-aim')
  assert.ok(await page.evaluate(() => qa.view.hands.chopHold(true)))
  await page.waitForFunction(() => qa.view.hands.chop.charge > 0.5)
  await shot('chop-2-windup')
  await page.evaluate(() => qa.view.hands.chopHold(false))
  await page.waitForFunction(() => qa.view.hands.chop.stats.splits === 1)
  await shot('chop-3-impact')
  console.log('outcome', await page.evaluate(() => qa.view.hands.chop.lastOutcome))
  // Use one of the halves with the axe out, then split it with the keyboard.
  await page.waitForFunction(() => qa.view.hands.chop.phase === 'idle')
  await page.waitForFunction(() => {
    const logs = cam.getScene().meshes.filter(m => m.name === 'loose wood')
    return logs.length === 2 && logs.some(m => m.position.x < 2.45 && m.position.y < 0.15)
  })
  await page.waitForFunction(() => {
    const log = cam.getScene().meshes.find(m => m.name === 'loose wood' && m.position.x < 2.45)
    const p = log.position
    cam.position.set(p.x, eyeY(p.x, p.z + 0.85), p.z + 0.85)
    cam.setTarget(p)
    cam.getViewMatrix(true)
    return qa.view.hands.prompt().includes('Take half')
  })
  await page.keyboard.press('KeyE')
  assert.ok(await page.evaluate(() => qa.view.hands.chop.inHand?.half))
  await page.evaluate(() => { qa.c.chopDifficulty = 1 })
  await aim([x, 1.44, z + 0.95], [x, 0.57, z])
  await page.keyboard.down('KeyE')
  await page.waitForFunction(() => qa.view.hands.chop.phase === 'set')
  await page.keyboard.up('KeyE')
  assert.ok(await page.evaluate(() => qa.view.hands.chop.billet?.half))
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'axe')
  await aimAtRound()
  await shot('chop-half')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => qa.view.hands.chop.charge > 0.7)
  await page.keyboard.up('Space')
  await page.waitForFunction(() => qa.view.hands.chop.stats.splits === 2)
  assert.equal(await page.evaluate(() => cam.getScene().meshes.filter(m => m.name === 'loose wood' && m.scaling.x === 0.7).length), 2)
  await page.waitForFunction(() => qa.view.hands.chop.phase === 'idle')
  // Fetch a new round from the pile and set it.
  console.log(await aim([x, 1.44, z - 0.7], [x, 0.6, z - 1.25]))
  await page.keyboard.press('KeyE')
  await wait(300)
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'round')
  await shot('chop-4-carry')
  console.log(await aim([x, 1.44, z + 0.95], [x, 0.57, z]))
  await page.keyboard.press('KeyE')
  await wait(1200)
  assert.equal(await page.evaluate(() => qa.view.hands.chop.phase), 'set')
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'axe')
  await page.keyboard.press('KeyQ')
  assert.equal(await page.evaluate(() => qa.view.hands.holding), '')
  await aimAtRound()
  await page.keyboard.press('KeyE')
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'axe')
  await aim([x, 1.44, z + 4], [x, 0.57, z])
  assert.equal(await page.evaluate(() => qa.view.hands.holding), '')
  assert.ok(await page.evaluate(() => qa.view.hands.chop.billet))
  await page.evaluate(() => { qa.s.wound(0.5, 'shin'); qa.s.blood = 0.55 })
  await aim([x, 1.44, z + 0.95], [x + 0.13, 0, z + 1.15])
  const started = await page.evaluate(() => qa.s.time)
  await page.waitForFunction(t => qa.s.time > t + 2.2, started)
  await shot('chop-5-bleeding')
  assert.equal(errors.length, 0)
  console.log('Chop passed')
} finally { await browser.close() }
