// Run with a local Vite server. All changes to the game live in a fresh browser context.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] })
const page = await browser.newPage({ viewport: { width: 1200, height: 760 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e)
  console.error(e.message)
})
page.on('console', (m) => {
  if (m.text().includes('Unable to compile')) errors.push(m.text())
})
try {
  await page.routeWebSocket('**/*', () => {})
  await page.route('**/src/main.ts*', async (route) => {
    const r = await route.fetch()
    await route.fulfill({
      response: r,
      body: (await r.text()) + '\nwindow.qa={c,s,view,jukebox,change,dimensions};',
    })
  })
  await page.route('**/src/view.ts*', async (route) => {
    const r = await route.fetch()
    await route.fulfill({
      response: r,
      body: (await r.text()).replace('cam.minZ =', 'window.cam=cam;cam.minZ ='),
    })
  })
  await page.goto('http://localhost:' + (process.env.PORT || 5173) + '/?wood=split')
  await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 })
  const wait = (ms) => page.waitForTimeout(ms)
  const shot = async (name) => {
    await wait(350)
    await page.screenshot({ path: 'checks/' + name + '.jpg', quality: 88 })
  }
  const key = (code) => page.keyboard.press(code)
  const held = () => page.evaluate(() => qa.view.hands.holding)
  const aim = async (x, z, tx, ty, tz) => {
    await page.evaluate(
      ([x, z, a, b, c]) => {
        cam.position.set(x, 1.44, z)
        cam.setTarget(cam.position.clone().set(a, b, c))
        cam.getViewMatrix(true)
      },
      [x, z, tx, ty, tz],
    )
    await wait(400)
    const prompt = await page.evaluate(() => qa.view.hands.prompt())
    console.log(prompt)
    return prompt
  }
  await page.evaluate(() => {
    document.querySelector('[data-a="walk"]').click()
    Object.assign(qa.c, { hour: 13, motion: false, weather: 1 })
  })
  await wait(400)
  const {
    porchTowels: t,
    potStand: p,
    snowFloor: f,
    snowStand: b,
    rear,
    w,
  } = await page.evaluate(() => qa.dimensions(qa.c))
  await aim(0, rear - 2.6, 0, 1.2, rear)
  await shot('porch')
  await page.evaluate(() => {
    qa.s.body.wet = qa.s.wetSkin = 1
    qa.s.recoveryTime = 40
  })
  assert.match(await aim(t.x, rear - 1.6, t.x, t.y, t.z), /clean towel/)
  await key('e')
  assert.equal(await held(), 'towel')
  await page.keyboard.down('h')
  await page.waitForFunction(() => qa.s.wetSkin === 0)
  await page.keyboard.up('h')
  await shot('dry')
  await key('q')
  await key('b')
  await page.waitForFunction(() => qa.view.breathState().active)
  await shot('breath')
  await key('b')
  assert.equal(await page.evaluate(() => qa.view.breathState().active), false)
  assert.match(await aim(b.x, rear - 1.74, b.x, b.y, b.z), /snow bucket/i)
  await key('e')
  assert.equal(await held(), 'pot')
  assert.match(await aim(0, -4.55, 0, 0, -5.7), /scoop/i)
  await page.mouse.move(600, 380)
  await page.mouse.down()
  await page.waitForFunction(() => qa.s.pot.volume > 120)
  await page.mouse.move(465, 385, { steps: 10 })
  await shot('scooping')
  await page.mouse.up()
  for (let i = 0; i < 4; i++) await key('e')
  assert.equal(await page.evaluate(() => qa.s.pot.volume), 600)
  const stove = () => aim(0, -0.6, p.x, p.y, p.z)
  const floor = () => aim(f.x - 0.94, f.z - 0.5, f.x, f.y, f.z)
  await key('q')
  assert.equal(await page.evaluate(() => qa.s.pot.location), 'porch')
  await aim(b.x, rear - 1.74, b.x, b.y, b.z)
  await key('e')
  await stove()
  await key('q')
  assert.equal(await page.evaluate(() => qa.s.pot.location), 'floor')
  assert.match(await aim(0.56, -0.89, 1.91, 0.957, -1.354), /Take Pine oil/)
  await key('e')
  assert.match(await floor(), /Infuse snow/)
  await key('e')
  await wait(3400)
  assert.equal(await page.evaluate(() => qa.s.pot.mix.pine), 3)
  await key('q')
  assert.match(await floor(), /Pack snowball/)
  await shot('floor-snow')
  await key('e')
  assert.equal(await held(), 'snowball')
  await key('q')
  assert.equal(await page.evaluate(() => qa.s.pot.volume), 600)
  await key('e')
  assert.match(await stove(), /Place .*snowball/)
  await shot('snowball')
  await page.evaluate(() => { qa.s.stones = 310 })
  await key('e')
  await page.waitForFunction(() => qa.s.aromas.pine > 0.2)
  await shot('snow-fog')
  assert.ok(await page.evaluate(() => qa.s.snowVapor > 0 && !qa.s.aromas.tar && qa.s.pot.snow === 450))
  await floor()
  await key('e')
  await stove()
  await key('e')
  assert.ok(await page.evaluate(() => qa.s.pot.balls.filter(Boolean).length === 2))
  await aim(-0.2, -1.1, p.x, 1.54, p.z)
  await wait(1600)
  await shot('ritual-fog')
  assert.ok(await page.evaluate(() => qa.s.ceilingSteam > 0.4 && !qa.s.aromas.tar))
  assert.ok(await page.evaluate(() => {
    const guide = document.querySelector('#guideHud').getBoundingClientRect()
    const tips = document.querySelector('#bodyToasts').getBoundingClientRect()
    return !tips.height || tips.top > guide.bottom || tips.bottom < guide.top
  }))
  await floor()
  await key('r')
  assert.equal(await held(), 'pot')
  assert.match(await stove(), /set bucket/i)
  await key('e')
  assert.equal(await page.evaluate(() => qa.s.pot.location), 'stove')
  await shot('simmer')
  assert.match(await aim(0.56, -0.89, 1.91, 0.957, -1.354), /Take Pine oil/)
  await key('e')
  assert.match(await stove(), /Infuse/)
  await key('e')
  await wait(3400)
  console.log('Snow blend', await page.evaluate(() => qa.s.pot.mix))
  assert.ok(await page.evaluate(() => qa.s.pot.mix.pine >= 2))
  await key('q')
  await page.evaluate(() => {
    qa.s.stones = 300
    qa.s.pot.step(28, 300, 50, qa.s.aromas)
  })
  await stove()
  await key('r')
  assert.equal(await held(), 'water')
  await key('q')
  const basket = () => aim(1.37, -6.27, 1.37, 0.08, -7.42)
  await page.evaluate(() => {
    qa.s.rack = 2
    for (let i = 0; i < 8; i++) qa.s.basket.push({ grade: i / 10, moisture: 0.2 })
  })
  assert.match(await basket(), /wood basket · 8\/10/i)
  await key('r')
  await key('r')
  assert.deepEqual(await page.evaluate(() => [qa.s.carried, qa.s.basket.length]), [2, 6])
  await key('e')
  assert.equal(await page.evaluate(() => qa.s.basket.length), 7)
  await key('q')
  await page.waitForFunction(() => qa.s.basket.length === 8, null, { timeout: 3000 })
  assert.equal(await page.evaluate(() => qa.s.basket[7].grade), 0.7)
  await aim(0.6, rear + 0.6, w - 0.465, 0.49, rear + 0.556)
  await key('e')
  await key('e')
  assert.match(await basket(), /Put log in basket/)
  await key('e')
  await key('e')
  await shot('basket-full')
  await key('e')
  assert.equal(await held(), 'basket')
  assert.match(await aim(0.6, rear + 0.6, w - 0.465, 0.49, rear + 0.556), /stack basket/i)
  await shot('basket')
  await key('e')
  await wait(270)
  await page.screenshot({ path: 'checks/stack.jpg' })
  await page.waitForFunction(() => qa.view.hands.carrier.pending === 0)
  assert.deepEqual(await page.evaluate(() => [qa.s.rack, qa.s.basket.length]), [10, 0])
  await key('q')
  assert.match(await aim(0.66, -1.24, 1.755, 0.967, -1.415), /Take Beer/)
  await shot('indoor-beer')
  await key('e')
  await aim(0, -0.6, 1.09, 1.01, 0.76)
  await key('q')
  await page.waitForFunction(() => qa.s.aromas.beer > 0.6, null, { timeout: 4000 })
  await shot('beer-steam')
  assert.ok(await page.evaluate(() => qa.s.steam > 0.8))
  await key('m')
  await shot('jukebox')
  const input = page.locator('#yt input')
  await input.fill('https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI')
  await page.locator('[data-a=ytsave]').click()
  await page.locator('[data-a=ytname-f-0]').click()
  await page.locator('.ytEdit').fill('Evening on the lake')
  await key('Enter')
  assert.equal(await page.locator('.ytLabel').first().textContent(), 'Evening on the lake')
  await shot('jukebox-saved')
  if (process.env.LIVE_YT) {
    await input.fill('https://www.youtube.com/watch?v=M7lc1UVf-VE')
    await page.locator('#yt .ytStart').click()
    await page.waitForFunction(() => qa.jukebox.player?.getPlayerState?.() === 1, null, {
      timeout: 25000,
    })
    const level = () => page.evaluate(() => qa.jukebox.player.getVolume())
    await wait(850)
    const ceiling = await level()
    console.log('YouTube volume', ceiling)
    assert.equal(ceiling, 55)
    await page.evaluate(() => {
      qa.c.distanceVolume = true
      cam.position.set(1, 1.44, -7)
    })
    await wait(1800)
    console.log('Outdoor volume', await level())
    assert.ok((await level()) < 30)
    await key('m')
    await shot('jukebox-playing')
    await page.locator('[data-a=switch-distanceVolume]').click()
    await wait(1700)
    assert.equal(await level(), ceiling)
    await page.locator('[data-a=ytclear]').click()
    assert.equal(await page.locator('[data-a=ytplay-r-0]').count(), 0)
    assert.equal(await page.locator('[data-a=ytplay-f-0]').count(), 1)
  }
  assert.deepEqual(errors, [])
  console.log('Porch interactions passed')
} finally {
  await browser.close()
}
