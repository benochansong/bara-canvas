import { expect, test } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Adjustment, RetouchTool } from '../src/engines/retouch/model'
test('Local retouch · eight generated subjects, selection, lock policy and PNG alpha', async ({
  page,
}) => {
  test.setTimeout(95000)
  await page.goto('/')
  const rows = await page.evaluate(async () => {
    const load = (path: string) => import('/src/' + path + '.ts')
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model')
    const { surface } = await load('engines/blend/renderer'),
      { render, output } = await load('engines/file/output'),
      reg = await load('engines/file/registry')
    const { useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      { getTab, apply } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { shape } = await load('engines/selection/shapes'),
      { pixels } = await load('engines/selection/mask')
    const { begin, reason } = await load('services/brush'),
      { prepareRT } = await load('services/retouch'),
      { point } = await load('engines/brush/input')
    const { modify } = await load('stores/drawing'),
      { activateRT, presets } = await load('stores/retouch'),
      { defaults } = await load('engines/retouch/model')
    const { relative } = await load('engines/color/polar')
    const width = 256,
      height = 144,
      size = { width, height },
      canvas = surface(width, height)
    const data = () => render(tab().doc).getImageData(0, 0, width, height).data as Uint8ClampedArray
    const rgb = (b: Uint8ClampedArray, x: number, y: number) =>
      Array.from(b.slice(4 * (y * width + x), 4 * (y * width + x) + 3))
    const span = (a: number[]) => Math.max(...a) - Math.min(...a)
    const results = []
    for (const [i, name] of [
      'portrait',
      'iris and hair',
      'landscape',
      'facade',
      'product',
      'metal',
      'transparent armor',
      'selective monochrome',
    ].entries()) {
      const check = (v: unknown, msg: string) => {
        if (!v) throw Error(name + ' ' + msg)
      }
      canvas.clearRect(0, 0, width, height)
      const gradient = canvas.createLinearGradient(0, 0, 256, 144)
      const [a, b] = [
        ['#724632', '#d7a081'],
        ['#251a12', '#603b20'],
        ['#809eba', '#849867'],
        ['#2d3e47', '#8798a4'],
        ['#3a5187', '#aca1bc'],
        ['#625b49', '#e4d8b0'],
        ['#334252', '#9cb6c7'],
        ['#6d91b4', '#cb8e6e'],
      ][i]!
      gradient.addColorStop(0, a!)
      gradient.addColorStop(1, b!)
      canvas.fillStyle = gradient
      if (i === 6) {
        canvas.beginPath()
        canvas.ellipse(128, 72, 107, 62, 0, 0, 2 * Math.PI)
        canvas.fill()
      } else canvas.fillRect(0, 0, width, height)
      if (i === 1 || i === 4 || i === 5) {
        canvas.fillStyle = '#d5c5ac'
        canvas.beginPath()
        canvas.arc(76, 72, 6, 0, 2 * Math.PI)
        canvas.fill()
      }
      if (i === 3) {
        canvas.fillStyle = '#161c30'
        canvas.fillRect(118, 0, 12, height)
      }
      if (i === 2) {
        canvas.fillStyle = '#80966e'
        canvas.fillRect(0, 96, width, 48)
      }
      const id = resources.add(await createImageBitmap(canvas.canvas))
      w.add(createDocument({ ...size, name, background: 'transparent' }, id))
      const original = data()
      function setup(tool: RetouchTool, s: Partial<Adjustment>, diameter = 55, preset?: number) {
        const p = preset === undefined ? defaults(tool) : presets[preset]
        activateRT({
          ...p,
          settings: { ...p.settings, ...s },
          output: i === 0 ? 'rtMask' : 'rtDirect',
        })
        modify({ size: diameter, flow: 100, opacity: 100, hardness: 100 })
      }
      function paint(x: number, y = 72) {
        const t = tab(),
          pt = point({ x, y }),
          op = begin(t, false, pt, undefined, undefined, prepareRT(t))
        op.engine.path.add(pt)
        op.engine.path.finish()
        op.flush()
        check(op.commit(), 'no effect')
      }
      let outside = 0
      if (i === 2 || i === 7) {
        setup('rtSponge', { mode: i === 7 ? 'rtDesaturate' : 'rtSaturate', strength: 100 }, 320)
        const sel =
          i === 7
            ? pixels(size, { x: 0, y: 0, ...size }, (x: number) =>
                Math.round(255 * Math.min(1, Math.max(0, (132 - x) / 12))),
              )
            : shape(size, { x: 0, y: 0, width, height: 92 })
        apply(tab(), sel)
        paint(127)
        const now = data()
        const delta = span(rgb(now, 76, 72)) - span(rgb(original, 76, 72))
        check(i === 2 ? delta > 0 : span(rgb(now, 76, 72)) === 0, 'saturation')
        for (let k = 0; k < now.length; k++)
          if ((i === 7 ? (k >> 2) % width >= 132 : k >= 4 * width * 92) && now[k] !== original[k])
            outside++
        check(!outside, 'selection')
        if (i === 2) {
          apply(tab(), shape(size, { x: 0, y: 96, width, height: 48 }))
          paint(129, 118)
          check(span(rgb(data(), 129, 118)) > span(rgb(original, 129, 118)), 'foliage')
        }
      } else {
        if (i === 6) w.perform({ kind: 'lock', key: 'alphaLock', value: true })
        setup(
          'rtDodge',
          i === 3 ? { range: 'rtShadows' } : {},
          i === 1 ? 10 : 62,
          [0, 6, 7, 2, 1, 1, 9][i],
        )
        paint(76)
        if (i === 1) {
          setup('rtDodge', { range: 'rtShadows' }, 8)
          paint(45, 39)
        }
        setup('rtBurn', { range: 'rtAll' }, 64)
        paint(180)
        const now = data()
        check(relative(...rgb(now, 76, 72)) > relative(...rgb(original, 76, 72)), 'dodge')
        check(relative(...rgb(now, 180, 72)) < relative(...rgb(original, 180, 72)), 'burn')
        check(rgb(now, 124, 72).join() === rgb(original, 124, 72).join(), 'boundary')
        if (!i)
          check(
            tab().doc.layers.filter((l) => l.retouch).length === 2 &&
              tab().doc.layers.some((l) => l.resourceId === id),
            'source',
          )
        if (i === 6) {
          const png = await output(
              tab().doc,
              reg.defaults('png', 72),
              new AbortController().signal,
            ),
            bmp = await createImageBitmap(png.blob)
          const g = surface(width, height)
          g.drawImage(bmp, 0, 0)
          bmp.close()
          check(
            g
              .getImageData(0, 0, width, height)
              .data.every((v: number, j: number) => j % 4 !== 3 || v === original[j]),
            'PNG alpha',
          )
          for (const key of ['positionLock', 'pixelLock', 'locked']) {
            w.perform({ kind: 'lock', key, value: true })
            check(
              key === 'positionLock' ? !reason(tab(), false) : reason(tab(), false) === 'brLocked',
              key,
            )
            w.history('undo')
          }
        }
      }
      const final = data()
      check(
        final.every((v, j) => j % 4 !== 3 || v === original[j]),
        'alpha',
      )
      results.push({ name, outside, from: rgb(original, 76, 72), to: rgb(final, 76, 72) })
      w.selectTool('hand')
      w.close(tab().doc.id)
    }
    return results
  })
  console.log('retouch-scenes', JSON.stringify(rows))
  expect(rows).toHaveLength(8)
})
test('Retouch presets, skin samples, warning pixels and release of both references', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState(),
      { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources')
    const g = document.createElement('canvas')
    g.width = 256
    g.height = 128
    const c = g.getContext('2d')!
    c.fillStyle = '#af7852'
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = '#fff'
    c.fillRect(0, 0, 50, 128)
    c.fillStyle = '#000'
    c.fillRect(202, 0, 54, 128)
    w.add(
      createDocument(
        { name: 'Swatches', width: 256, height: 128, background: 'transparent' },
        resources.add(await createImageBitmap(g)),
      ),
    )
    w.zoom(1)
    w.selectTool('rtDodge')
  })
  const bar = p.locator('.rt-bar'),
    panel = p.locator('.rt-panel')
  await bar.getByLabel('Retouch Settings').click()
  await panel.getByLabel('Retouch Preset').selectOption('0')
  await expect(panel.getByRole('spinbutton', { name: 'Exposure' })).toHaveValue('10')
  await panel.getByLabel('Protect Skin Tones', { exact: true }).check()
  await panel.getByText('Sample Color', { exact: true }).click()
  const b = (await p.locator('.stage').boundingBox())!,
    x = b.x + b.width / 2,
    y = b.y + b.height / 2
  await p.mouse.click(x, y)
  await expect(panel.getByLabel('#af7852')).toHaveCount(1)
  await panel.getByLabel('Clipping Warning', { exact: true }).check()
  await panel.getByRole('spinbutton', { name: 'Warning Opacity' }).fill('100')
  const overlay = p.locator('.rt-screen')
  const color = async (dx: number) =>
    overlay.evaluate((el: HTMLCanvasElement, n) => {
      const c = el.getContext('2d')!
      return c.getImageData(el.width / 2 + n, el.height / 2, 1, 1).data.join()
    }, dx)
  await expect.poll(() => color(104)).toBe('64,128,255,255')
  await expect.poll(() => color(-104)).toBe('255,64,64,255')
  await panel.getByLabel('Newly Clipped Only').check()
  await expect.poll(() => color(104)).toBe('0,0,0,255')
  await panel.locator('summary').filter({ hasText: 'Save Preset' }).click()
  await panel.getByLabel('Preset name').fill('Amber')
  await panel.getByRole('button', { name: 'Save Preset' }).click()
  await panel.getByLabel('View', { exact: true }).selectOption('rtAfter')
  await p.mouse.click(x, y)
  const counts = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState(),
      { resources } = await load('services/resources')
    const n = w.tabs[0].past.length
    w.close(w.activeId)
    return [n, resources.count]
  })
  expect(counts).toEqual([1, 0])
  await p.reload()
  await p.getByRole('button', { name: 'File', exact: true }).first().waitFor()
  await p.keyboard.press('o')
  await bar.getByLabel('Retouch Preset').selectOption({ label: 'Amber' })
  await expect(bar.getByLabel('Exposure')).toHaveValue('10')
  expect(errors).toEqual([])
})
