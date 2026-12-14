import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'

const outDir =
  process.env.SMOKE_SHOTS ||
  path.resolve(
    'C:/Users/user/.gemini/antigravity-cli/brain/79fc50f3-7e65-4d8e-9677-ca2708a37ac8/scratch',
  )

const browser = await chromium.launch({
  args:
    process.platform === 'win32'
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader'],
})

try {
  const page = await browser.newPage({
    viewport: { width: 1120, height: 700 },
  })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(String(e))
    console.error('PAGEERROR:', e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error('CONSOLE ERROR:', m.text())
    }
  })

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
      body: (await response.text()).replace(
        'cam.minZ =',
        'window.cam=cam;cam.minZ =',
      ),
    })
  })

  await page.goto('http://localhost:5173/')
  await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 })

  const waitFrames = (n) =>
    page.evaluate(async (n) => {
      while (n-- > 0) await new Promise((r) => requestAnimationFrame(r))
    }, n)

  const snap = async (name) => {
    await waitFrames(3)
    const p = path.join(outDir, name + '.jpg')
    await page.screenshot({ path: p, quality: 92 })
    console.log('Saved screenshot:', name)
  }

  await page.evaluate(() => {
    qa.c.hour = 18.2
    qa.handle('walk')
  })
  await waitFrames(4)

  // 1. Table layout check
  await page.evaluate(() => {
    cam.position.set(4.35, 1.48, -5.55)
    cam.setTarget(cam.position.clone().set(4.37, 0.89, -6.38))
    cam.getViewMatrix(true)
  })
  await snap('01_table_layout')

  // Aim at cigarette on pack & pick it up
  const takePrompt = await page.evaluate(async () => {
    cam.position.set(4.4, 1.44, -5.35)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    cam.setTarget(cam.position.clone().set(4.445, 0.909, -6.555))
    cam.getViewMatrix(true)
    return qa.view.hands.prompt()
  })
  console.log('Table prompt:', takePrompt)
  assert.match(takePrompt, /Take Cigarette/)
  await page.evaluate(() => qa.view.hands.use())
  await waitFrames(25)

  // Aim toward open twilight sky / yard
  await page.evaluate(() => {
    cam.position.set(4.0, 1.44, -5.15)
    cam.setTarget(cam.position.clone().set(2.0, 1.85, -8.5))
    cam.getViewMatrix(true)
  })
  await waitFrames(15)
  await snap('02_lit_idle')

  // 2. Hold LMB to inhale
  await page.mouse.move(560, 350)
  await page.mouse.down({ button: 'left' })
  await page.waitForTimeout(1300)
  const inhaleState = await page.evaluate(() => qa.view.hands.smokeState())
  console.log('During LMB inhale:', inhaleState)
  assert.equal(inhaleState.inhaling, true)
  assert.ok(inhaleState.cherry > 0.75)
  assert.ok(inhaleState.lung > 0.45)
  await snap('03_inhaling_glow')
  await page.mouse.up({ button: 'left' })

  // 3. Pop 3 smoke rings in a row with 'O' key
  await page.waitForTimeout(200)
  await page.keyboard.press('KeyO')
  await page.waitForTimeout(320)
  await page.keyboard.press('KeyO')
  await page.waitForTimeout(320)
  await page.keyboard.press('KeyO')
  await page.waitForTimeout(450)
  const ringState = await page.evaluate(() => qa.view.hands.smokeState())
  console.log('After 3 O-rings:', ringState)
  assert.ok(ringState.ringCombo >= 3)
  await snap('04_smoke_rings')

  // 4. Deep inhale & RMB exhale
  await page.mouse.down({ button: 'left' })
  await page.waitForTimeout(1400)
  await page.mouse.up({ button: 'left' })
  await page.waitForTimeout(150)
  await page.mouse.down({ button: 'right' })
  await page.waitForTimeout(650)
  const exhaleState = await page.evaluate(() => qa.view.hands.smokeState())
  console.log('During RMB exhale:', exhaleState)
  assert.equal(exhaleState.exhaling, true)
  await snap('05_rmb_exhale')
  await page.mouse.up({ button: 'right' })
  await page.waitForTimeout(250)

  // 5. Hold smoke too long -> Cough!
  await page.mouse.down({ button: 'left' })
  await page.waitForTimeout(1400)
  await page.mouse.up({ button: 'left' })
  await page.waitForFunction(() => qa.view.hands.smokeState().coughing > 0, {
    timeout: 7000,
  })
  const coughState = await page.evaluate(() => qa.view.hands.smokeState())
  console.log('Cough triggered:', coughState)
  assert.ok(coughState.coughing > 0)
  await snap('06_coughing')
  await page.waitForTimeout(2100)

  // 6. Inspect realistic shortened cigarette + ash, then flick ash with F
  await page.evaluate(() => qa.view.hands.smokeInhale(true))
  await page.waitForTimeout(1700)
  await page.evaluate(() => qa.view.hands.smokeInhale(false))
  await page.mouse.down({ button: 'right' })
  await page.waitForTimeout(1200)
  await page.mouse.up({ button: 'right' })
  const beforeFlick = await page.evaluate(() => qa.view.hands.smokeState())
  console.log('Before ash flick:', beforeFlick)
  assert.ok(beforeFlick.burn > 0.25)
  await snap('07_progressed_with_ash')
  await page.keyboard.press('KeyF')
  await page.waitForTimeout(250)
  const afterFlick = await page.evaluate(() => qa.view.hands.smokeState())
  console.log('After ash flick:', afterFlick)
  assert.ok(afterFlick.ash < 0.1)

  // 7. Hold Q to charge snap throw, then release to launch it far!
  await page.keyboard.down('KeyQ')
  await page.waitForTimeout(550)
  const chargeState = await page.evaluate(() => qa.view.hands.smokeState())
  console.log('Throw charge:', chargeState.throwCharge)
  assert.ok(chargeState.throwCharge > 0.5)
  await snap('08_throw_charge')
  await page.keyboard.up('KeyQ')
  await page.waitForTimeout(280)
  const thrown = await page.evaluate(() => {
    const m = cam.getScene().getMeshByName('thrown cigarette')
    return {
      holding: qa.view.hands.holding,
      pos: m ? m.position.asArray() : null,
      dist: m ? m.position.subtract(cam.position).length() : 0,
    }
  })
  console.log('Thrown cigarette:', thrown)
  assert.equal(thrown.holding, '')
  assert.ok(thrown.pos !== null)
  assert.ok(thrown.dist > 1.5)
  await snap('09_snapped_flying')

  // 8. Test putting beer down without breaking it and picking it back up!
  const beerPrompt = await page.evaluate(async () => {
    cam.position.set(4.1, 1.44, -5.35)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    cam.setTarget(cam.position.clone().set(3.97, 0.97, -6.38))
    cam.getViewMatrix(true)
    return qa.view.hands.prompt()
  })
  assert.match(beerPrompt, /Take Beer/)
  await page.evaluate(() => qa.view.hands.use())
  await waitFrames(4)
  assert.equal(await page.evaluate(() => qa.view.hands.altLabel()), '')
  // Aim at open table surface and hold G to place beer precisely with ghost preview
  await page.evaluate(async () => {
    cam.setTarget(cam.position.clone().set(3.85, 0.87, -6.48))
    cam.getViewMatrix(true)
  })
  await waitFrames(2)
  await page.keyboard.down('KeyG')
  await page.waitForFunction(() => cam.getScene().getMeshByName('beer placement preview')?.isEnabled())
  await page.keyboard.up('KeyG')
  await waitFrames(4)
  const beerPlacedState = await page.evaluate(() => {
    const beer = cam.getScene().getMeshByName('beer')
    const shard = cam.getScene().getMeshByName('amber shard')
    return {
      holding: qa.view.hands.holding,
      hasShard: !!shard,
      pos: beer ? beer.position.asArray() : null,
    }
  })
  console.log('Beer put down:', beerPlacedState)
  assert.equal(beerPlacedState.holding, '')
  assert.equal(beerPlacedState.hasShard, false)
  assert.ok(beerPlacedState.pos !== null && beerPlacedState.pos[1] > 0.9)
  await snap('10_beer_put_down')

  // 9. Dual-wield Beer + Sausage in the hot tub!
  const placedPrompt = await page.evaluate(async () => {
    cam.position.set(4.1, 1.44, -5.35)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    cam.setTarget(
      cam.position
        .clone()
        .set(
          cam.getScene().getMeshByName('beer').position.x,
          cam.getScene().getMeshByName('beer').position.y,
          cam.getScene().getMeshByName('beer').position.z,
        ),
    )
    cam.getViewMatrix(true)
    return qa.view.hands.prompt()
  })
  assert.match(placedPrompt, /Take Beer/)
  await page.evaluate(() => qa.view.hands.use())
  await waitFrames(4)
  // Now grab sausage into left hand while holding beer!
  const sausPrompt = await page.evaluate(async () => {
    cam.position.set(4.4, 1.44, -5.35)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    cam.setTarget(cam.position.clone().set(4.581, 0.942, -6.208))
    cam.getViewMatrix(true)
    return qa.view.hands.prompt()
  })
  assert.match(sausPrompt, /Take sausage/)
  await page.evaluate(() => qa.view.hands.use())
  await waitFrames(8)
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'beer')
  assert.equal(await page.evaluate(() => qa.view.hands.offhand), 'sausage')
  // Hop into hot tub while dual-wielding beer & sausage!
  await page.evaluate(async () => {
    cam.position.set(-2.35, 1.44, -5.41)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    cam.setTarget(cam.position.clone().set(-2.35, 0.91, -7.3))
    cam.getViewMatrix(true)
    qa.view.hands.use()
  })
  await waitFrames(12)
  assert.equal(await page.evaluate(() => qa.s.bathing), true)
  await snap('11_tub_beer_sausage')
  // Right-click (RMB) bites sausage in left hand while holding beer!
  await page.mouse.click(560, 350, { button: 'right' })
  await page.waitForTimeout(700)
  const offAfterBite = await page.evaluate(() => qa.view.hands.offhandLabel())
  console.log('Tub offhand after RMB bite:', offAfterBite)
  assert.match(offAfterBite, /Bite.*3/)
  // Step out of tub with R, toss right-hand beer, then grab cigarette with sausage!
  await page.keyboard.press('KeyR')
  await waitFrames(4)
  await page.keyboard.press('KeyQ')
  await waitFrames(6)
  // Sausage automatically promoted to right hand!
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'sausage')
  assert.equal(await page.evaluate(() => qa.view.hands.offhand), '')

  // 10. Combine Meat + Cigarette, walk inside sauna, smoke to build fog + Cigarette smoke aroma!
  await page.evaluate(async () => {
    cam.position.set(4.4, 1.44, -5.35)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    cam.setTarget(cam.position.clone().set(4.445, 0.909, -6.555))
    cam.getViewMatrix(true)
    qa.view.hands.use()
  })
  await waitFrames(12)
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'cigarette')
  assert.equal(await page.evaluate(() => qa.view.hands.offhand), 'sausage')
  // Move inside closed sauna cabin and exhale a big lungful!
  await page.evaluate(async () => {
    qa.s.doorOpen = false
    qa.c.vent = 0
    cam.position.set(0.1, 1.44, -0.4)
    cam.setTarget(cam.position.clone().set(0.6, 1.35, 1.4))
    cam.getViewMatrix(true)
  })
  await waitFrames(8)
  await page.mouse.down({ button: 'left' })
  await page.waitForTimeout(1400)
  await page.mouse.up({ button: 'left' })
  await page.mouse.down({ button: 'right' })
  await page.waitForTimeout(1200)
  await page.mouse.up({ button: 'right' })
  await waitFrames(6)
  const indoorSmoke = await page.evaluate(() => ({
    outdoors: qa.s.outdoors,
    mist: qa.s.mist,
    ceilingSteam: qa.s.ceilingSteam,
    smokeAroma: qa.s.aromas.smoke || 0,
    condition: document.getElementById('condition')?.textContent || '',
  }))
  console.log('Indoor sauna cigarette fog & aroma:', indoorSmoke)
  assert.equal(indoorSmoke.outdoors, false)
  assert.ok(indoorSmoke.mist > 0.25)
  assert.ok(indoorSmoke.ceilingSteam > 0.25)
  assert.ok(indoorSmoke.smokeAroma > 0.25)
  assert.match(indoorSmoke.condition, /Cigarette smoke/)
  await snap('12_sauna_cig_sausage_fog')

  // 11. Exhale directly onto the panorama window to paint breath fog on dry glass!
  await page.evaluate(() => {
    qa.s.condensation = 0
    qa.s.mist = 0
    qa.s.ceilingSteam = 0
    qa.c.hour = 14.5
    cam.position.set(-0.4, 1.44, 0.95)
    cam.setTarget(cam.position.clone().set(-0.4, 1.48, 1.97))
    cam.getViewMatrix(true)
  })
  await waitFrames(4)
  await page.mouse.down({ button: 'left' })
  await page.waitForTimeout(1100)
  await page.mouse.up({ button: 'left' })
  await page.mouse.down({ button: 'right' })
  await page.waitForTimeout(1100)
  await page.mouse.up({ button: 'right' })
  await waitFrames(4)
  await snap('13_window_breath_fog')

  // 12. Verify indoor sauna grate is OFF by default and Mocny Full bottle close-up!
  assert.equal(await page.evaluate(() => qa.c.saunaGrate), false)
  await page.evaluate(() => {
    qa.view.hands.reset()
    qa.handle('walk')
    qa.c.hour = 15.0
    cam.position.set(3.97, 1.15, -5.85)
    cam.setTarget(cam.position.clone().set(3.97, 0.99, -6.38))
    cam.getViewMatrix(true)
  })
  await waitFrames(4)
  await snap('14_mocny_full_closeup')

  assert.deepEqual(errors, [])
  console.log('ALL SMOKING E2E CHECKS PASSED!')
} finally {
  await browser.close()
}
