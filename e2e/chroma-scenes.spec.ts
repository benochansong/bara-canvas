import { test, expect, type Page } from '@playwright/test'
import { button, menu } from './helpers'
import { mkdir } from 'node:fs/promises'
async function image(p: Page, metal = false) {
  await p.goto('/')
  await button(p, 'File').waitFor()
  await p.evaluate(async (metal) => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const c = document.createElement('canvas')
    c.width = 480
    c.height = 280
    const g = c.getContext('2d')!
    g.fillStyle = metal ? '#26232b' : '#bed4e8'
    g.fillRect(0, 0, 480, 280)
    if (metal) {
      const gradient = g.createLinearGradient(60, 0, 420, 0)
      for (const [i, col] of ['#5B381C', '#CC974B', '#FFF1A6', '#F9CD67', '#634022'].entries())
        gradient.addColorStop(i / 4, col)
      g.strokeStyle = gradient
      g.lineWidth = 42
      g.beginPath()
      g.ellipse(240, 140, 165, 92, 0, 0, Math.PI * 2)
      g.stroke()
    } else {
      g.fillStyle = '#9c603f'
      g.fillRect(50, 28, 380, 252)
      g.fillStyle = '#214060'
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++) g.fillRect(65 + i * 90, 45 + j * 78, 52, 40)
    }
    const blob = await new Promise<Blob>((resolve) => c.toBlob((b) => resolve(b!)))
    const { docs } = await (
      await load('engines/file/importer')
    ).importImage(
      new File([blob], metal ? 'Bronze.png' : 'Facade.png', { type: 'image/png' }),
      new AbortController().signal,
    )
    const w = (await load('stores/workspace')).useWorkspace.getState()
    w.add(docs[0])
    w.zoom(1)
  }, metal)
  await expect(p.locator('.stage canvas').first()).toBeVisible()
}
async function shot(p: Page, name: string) {
  await mkdir('.tmp/chroma51', { recursive: true })
  await p.screenshot({ path: '.tmp/chroma51/' + name + '.png' })
}
for (const metal of [false, true]) {
  test(
    metal
      ? 'E · ring highlights, midtones and shadows'
      : 'C · facade selection, readings, pinned points and history',
    async ({ page: p }) => {
      await image(p, metal)
      await menu(p, 'Window', 'Color Inspector')
      const panel = p.locator('.bc-inspector')
      const box = (await p.locator('.stage canvas').first().boundingBox())!
      const cx = box.x + box.width / 2,
        cy = box.y + box.height / 2
      const positions = metal
        ? [
            [0, -92],
            [-96, -75],
            [-165, 0],
          ]
        : [
            [-110, -60],
            [-150, -76],
            [0, 0],
          ]
      await panel.getByRole('button', { name: /Color Sampler/ }).click()
      for (const [i, [x, y]] of positions.entries()) {
        await p.mouse.click(cx + x!, cy + y!)
        await expect(p.locator('.bc-mark')).toHaveCount(i + 1)
      }
      await panel.getByRole('button', { name: /Color Sampler/ }).click()
      await p.mouse.move(cx, cy)
      await expect(panel.locator('.bc-read')).toContainText('Lab')
      await panel.locator('.bc-point').first().getByText(/→/).click()
      await panel.getByRole('button', { name: 'Reference' }).click()
      await panel.locator('.bc-point').nth(1).getByText(/→/).click()
      await expect(panel.locator('.bc-read')).toContainText('ΔE₀₀')
      await shot(p, metal ? 'ring' : 'facade')
      const result = await p.evaluate(async (metal) => {
        const load = (s: string) => import('/src/' + s + '.ts')
        const { getTab, marquee } = await load('services/selection')
        const { output, render } = await load('engines/file/output')
        const { defaults } = await load('engines/file/registry')
        const { serialize, deserialize } = await load('engines/file/project/io')
        const { addAdjustments } = await load('services/adjustments')
        const { measure } = await load('core/chroma/sample')
        const options = (await load('core/chroma/config')).defaults
        const { coords, bytes } = await load('core/chroma/math')
        const { distance } = await load('core/chroma/mix')
        if (!metal) marquee(getTab(), { x: 50, y: 28, width: 380, height: 252 })
        const tab = getTab(),
          d = tab.doc,
          signal = new AbortController().signal
        const first = d.chroma.points[0],
          before = first.original
        const read = (d: typeof tab.doc) => measure(d, first, options)
        const pixel = (d: typeof tab.doc) =>
          Array.from(render(d).getImageData(first.x, first.y, 1, 1).data)
        const initial = pixel(d)
        addAdjustments(tab, [{ kind: 'exposure', ev: -1, offset: 0, gamma: 1 }])
        const next = getTab(),
          after = read(next.doc)
        const png = await output(next.doc, defaults('png', 72), signal)
        const bitmap = await createImageBitmap(png.blob),
          c = document.createElement('canvas')
        c.width = d.width
        c.height = d.height
        const g = c.getContext('2d')!
        g.drawImage(bitmap, 0, 0)
        const saved = await serialize(next.doc, next.view, signal)
        const copy = await deserialize(saved.file, signal)
        const w = (await load('stores/workspace')).useWorkspace.getState()
        w.history('undo')
        const undo = pixel(getTab().doc)
        w.history('redo')
        return {
          n: copy.doc.chroma?.points.length,
          initial,
          undo,
          rgb: [bytes(before), bytes(after)],
          lab: [coords(before, 'lab'), coords(after, 'lab')],
          delta: distance(before, after),
          pos: [first.x, first.y],
          saved: pixel(copy.doc),
          final: pixel(getTab().doc),
          png: Array.from(g.getImageData(first.x, first.y, 1, 1).data),
        }
      }, metal)
      console.log('POINTS51', JSON.stringify(result))
      expect(result.delta).toBeGreaterThan(1)
      expect(result.n).toBe(3)
      expect(result.initial).toEqual(result.undo)
      expect(result.final).toEqual(result.png)
      expect(result.final).toEqual(result.saved)
      expect(result.rgb[0]).not.toEqual(result.rgb[1])
      expect(result.lab[0]).not.toEqual(result.lab[1])
      expect(Math.abs(result.pos[0]! - 240 - positions[0]![0]!)).toBeLessThanOrEqual(1)
      await expect(panel.locator('.bc-point').first()).not.toContainText('ΔE₀₀ 0')
    },
  )
}
test('Assign and convert profile, preview, sampling and undo', async ({ page: p }) => {
  await image(p)
  const read = () =>
    p.evaluate(async () => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const { doc } = (await load('services/selection')).getTab()
      return Array.from(
        (await load('engines/file/output')).render(doc).getImageData(130, 80, 1, 1).data,
      )
    })
  const before = await read()
  await menu(p, 'Window', 'Color Studio')
  await p.locator('.bc-picker').getByTitle('Color Management').click()
  const pref = p.locator('.bc-prefs')
  await pref.getByLabel('Color operation').selectOption('1')
  await pref.getByLabel('Document space').selectOption('linear-srgb')
  await shot(p, 'profile')
  await pref.locator('.primary').click()
  await p.locator('.bc-picker').getByRole('button', { name: 'Cancel' }).click()
  expect(await read()).not.toEqual(before)
  await p.keyboard.press('Control+z')
  expect(await read()).toEqual(before)
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { getTab } = await load('services/selection'),
      t = getTab()
    const { base, changeSpace } = await load('core/chroma/profile')
    ;(await load('services/smart')).publish(t, 'chromaConvert', {
      ...t.doc,
      chroma: changeSpace(base, 'linear-srgb', false),
    })
  })
  expect(await read()).toEqual(before)
})
test('G · data stays independent of color settings', async ({ page: p }) => {
  await image(p)
  const values = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { decode, png } = await load('engines/channels/png'),
      { configure, ui } = await load('stores/chroma')
    const original = Uint8Array.of(0, 33, 200, 0, 255, 128, 50, 0, 37, 90, 204, 250)
    const image = decode(png({ width: 3, height: 1, data: original }))
    ui({ studio: true })
    configure({ space: 'display-p3', mapping: 'preserve', gradient: 'oklch' })
    return [Array.from(original), Array.from(decode(png(image)).data)]
  })
  await expect(p.locator('.bc-picker')).toBeVisible()
  expect(values[0]).toEqual(values[1])
})
