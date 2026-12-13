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
  await go('walk')
  const alt = () => page.evaluate(() => qa.view.hands.alternate())
  const held = () => page.evaluate(() => qa.view.hands.holding)
  const waitGesture = () =>
    page.evaluate(async () => {
      const t = qa.s.time
      while (qa.s.time < t + 1.18)
        await new Promise((r) => requestAnimationFrame(r))
    })
  const table = [4.4, -5.35]
  await aim(table, [4.581, 0.942, -6.208], /Prepare sausage/)
  await use()
  await snap('prep')
  for (let i = 0; i < 3; i++)
    await page.evaluate(async () => {
      const h = qa.view.hands
      while (h.prep.stroke < 0.35 || Math.abs(h.prep.aim - h.prep.mark) > 0.095)
        await new Promise((r) => requestAnimationFrame(r))
      h.use()
    })
  await page.waitForFunction(() => qa.view.hands.holding === 'sausage')
  await snap('sausage')
  await aim([-0.97, -5.7], [-0.97, 0.99, -7.161], /Toss/)
  await page.evaluate(() => {
    qa.s.tubLit = true
    qa.s.tubFuel = 2
  })
  await use()
  await step(8)
  await snap('sear')
  await use()
  await step(5)
  assert.equal(await page.evaluate(() => qa.s.grill[1].state), 'Ready')
  await alt()
  await aim([-2.35, -5.41], [-2.35, 0.91, -7.3], /Bathe/)
  await use()
  await use()
  await waitGesture()
  assert.match(await page.evaluate(() => qa.view.hands.prompt()), /Bite.*3/)
  await alt()
  await page.evaluate(() => {
    qa.c.saunaGrate = true
    qa.view.rebuild()
    qa.handle('walk')
  })
  await aim(table, [4.581, 0.942, -6.208], /Prepare sausage/)
  await alt()
  await aim([0.58, -0.87], [0.972, 1.226, 0.555], /Toss/)
  await page.evaluate(() => (qa.s.stones = 190))
  await use()
  await step(3)
  assert.ok((await state('aromas')).sausage > 0)
  await snap('roast')
  await alt()
  await key('q')
  await aim(table, [4.215, 0.942, -6.208], /Prepare steak/)
  await alt()
  assert.equal(await held(), 'steak')
  await key('q')
  await aim(table, [3.97, 0.97, -6.38], /Take Beer/)
  await use()
  await aim(table, [4, 2, -5.7], /Pop bottle/)
  await use()
  await waitGesture()
  await snap('lager')
  await use()
  await waitGesture()
  assert.match(
    await page.evaluate(() => qa.view.hands.prompt()),
    /Sip beer · 3/,
  )
  await key('q')
  await page.waitForFunction(() => cam.getScene().getMeshByName('amber shard'))
  await aim(table, [4.445, 0.909, -6.555], /Take Cigarette/)
  await use()
  await alt()
  await page.waitForFunction(() => qa.s.smoke > 0)
  await snap('ring')
  await key('q')
  for (const [item, p] of [
    ['towel', [-1.8, 0.96, 0.14]],
    ['fan', [-2.04, 1.71, -0.88]],
  ]) {
    await aim([-0.54, -0.54], p)
    await use()
    assert.equal(await held(), item)
    await aim(null, [0, 1.5, 1])
    await alt()
    await waitGesture()
    await snap(item)
    await key('q')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
