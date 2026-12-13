import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  args:
    process.platform === 'win32'
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 990, height: 660 },
    hasTouch: true,
  })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e)
    console.log(e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.log(m.text().slice(-600))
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
  const wait = async (n) =>
    page.evaluate(async (n) => {
      while (n-- > 0) await new Promise((r) => requestAnimationFrame(r))
    }, n)
  const snap = async (name) => {
    await wait(2)
    await page.screenshot({
      path: 'checks/' + name + '.jpg',
      quality: 94,
      timeout: 60000,
    })
    console.log(name)
  }
  const step = async (seconds) =>
    page.evaluate((n) => {
      for (let i = 0; i < 60 * n; i++) qa.s.step(1 / 60, qa.c)
    }, seconds)
  const go = async (action) => page.evaluate((a) => qa.handle(a), action)
  const aim = async (from, to, pattern) => {
    const prompt = await page.evaluate(
      async ([from, to]) => {
        if (from) cam.position.set(from[0], 1.44, from[1])
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        )
        cam.setTarget(cam.position.clone().set(...to))
        cam.getViewMatrix(true)
        return qa.view.hands.prompt()
      },
      [from, to],
    )
    if (pattern) assert.match(prompt, pattern)
    return prompt
  }
  const use = async (n = 1) =>
    page.evaluate((n) => {
      while (n-- > 0) qa.view.hands.use()
    }, n)
  const key = async (code) => page.keyboard.press(code)
  const state = async (key) => page.evaluate((k) => qa.s[k], key)
  const rack = [1.735, 0.49, -1.444],
    spot = [0.56, -0.89],
    door = [0.38, 1.22, -2],
    stove = [1.09, 0.54, 0.35]
  await go('design')
  await page.locator('[data-key=lampColor]').fill('#98abff')
  await go('done')
  assert.equal(await page.evaluate(() => qa.c.lampColor), 0x98abff)
  await go('design')
  await go('pick-lampColor-16749630')
  await go('done')
  await go('aroma')
  await go('blend-0')
  assert.equal(await page.evaluate(() => qa.s.bucketMix.pine), 2)
  await go('close')
  await go('walk')
  for (const [target, pattern] of [
    [[-2.04, 1.71, -0.88], /Hand fan/],
    [[-2.06, 1.71, -0.05], /Birch whisk/],
  ]) {
    await aim([-0.54, -0.54], target, pattern)
    await use()
    await aim([-0.54, -0.54], [0, 2, 1], /Wave|Whisk/)
    await use()
    assert.ok((await state('breeze')) > 0)
    await key('q')
  }
  await aim([-0.54, -0.54], [-1.99, 1.53, 0.55], /Wear sauna hat/)
  await use()
  assert.ok(await state('hat'))
  await aim(spot, rack, /Take split/)
  await use(3)
  assert.equal(await state('carried'), 3)
  await key('r')
  assert.equal(await state('carried'), 0)
  await use(3)
  await aim([0.38, -1.26], door, /Open cabin/)
  await use()
  assert.ok(await state('doorOpen'))
  await page.evaluate(() => {
    cam.rotation.y = Math.PI
    qa.view.move(0, 2.4)
  })
  await wait(2)
  assert.ok(await state('outdoors'))
  assert.equal(await state('carried'), 3)
  await snap('outsideCarry')
  await aim([-0.97, -5.56], [-0.97, 0.51, -6.97], /Open tub stove/)
  await key('c')
  await page.waitForFunction(() => cam.position.y < 0.85)
  await aim(null, [-0.97, 0.51, -6.97], /Open tub stove/)
  await use(4)
  await step(1.2)
  assert.equal(await state('tubFuel'), 3)
  await snap('tubLoaded')
  await use()
  assert.ok(await state('tubLit'))
  await step(21)
  await snap('tubFlames')
  await page.waitForFunction(() => qa.view.hands.prompt() !== '')
  await key('r')
  assert.ok(!(await state('tubOpen')))
  await key('c')
  await aim([-2.35, -5.41], [-2.35, 0.91, -7.3], /Bathe/)
  await use()
  assert.ok(await state('bathing'))
  await use()
  await aim([4, -5.15], [3.97, 0.97, -6.38], /Take Beer/)
  await use()
  await aim([4, -5.15], [4, 2, -5.7], /Pop bottle cap/)
  await use()
  await key('q')
  await aim([4, -5.15], [4.445, 0.909, -6.555], /Take Cigarette/)
  await use()
  await aim([4, -5.15], [4, 2, -5.7], /Take a puff/)
  await use()
  await page.waitForFunction(() => qa.s.smoke > 0)
  await key('q')
  await aim([-6.75, -0.1], [-6.74, -0.45, 2], /Dive/)
  await use()
  await wait(8)
  await snap('dive')
  assert.ok(await state('diving'))
  await use()
  await aim([0.38, -3.69], door, /Close cabin/)
  await page.evaluate(() => {
    cam.rotation.y = 0
    qa.view.move(0, 2.57)
  })
  await wait(2)
  assert.ok(!(await state('outdoors')))
  await aim(null, door, /Close cabin/)
  await use()
  await aim(spot, rack, /Take split/)
  await use(3)
  await key('c')
  await page.waitForFunction(() => cam.position.y < 0.85)
  await aim([1.09, -0.63], stove, /Open firebox/)
  await snap('kneeling')
  await use()
  await wait(5)
  await snap('stoveEmpty')
  await use(3)
  await step(1.2)
  assert.equal(await state('fuel'), 3)
  assert.equal(await state('carried'), 0)
  await snap('stoveFull')
  await use()
  assert.ok(await state('lit'))
  await step(30)
  await snap('stoveFire')
  await page.waitForFunction(() => qa.view.hands.prompt() !== '')
  await key('r')
  assert.ok(!(await state('hatchOpen')))
  await key('c')
  await wait(5)
  await aim([-0.54, -0.54], [-1.8, 0.96, 0.14], /Take towel/)
  await use()
  await key('r')
  assert.ok((await state('breeze')) > 0)
  await aim([-0.44, -0.64], [-1.26, 0.397, -0.545], /Lay towel/)
  await use()
  assert.ok((await state('towelSeat')) >= 0)
  await aim([-0.44, -0.64], [-1.26, 0.397, -1.57], /Sit · lower/)
  await use()
  await wait(2)
  assert.ok(await state('lowSeat'))
  await page.evaluate(() => {
    qa.view.sit(-1)
    qa.c.speed = 0
    qa.c.hour = 15.05
    qa.s.condensation = 1
    qa.s.mist = 3.65
    qa.s.ceilingSteam = 2.1
  })
  await aim([-0.58, 0.65], [-0.65, 1.56, 1.97], /Wipe glass/)
  await snap('fogged')
  await use()
  await wait(16)
  await snap('wiped')
  await page.mouse.move(368, 275)
  await page.mouse.down()
  for (let i = 0; i < 17; i++)
    await page.mouse.move(368 + i * 14, 275 + Math.sin(i * 0.65) * 42)
  await page.mouse.up()
  await snap('drawing')
  await key('x')
  await go('settings')
  await go('pick-quality-0')
  await page.evaluate(() => {
    qa.view.home()
    qa.s.mist = 4.4
  })
  await go('close')
  await snap('ecoSteam')
  await go('settings')
  await go('mode-real')
  await go('close')
  await go('walk')
  assert.ok(
    await page.evaluate(
      () => qa.c.realistic && qa.c.fatalRisk && qa.c.airRisk && qa.c.fireRisk,
    ),
  )
  assert.equal(await state('water'), 0)
  await aim([0.38, -3.44], [-1.16, 0.33, -2.78], /Scoop snow/)
  await use()
  assert.equal(await state('snow'), 1000)
  await aim([2.45, -5.46], [2.45, 1.014, -6.8], /Take splitting/)
  await use(2)
  await page.waitForFunction(() => qa.view.hands.swing >= 0.46)
  await use()
  await key('q')
  await page.waitForFunction(
    () =>
      cam.getScene().meshes.filter((m) => m.name === 'loose wood').length === 2,
  )
  await page.waitForFunction(() =>
    cam
      .getScene()
      .meshes.filter((m) => m.name === 'loose wood')
      .every((m) => m.position.y < 0.15),
  )
  await snap('afterSplit')
  const count = await page.evaluate(
    () => cam.getScene().meshes.filter((m) => m.name === 'loose wood').length,
  )
  assert.equal(count, 2)
  for (let i = 0; i < 2; i++) {
    const p = await page.evaluate(() =>
      cam
        .getScene()
        .meshes.find((m) => m.name === 'loose wood')
        .position.asArray(),
    )
    await aim([p[0], p[2] + 0.83], p, /Pick up split/)
    await use()
  }
  assert.equal(await state('carried'), 2)
  await aim(spot, rack, /Empty rack/)
  await key('r')
  assert.equal(await state('rack'), 2)
  await page.evaluate(() => {
    qa.s.cold = 1
    qa.s.swimming = true
    qa.s.outdoors = true
    for (let i = 0; i < 500; i++) qa.s.step(1 / 60, qa.c)
  })
  await page.waitForSelector('#result:not([hidden])')
  await go('reset')
  assert.equal(await state('death'), '')
  assert.deepEqual(errors, [])
  console.log('Activities passed')
} finally {
  await browser.close()
}
