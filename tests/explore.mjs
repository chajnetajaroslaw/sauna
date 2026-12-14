import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: process.platform === 'win32' ? ['--use-angle=d3d11'] : ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({
  hasTouch: true,
  viewport: { width: 960, height: 620 },
})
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
    localStorage.setItem('loyly-design-v1', '{"quality":0}'),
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
  await page.route('https://www.youtube-nocookie.com/**', (r) =>
    r.fulfill({ body: '<p>player test</p>', contentType: 'text/html' }),
  )
  await click('music')
  await page.evaluate(() => {
    document.querySelector('#yt input').value = 'https://youtu.be/AbC12345678'
    document.querySelector('#yt').requestSubmit()
  })
  assert.match(
    await page.locator('#video iframe').getAttribute('src'),
    /youtube-nocookie\.com\/embed\/AbC12345678/,
  )
  await click('stopvideo')
  await click('walk')
  const aim = async (x, y, z) =>
    page.evaluate(
      async ([x, y, z]) => {
        const { view } = qa,
          cam = window.cam
        cam.position.set(0.56, 1.44, -0.89)
        cam.setTarget(cam.position.clone().set(x, y, z))
        cam.getViewMatrix(true)
        console.log(view.hands.prompt())
        return view.hands.prompt()
      },
      [x, y, z],
    )
  const use = () => page.keyboard.press('KeyE')
  console.log(await aim(1.09, 0.58, 0.41))
  await use()
  assert.equal(await page.evaluate(() => qa.s.lit), false)
  await aim(1.73, 0.49, -1.444)
  await use()
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'log')
  await aim(1.09, 0.58, 0.41)
  await use()
  await page.evaluate(() => {
    for (let i = 0; i < 70; i++) qa.s.step(1 / 60, qa.c)
  })
  await use()
  assert(await page.evaluate(() => qa.s.lit))
  await page.evaluate(() => {
    let { s, c } = qa
    for (let i = 0; i < 60 * 48; i++) s.step(1 / 60, c)
  })
  await page.waitForFunction(() => qa.view.hands.prompt() !== '', null, {
    timeout: 60000,
  })
  console.log(await aim(1.73, 0.49, -1.444))
  await use()
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'log')
  await page.waitForFunction(() => qa.view.hands.prompt().includes('wood'))
  await aim(1.09, 0.58, 0.41)
  await capture('carrying')
  await page.keyboard.press('KeyQ')
  assert.equal(await page.evaluate(() => qa.view.hands.holding), '')
  console.log(await aim(1.56, 0.716, -0.35))
  await use()
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'water')
  assert.match(await aim(0.25, 1.22, -2), /Quick exit/)
  await page.keyboard.press('KeyQ')
  assert.ok(await page.evaluate(() => qa.s.doorOpen && qa.view.hands.holding === 'water'))
  await page.keyboard.press('KeyQ')
  assert.equal(await page.evaluate(() => qa.s.doorOpen), false)
  await page.keyboard.down('KeyE')
  assert.ok(await page.evaluate(() => !!qa.view.hands.doorPass))
  await page.keyboard.up('KeyE')
  await page.waitForFunction(() => qa.s.outdoors && !qa.view.hands.doorPass)
  await page.evaluate(() => cam.setTarget(cam.position.clone().set(.25,1.22,-2)))
  await use()
  await page.waitForFunction(() => !qa.s.outdoors && !qa.view.hands.doorPass)
  assert.equal(await page.evaluate(() => qa.view.hands.holding), 'water')
  await aim(1.09, 1.09, 0.76)
  await capture('ladle')
  await use()
  assert.equal(await page.evaluate(() => qa.view.hands.holding), '')
  await page.keyboard.press('KeyX')
  await page.evaluate(() => {
    const { s, c, view } = qa
    view.home()
    for (let i = 0; i < 52; i++) s.step(1 / 60, c)
  })
  await capture('finalSteam')
  assert.equal(errors.length, 0)
  console.log('Explore passed')
} finally {
  await browser.close()
}
