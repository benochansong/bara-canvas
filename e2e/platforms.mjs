import { chromium, webkit, firefox, expect } from '@playwright/test'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { preview } from 'vite'
const [dir = 'dist', name = 'platforms', ...channels] = process.argv.slice(2)
const server = await preview({
  build: { outDir: dir },
  preview: { host: '127.0.0.1', port: 5199, strictPort: true },
})
const data = {}
mkdirSync('.tmp', { recursive: true })
try {
  for (const key of channels.length
    ? channels
    : ['chrome', 'msedge', 'chromium', 'firefox', 'webkit']) {
    let browser
    const report = (data[key] = { steps: [], errors: [], failed: 'launch' })
    try {
      browser = await ({ webkit, firefox }[key] ?? chromium).launch(
        ['chrome', 'msedge'].includes(key) ? { channel: key } : {},
      )
      report.version = browser.version()
      const p = await browser.newPage({
        acceptDownloads: true,
        viewport: { width: 1366, height: 768 },
      })
      p.setDefaultTimeout(12000)
      await p.clock.install()
      p.on('pageerror', (e) => report.errors.push(e.message.slice(0, 160)))
      p.on('console', (m) => {
        if (m.type() === 'error') report.errors.push(m.text().slice(0, 100))
      })
      p.on('request', (r) => {
        if (/^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:5199/'))
          report.errors.push('remote request')
      })
      p.on('response', (r) => {
        if (r.status() >= 400) report.errors.push([r.status(), new URL(r.url()).pathname])
      })
      const step = async (label, fn) => {
        report.failed = label
        await fn()
        report.steps.push(label)
      }
      const btn = (name) => p.getByRole('button', { name, exact: true }).first()
      const menu = async (label, key) => {
        await btn(label).click()
        await p.getByRole('menuitem').filter({ hasText: key }).first().click()
      }
      const input = p.locator('input[type=file]').first()
      const download = async (label) => {
        const event = p.waitForEvent('download')
        await btn(label).click()
        const file = await event
        return { name: file.suggestedFilename(), buffer: readFileSync(await file.path()) }
      }
      await step('start', async () => {
        await p.goto('http://127.0.0.1:5199/', { waitUntil: 'networkidle' })
        await expect(p.locator('.start')).toBeVisible()
        report.api = await p.evaluate(() => ({
          indexedDB: !!indexedDB,
          clipboard: !!navigator.clipboard?.read,
          files: !!window.showSaveFilePicker,
          fullscreen: document.fullscreenEnabled,
          offscreen: !!window.OffscreenCanvas,
        }))
        await p.evaluate(() =>
          Object.defineProperty(window, 'showSaveFilePicker', {
            value: undefined,
            configurable: true,
          }),
        )
      })
      await step('create', async () => {
        await btn('New Document').click()
        await btn('Create').click()
        await expect(p.locator('.stage canvas')).toBeVisible()
      })
      await step('open', async () => {
        const source = await p.evaluate(() => {
          const c = document.createElement('canvas')
          c.width = 96
          c.height = 64
          const g = c.getContext('2d')
          g.fillStyle = '#df3377'
          g.fillRect(4, 6, 84, 47)
          return c.toDataURL().split(',')[1]
        })
        await input.setInputFiles({
          name: 'alpha.png',
          mimeType: 'image/png',
          buffer: Buffer.from(source, 'base64'),
        })
        await expect(p.locator('.layer')).toHaveCount(2)
      })
      await step('wheel-pointer-move', async () => {
        await btn('Actual Size').click()
        const stage = p.locator('.stage')
        await stage.hover()
        await p.mouse.wheel(0, -100)
        await expect(p.locator('.percent')).not.toHaveValue('100%')
        await p.keyboard.press('Control+j')
        await expect(p.locator('.layer')).toHaveCount(3)
        await p.keyboard.press('v')
        await p.keyboard.press('ArrowRight')
        const b = await stage.boundingBox()
        await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
        await p.mouse.down()
        await p.mouse.move(b.x + b.width / 2 + 6, b.y + b.height / 2 + 5, { steps: 3 })
        await p.mouse.up()
        await p.keyboard.press('Control+z')
        await p.keyboard.press('Control+Shift+z')
      })
      await step('rotate', async () => {
        await menu('Image', 'Image Rotation')
        await btn('Rotate 90° clockwise').click()
        await btn('Apply').click()
        await expect(p.locator('.status')).toContainText('64 × 96')
      })
      await step('crop', async () => {
        await p.keyboard.press('c')
        await expect(p.locator('.crop-outline')).toBeVisible()
        await p.keyboard.press('Escape')
      })
      let file
      await step('save', async () => {
        await menu('File', 'Save As')
        file = await download('Download')
        const contents = unzipSync(file.buffer)
        if (!contents['manifest.json']) throw Error('No manifest')
        await btn('File saved').click()
        await expect(p.locator('.file-progress')).toHaveCount(0)
      })
      await step('reopen', async () => {
        await input.setInputFiles({ ...file, mimeType: 'application/octet-stream' })
        await expect(p.locator('.tabs span')).toHaveCount(3)
        await expect(p.locator('.layer')).toHaveCount(3)
      })
      for (const f of ['png', 'jpeg']) {
        await step(f, async () => {
          await menu('File', 'Export Image')
          await p.getByRole('combobox', { name: 'Format', exact: true }).selectOption(f)
          const result = await download('Export Image')
          const b = result.buffer
          if (
            f === 'png'
              ? b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(16) !== 64
              : b.readUInt16BE(0) !== 0xffd8
          )
            throw Error('header')
        })
      }
      await step('indexedDB', async () => {
        await p.reload()
        await expect(p.locator('.start')).toBeVisible()
        await expect(p.locator('.start')).toContainText('alpha')
      })
      await step('resize-recovery', async () => {
        await input.setInputFiles({ ...file, mimeType: 'application/octet-stream' })
        await expect(p.locator('.layer')).toHaveCount(3)
        await menu('Image', 'Image Size')
        await p.locator('dialog').getByLabel('Width', { exact: true }).fill('32')
        await btn('Apply').click()
        await expect(p.locator('.status')).toContainText('32 × 48')
        await p.clock.fastForward(61000)
        await expect
          .poll(
            () =>
              p.evaluate(
                () =>
                  new Promise((resolve, reject) => {
                    const req = indexedDB.open('bara-canvas')
                    req.onerror = () => reject(req.error)
                    req.onsuccess = () => {
                      const db = req.result
                      const count = db.transaction('recovery').objectStore('recovery').count()
                      count.onsuccess = () => {
                        resolve(count.result)
                        db.close()
                      }
                      count.onerror = () => reject(count.error)
                    }
                  }),
              ),
            { timeout: 12000 },
          )
          .toBe(1)
        await p.reload()
        await btn('Recover All').click()
        await expect(p.locator('.status')).toContainText('Recovered')
        await expect(p.locator('.status')).toContainText('32 × 48')
      })
      await step('link-clip', async () => {
        const act = async (t) => {
          await menu('Layer', 'Layer relationships')
          await p.getByRole('menuitem').filter({ hasText: t }).first().click()
        }
        const file = await p.evaluate(() => {
          const c = document.createElement('canvas')
          c.width = 100
          c.height = 100
          const g = c.getContext('2d')
          g.fillStyle = '#2683ed80'
          g.fillRect(25, 25, 50, 50)
          return c.toDataURL().split(',')[1]
        })
        await input.setInputFiles({
          name: 'blue-square.png',
          mimeType: 'image/png',
          buffer: Buffer.from(file, 'base64'),
        })
        await expect(p.locator('.layer')).toHaveCount(2)
        await p.keyboard.press('Control+j')
        await expect(p.locator('.layer')).toHaveCount(3)
        const top = p.locator('.layer').first()
        const r = await top.boundingBox()
        await top.click({ position: { x: 86, y: r.height - 6 }, modifiers: ['Alt'] })
        await expect(p.locator('.clip-mark')).toHaveCount(1)
        const row = p.locator('.select-layer')
        await row.nth(1).click({ modifiers: ['Control'] })
        await menu('Layer', 'Link Layers')
        await expect(p.locator('.link-mark')).toHaveCount(2)
        await row.first().click()
        await act('Manage layer links')
        const dlg = p.getByRole('dialog')
        await dlg.getByRole('textbox').fill('Fabric')
        await dlg.locator('.primary').click()
        await expect(p.locator('.link-mark').first()).toHaveAttribute('title', /Fabric/)
        await act('Select Linked Layers')
        await expect(p.locator('.select-layer[aria-pressed=true]')).toHaveCount(2)
        await act('Release entire clipping chain')
        await expect(p.locator('.clip-mark')).toHaveCount(0)
        await p.keyboard.press('Control+z')
        await expect(p.locator('.clip-mark')).toHaveCount(1)
      })
      report.failed = null
    } catch (e) {
      report.issue = e.message.split('\n').slice(0, 4).join(' ').slice(0, 320)
    } finally {
      await browser?.close()
    }
    console.log(key, JSON.stringify(report))
    writeFileSync('.tmp/' + name + '.json', JSON.stringify(data, null, 2))
  }
} finally {
  await server.close()
}
if (Object.values(data).some((r) => r.failed || r.errors.length)) process.exitCode = 1
