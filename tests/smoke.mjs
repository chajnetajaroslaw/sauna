import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: process.platform === 'win32' ? ['--use-angle=d3d11'] : ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1080, height: 720 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e)
  console.log(e)
})
page.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(-600))
})
try {
  await page.addInitScript(() =>
    localStorage.setItem('loyly-design-v1', '{"quality":0}'),
  )
  await page.route('**/src/main.ts*', async (route) => {
    const response = await route.fetch()
    const code = (await response.text()) + '\nwindow.qa={c,s,view,sound};'
    await route.fulfill({ response, body: code })
  })
  await page.goto('http://localhost:5173/')
  await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 })
  const click = async (action) =>
    page.evaluate((action) => {
      const el = document.querySelector('[data-a="' + action + '"]')
      if (!el) throw Error(action)
      el.click()
    }, action)
  const capture = async (name) => {
    await page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r(0))),
        ),
    )
    await page.screenshot({
      path: 'checks/' + name + '.jpg',
      quality: 92,
      timeout: 60000,
    })
    console.log(name)
  }
  await click('primary')
  assert.equal(await page.evaluate(() => qa.s.lit), false)
  await page.evaluate(() => {
    for (let i = 0; i < 70; i++) qa.s.step(1 / 60, qa.c)
  })
  await page.waitForFunction(() => !document.querySelector('#primary').disabled)
  await click('primary')
  assert(await page.evaluate(() => qa.s.lit))
  await click('stove')
  await click('wood')
  await click('close')
  await page.evaluate(() => {
    const { s, c } = qa
    for (let i = 0; i < 60 * 48; i++) s.step(1 / 60, c)
    s.act('pour', c)
    for (let i = 0; i < 60; i++) s.step(1 / 60, c)
  })
  await capture('steam')
  await click('stove')
  await capture('heat')
  await click('close')
  await click('design')
  await click('size-2')
  await capture('lodge')
  await click('size-0')
  await click('done')
  await click('world')
  await click('pick-season-2')
  await click('close')
  await page.evaluate(() => {
    qa.c.hour = 12
    qa.c.speed = 0
  })
  await capture('small')
  await click('seats')
  await click('sit-0')
  await click('music')
  await click('track-1')
  assert.equal(await page.evaluate(() => qa.sound.track), 1)
  await click('close')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => {
    qa.c.hour = 0
    qa.view.home()
  })
  await capture('phone')
  await click('pause')
  assert(await page.evaluate(() => qa.s.paused))
  await click('pause')
  await click('water')
  await click('refill')
  await click('aroma')
  await click('pick-aroma-2')
  assert.equal(await page.evaluate(() => qa.c.aroma), 2)
  assert.equal(errors.length, 0)
  console.log('Smoke passed')
} finally {
  await browser.close()
}
