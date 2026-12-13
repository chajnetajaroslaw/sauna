import { chromium } from 'playwright'
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: {
      width: +process.argv[2] || 1440,
      height: +process.argv[3] || 900,
    },
  })
  page.on('pageerror', console.error)
  page.on('console', (m) => {
    if (!m.text().includes('Offscreen')) console.log(m.text().slice(-800))
  })
  await page.goto('http://localhost:5173/')
  await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 })
  await page.waitForTimeout(1000)
  await page.screenshot({ path: 'preview.jpg', quality: 94 })
} finally {
  await browser.close()
}
