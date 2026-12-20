import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { detect } from '../src/engines/file/detection'
import { fixture, menu, button } from './helpers'

function tagged(jpg: Buffer, o: number) {
  const t = Buffer.alloc(100)
  t.write('II')
  t.writeUInt16LE(42, 2)
  t.writeUInt32LE(8, 4)
  t.writeUInt16LE(2, 8)
  function field(p: number, id: number, type: number, n: number, v: number) {
    t.writeUInt16LE(id, p)
    t.writeUInt16LE(type, p + 2)
    t.writeUInt32LE(n, p + 4)
    t.writeUInt32LE(v, p + 8)
  }
  field(10, 274, 3, 1, o)
  field(22, 34853, 4, 1, 38)
  t.writeUInt16LE(2, 38)
  field(40, 1, 2, 2, 78)
  field(52, 2, 5, 3, 68)
  for (let i = 0; i < 3; i++) {
    t.writeUInt32LE(15 + i, 68 + i * 8)
    t.writeUInt32LE(1, 72 + i * 8)
  }
  return Buffer.concat([
    jpg.subarray(0, 2),
    Buffer.from([255, 225, 0, 108, 69, 120, 105, 102, 0, 0]),
    t,
    jpg.subarray(2),
  ])
}
test('F/I · 8 EXIF orientations and GPS removal with normalized JPEG output', async ({
  page: p,
}) => {
  await p.goto('/')
  const f = await fixture(p, 'jpeg')
  const data = await p.evaluate(async () => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 32
    const g = c.getContext('2d')!
    ;['red', 'lime', 'blue', 'white'].forEach((color, i) => {
      g.fillStyle = color
      g.fillRect((i % 2) * 32, Math.floor(i / 2) * 16, 32, 16)
    })
    return c.toDataURL('image/jpeg', 1).split(',')[1]!
  })
  const files = Array.from({ length: 8 }, (_, i) => ({
    ...f,
    name: '방향' + (i + 1) + '.jpg',
    buffer: tagged(Buffer.from(data, 'base64'), i + 1),
  }))
  await p.locator('input[type=file]').first().setInputFiles(files)
  await expect(p.locator('.tabs span')).toHaveCount(8)
  const actual = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { useWorkspace } = await load('/src/stores/workspace.ts')
    const { render, output } = await load('/src/engines/file/output.ts')
    const { defaults } = await load('/src/engines/file/registry.ts')
    const { decode } = await load('/src/engines/file/pipeline.ts')
    const results = []
    const sample = (c: CanvasRenderingContext2D) =>
      [0, 1, 2, 3]
        .map((i) => {
          const [r, g, b] = c.getImageData(
            (0.25 + (i % 2) * 0.5) * c.canvas.width,
            (0.25 + 0.5 * Math.floor(i / 2)) * c.canvas.height,
            1,
            1,
          ).data
          return (r! > 120 ? 1 : 0) + (g! > 120 ? 2 : 0) + (b! > 120 ? 4 : 0)
        })
        .join('')
    for (const { doc } of useWorkspace.getState().tabs) {
      const signal = new AbortController().signal
      const a = render(doc)
      const { blob, h } = await output(doc, defaults('jpeg'), signal)
      const b = await decode(blob, h, signal)
      const first = sample(a)
      a.drawImage(b, 0, 0)
      b.close()
      results.push([
        doc.width,
        doc.height,
        first,
        sample(a),
        doc.metadata.gps,
        h.metadata.gps ?? '',
        h.orientation ?? 1,
      ])
    }
    return results
  })
  const orders = ['1247', '2174', '7421', '4712', '1427', '4172', '7241', '2714']
  expect(actual).toEqual(
    orders.map((v, i) => [i < 4 ? 64 : 32, i < 4 ? 32 : 64, v, v, 'GPS', '', 1]),
  )
  await menu(p, 'File', 'Export Image')
  const dialog = p.getByRole('dialog')
  await dialog.getByLabel('Format', { exact: true }).selectOption('jpeg')
  await dialog.getByLabel('Metadata', { exact: true }).selectOption('privateExport')
  const dl = p.waitForEvent('download')
  await button(p, 'Export Image').click()
  const bytes = await readFile(await (await dl).path())
  expect(detect(new Uint8Array(bytes)).metadata.gps).toBeUndefined()
  expect(bytes.includes(Buffer.from('Exif'))).toBeFalsy()
})
test('B · 30,60,90,100 JPEG quality vs original studio artwork', async ({ page: p }) => {
  await p.goto('/')
  await p.locator('input[type=file]').first().setInputFiles('src/assets/aurora.webp')
  await expect(p.locator('.layer')).toHaveCount(2)
  const stats = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { useWorkspace } = await load('/src/stores/workspace.ts')
    const { render, output } = await load('/src/engines/file/output.ts')
    const { defaults } = await load('/src/engines/file/registry.ts')
    const { decode } = await load('/src/engines/file/pipeline.ts')
    const doc = useWorkspace.getState().tabs[0].doc,
      c = render(doc)
    c.globalCompositeOperation = 'destination-over'
    c.fillStyle = 'white'
    c.fillRect(0, 0, c.canvas.width, c.canvas.height)
    c.globalCompositeOperation = 'source-over'
    const get = () => c.getImageData(0, 0, doc.width, doc.height).data
    const a = get(),
      stats = []
    for (const quality of [30, 60, 90, 100]) {
      const signal = new AbortController().signal
      const { blob, h } = await output(doc, { ...defaults('jpeg'), quality }, signal)
      const bitmap = await decode(blob, h, signal)
      c.drawImage(bitmap, 0, 0)
      bitmap.close()
      const b = get()
      let err = 0
      for (let i = 0; i < a.length; i++) if (i % 4 !== 3) err += Math.abs(a[i]! - b[i]!)
      stats.push({
        quality,
        bytes: blob.size,
        mae: +(err / (doc.width * doc.height * 3)).toFixed(4),
      })
    }
    return stats
  })
  console.log('jpeg-quality', JSON.stringify(stats))
  expect(stats[0]!.mae).toBeGreaterThan(stats[3]!.mae)
})
test('G · 3000×2400 at 300 PPI reads as ten by eight inches', async ({ page: p }) => {
  test.setTimeout(60000)
  await p.goto('/')
  const rows = await p.evaluate(async () => {
    const load = (s: string) => import(s)
    const { createDocument } = await load('/src/core/document/model.ts')
    const { output } = await load('/src/engines/file/output.ts')
    const { defaults } = await load('/src/engines/file/registry.ts')
    const { decode } = await load('/src/engines/file/pipeline.ts')
    const doc = createDocument({
      width: 3000,
      height: 2400,
      background: 'white',
      color: '',
      name: 'print',
      resolution: 300,
    })
    const rows = []
    for (const f of ['png', 'jpeg', 'tiff', 'bmp', 'psd']) {
      const s = new AbortController().signal
      const { h, blob } = await output(doc, defaults(f, 300), s)
      const b = await decode(blob, h, s)
      rows.push([f, h.ppi, b.width / h.ppi, b.height / h.ppi])
      b.close()
    }
    return rows
  })
  console.log('print', JSON.stringify(rows))
  for (const [, ppi, x, y] of rows) {
    expect(ppi).toBeCloseTo(300, 1)
    expect(x).toBeCloseTo(10, 2)
    expect(y).toBeCloseTo(8, 2)
  }
})
