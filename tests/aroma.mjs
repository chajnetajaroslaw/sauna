// Browser check for the oil shelf, bucket dosing, the wall vent and the air intake.
// Start the dev server on port 5173 first.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: process.platform === 'win32' ? ['--use-angle=d3d11'] : ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 960, height: 620 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e)
  console.log(e.message)
})
page.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(-600))
})
try {
  await page.addInitScript(() =>
    localStorage.setItem('loyly-design-v1', '{"quality":1}'),
  )
  await page.route('**/src/main.ts*', async (route) => {
    const response = await route.fetch()
    const code = (await response.text()) + '\nwindow.qa={c,s,view,sound};'
    await route.fulfill({ response, body: code })
  })
  await page.route('**/src/view.ts*', async (route) => {
    const response = await route.fetch()
    const code = (await response.text()).replace(
      'cam.minZ =',
      'window.cam=cam;cam.minZ =',
    )
    await route.fulfill({ response, body: code })
  })
  await page.goto('http://localhost:' + (process.env.PORT || 5173) + '/')
  await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 })
  const capture = async (name) => {
    await page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r(0))),
        ),
    )
    await page.screenshot({ path: 'checks/' + name + '.jpg', quality: 90 })
    console.log('saved', name)
  }
  await page.evaluate(() => document.querySelector('[data-a="walk"]').click())
  const aim = async (from, to) =>
    page.evaluate(
      ([from, to]) => {
        const cam = window.cam
        cam.position.set(...from)
        cam.setTarget(cam.position.clone().set(...to))
        cam.getViewMatrix(true)
        return qa.view.hands.prompt()
      },
      [from, to],
    )
  const spot = [0.56, 1.44, -0.89]
  const use = () => page.keyboard.press('KeyE')
  const wait = (ms) => page.waitForTimeout(ms)

  // Shelf on top of the log rack
  console.log(await aim(spot, [1.91, 0.92, -1.444]))
  await capture('shelf')
  assert.match(await aim(spot, [1.91, 0.957, -1.444 + 0.27]), /Take Juniper oil/)
  assert.match(await aim(spot, [1.91, 0.957, -1.444 + 0.18]), /Take Menthol oil/)
  assert.match(await aim(spot, [1.91, 0.957, -1.444 + 0.09]), /Take Pine oil/)
  await use()
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'oil:pine')
  console.log(await aim(spot, [1.56, 0.716, -0.35]))
  await capture('bottle')
  await use()
  await wait(1100)
  await capture('dosing')
  await page.waitForFunction(() => qa.s.bucketMix.pine >= 2, null, {
    timeout: 30000,
  })
  const settled = () =>
    page.waitForFunction(() => !qa.view.hands.prompt().startsWith('Drip'), null, {
      timeout: 30000,
    })
  await settled()
  // Swap to citrus and mix
  await aim(spot, [1.91, 0.92, -1.444])
  await page.keyboard.press('KeyQ')
  assert.equal(await page.evaluate(() => qa.view.hands.holding), '')
  await aim(spot, [1.91, 0.957, -1.444 - 0.09])
  await use()
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'oil:citrus')
  await aim(spot, [1.56, 0.716, -0.35])
  await use()
  await page.waitForFunction(() => qa.s.bucketMix.citrus >= 2, null, {
    timeout: 30000,
  })
  await settled()
  await page.keyboard.press('KeyQ')
  console.log(await page.evaluate(() => JSON.stringify(qa.s.bucketMix)))
  await aim([1.2, 1.44, -0.35], [1.56, 0.7, -0.35])
  await capture('bucketBlend')

  // Vent
  const ventPrompt = await aim(spot, [2.15, 2.1, -0.35])
  console.log(ventPrompt)
  assert.match(ventPrompt, /Ventilation/)
  const before = await page.evaluate(() => qa.c.vent)
  await use()
  assert.ok((await page.evaluate(() => qa.c.vent)) > before)
  await page.mouse.move(480, 310)
  await page.mouse.wheel(0, -120)
  await use()
  await use()
  await wait(1200)
  await aim([1.3, 1.6, -0.35], [2.15, 2.05, -0.35])
  await capture('ventOpen')
  console.log('vent', await page.evaluate(() => qa.c.vent))

  // Air intake below the firebox
  const intake = await aim([1.09, 1.44, -0.6], [1.09, 0.262, 0.27])
  console.log(intake)
  assert.match(intake, /Air intake/)
  await use()
  await wait(900)
  await capture('intake')
  assert.equal(errors.length, 0)
  console.log('Aroma passed')
} finally {
  await browser.close()
}
