import { chromium, expect } from '@playwright/test'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { preview } from 'vite'
const root = '.tmp/visual'
const candidate = process.argv.includes('--candidate')
const repeat = process.argv.includes('--repeat')
const folder = candidate ? 'candidate' : 'current'
for (const d of [folder, 'diff']) mkdirSync(root + '/' + d, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 5193, strictPort: true } })
let browser
try {
  browser = await chromium.launch({
    channel: process.env.BARA_BROWSER || undefined,
    // Keep CSS gradient dithering stable between candidate and repeat screenshots.
    args: candidate || repeat ? ['--disable-gpu'] : [],
  })
  const p = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 1,
    locale: 'en-US',
    reducedMotion: 'reduce',
    timezoneId: 'UTC',
  })
  p.setDefaultTimeout(10000)
  await p.clock.setFixedTime(new Date('2026-12-01T00:00:00Z'))
  const issues = []
  p.on('pageerror', (e) => issues.push(e.message))
  const buttons = (name) => p.getByRole('button', { name, exact: true }).first()
  const menu = async (label, action) => {
    await buttons(label).click()
    await p.getByRole('menuitem').filter({ hasText: action }).first().click()
  }
  const keys = (key) => p.keyboard.press(key)
  const close = async () => {
    await keys('Escape')
    await expect(p.locator('dialog')).toHaveCount(0)
  }
  const names = []
  const shot = async (name, mask = []) => {
    await p.mouse.move(1, 1)
    await p.evaluate(async () => {
      await document.fonts.ready
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    })
    await p.waitForTimeout(200)
    await p.screenshot({
      path: root + '/' + folder + '/' + name + '.png',
      animations: 'disabled',
      caret: 'hide',
      mask,
      maskColor: '#24262a',
      style: '.compare .elapsed, dialog .storage-use { visibility: hidden !important }',
    })
    names.push(name)
  }
  await p.goto('http://127.0.0.1:5193/', { waitUntil: 'networkidle' })
  await shot('start')
  await buttons('New Document').click()
  await shot('new')
  await buttons('Create').click()
  await shot('empty')
  const data = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 960
    c.height = 540
    const g = c.getContext('2d')
    const b = g.createLinearGradient(0, 0, 870, 340)
    b.addColorStop(0, '#122344')
    b.addColorStop(1, '#6870fb')
    g.fillStyle = b
    g.fillRect(0, 0, 960, 540)
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.arc(620, 335, 265 - i * 62, 0, Math.PI * 2)
      g.fillStyle = ['#ff9053', '#ffb575', '#fcdf9e', '#ffefcc'][i]
      g.fill()
    }
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.moveTo(0, 215 + i * 75)
      for (let x = 0; x < 1000; x += 4) g.lineTo(x, 308 + Math.sin(x / 166 + i * 2) * 42 + i * 67)
      g.lineTo(960, 540)
      g.lineTo(0, 540)
      g.closePath()
      g.fillStyle = ['#45449c', '#2f3778', '#132046'][i]
      g.fill()
    }
    return c.toDataURL().split(',')[1]
  })
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'Twilight.png',
      mimeType: 'image/png',
      buffer: Buffer.from(data, 'base64'),
    })
  await expect(p.locator('.layer')).toHaveCount(2)
  await keys('Control+j')
  await expect(p.locator('.layer')).toHaveCount(3)
  await shot('layers')
  await p.locator('[data-tab=history]').click()
  await shot('history')
  await p.locator('[data-tab=layers]').click()
  await keys('v')
  await shot('move')
  await menu('Edit', 'Free Transform')
  await expect(p.locator('[data-handle]').first()).toBeVisible()
  await shot('transform')
  await keys('Escape')
  await keys('c')
  await expect(p.locator('.crop-outline')).toBeVisible()
  await shot('crop')
  await keys('Escape')
  for (const label of ['Image Size', 'Canvas Size']) {
    await menu('Image', label)
    await expect(p.locator('dialog')).toBeVisible()
    await shot(label.split(' ')[0])
    await close()
  }
  await keys('Control+Alt+Shift+s')
  await expect(p.locator('.compare-images')).toBeVisible()
  await shot('export', [p.locator('.compare .elapsed')])
  await close()
  await buttons('Preferences').click()
  await shot('preferences', [p.locator('dialog .storage-use')])
  await buttons('Recovery Center').click()
  await shot('recovery')
  await close()
  await menu('Help', 'Getting Started')
  await expect(p.locator('dialog li')).toHaveCount(12)
  await shot('guide')
  await close()
  const b = await p.locator('[data-tab=layers]').boundingBox()
  await p.mouse.move(b.x + 20, b.y + 10)
  await p.mouse.down()
  await p.mouse.move(540, 210, { steps: 9 })
  await p.mouse.up()
  await expect(p.locator('.float')).toBeVisible()
  await shot('floating')
  await p.locator('.titlebar .language select').selectOption('ko')
  await shot('korean')

  await p.locator('.titlebar .language select').blur()
  await keys('Control+Alt+Shift+s')
  await expect(p.locator('.compare-images')).toBeVisible()
  await shot('export-ko', [p.locator('.compare .elapsed')])
  await close()
  await menu('도움말', '시작하기')
  await shot('guide-ko')
  const read = (dir, name) => readFileSync(root + '/' + dir + '/' + name + '.png', 'base64')
  const result = {}
  const canvas = await browser.newPage()
  for (const [i, name] of names.entries()) {
    const { diff, pixels, max } = await canvas.evaluate(
      async ({ a, b, i, n }) => {
        const load = async (s) => {
          const img = new Image()
          img.src = 'data:image/png;base64,' + s
          await img.decode()
          return img
        }
        let sheet = document.querySelector('canvas')
        if (!sheet) {
          sheet = document.createElement('canvas')
          sheet.width = 1440
          sheet.height = Math.ceil(n / 3) * 300
          document.body.append(sheet)
        }
        const img = await load(a)
        sheet.getContext('2d').drawImage(img, (i % 3) * 480, Math.floor(i / 3) * 300, 480, 270)
        if (!b) return { pixels: 0, max: 0 }
        const c = document.createElement('canvas')
        c.width = img.width
        c.height = img.height
        const g = c.getContext('2d', { willReadFrequently: true })
        const data = (image) => {
          g.drawImage(image, 0, 0)
          return g.getImageData(0, 0, c.width, c.height)
        }
        const before = await load(b)
        if (img.width !== before.width || img.height !== before.height)
          throw Error('Viewport changed')
        const x = data(img),
          y = data(before)
        let pixels = 0,
          max = 0
        for (let j = 0; j < x.data.length; j += 4) {
          let delta = 0
          for (let k = 0; k < 4; k++)
            delta = Math.max(delta, Math.abs(x.data[j + k] - y.data[j + k]))
          max = Math.max(max, delta)
          const mismatch = delta !== 0
          if (mismatch) pixels++
          x.data[j] = mismatch ? 255 : 0
          x.data[j + 1] = 0
          x.data[j + 2] = mismatch ? 140 : 0
          x.data[j + 3] = 255
        }
        g.putImageData(x, 0, 0)
        return { pixels, max, diff: c.toDataURL().split(',')[1] }
      },
      {
        a: read(folder, name),
        b: candidate ? null : read(repeat ? 'candidate' : 'baseline', name),
        i,
        n: names.length,
      },
    )
    if (diff) writeFileSync(root + '/diff/' + name + '.png', Buffer.from(diff, 'base64'))
    if (pixels) console.log(name, 'max channel difference', max)
    result[name] = pixels
  }
  writeFileSync(
    root + '/' + folder + '-sheet.png',
    Buffer.from(
      await canvas.evaluate(() => document.querySelector('canvas').toDataURL().split(',')[1]),
      'base64',
    ),
  )
  console.log(folder, result, issues)
  if (issues.length || Object.values(result).some(Boolean)) process.exitCode = 1
} finally {
  await browser?.close()
  await server.close()
}
