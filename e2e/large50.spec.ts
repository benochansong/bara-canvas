import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
test('I · 4K group, masks, clipped filters, adjustments, ink, history, export, restart and reload', async ({
  page: p,
}) => {
  test.setTimeout(320000)
  await p.goto('/')
  const file = p.waitForEvent('download', { timeout: 260000 })
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      fixture = '/e2e/composite-fixture.ts'
    const { chart } = await import(fixture)
    const { useWorkspace, current } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      t = () => current(useWorkspace.getState()),
      d = () => t().doc
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { output } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry'),
      { attached } = await load('engines/clipboard/mask'),
      { build } = await load('engines/selection/mask')
    const { addAdjustments } = await load('services/adjustments'),
      { defaults: adj } = await load('engines/adjust/model')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { empty, create } = await load('engines/filters/model')
    const { adjust, choose } = await load('stores/brush'),
      { begin } = await load('services/brush'),
      { point } = await load('engines/brush/path')
    const frame = () => new Promise(requestAnimationFrame),
      now = () => performance.now(),
      elapsed = (a: number) => +(now() - a).toFixed(2)
    const { signal } = new AbortController(),
      size = { width: 3840, height: 2160 }
    const a = chart(320, 180),
      id = resources.add(
        await createImageBitmap(new ImageData(new Uint8ClampedArray(a.data), 320, 180)),
      )
    const start = now()
    const group = {
      ...layerDefaults('Set', 3840, 2160),
      type: 'group',
      resourceId: null,
      composition: 'isolated',
    }
    const base = {
      ...layerDefaults('Chart', 320, 180),
      type: 'image',
      resourceId: id,
      parentId: group.id,
      transform: [12, 0, 0, 12, 0, 0],
    }
    const top = {
      ...base,
      id: crypto.randomUUID(),
      name: 'Clipped',
      clip: { base: base.id, revision: 1, version: 1 },
      filterStack: { ...empty(), filters: [create('sharpen')] },
    }
    w.add({
      ...createDocument({ ...size, name: '4K', background: 'transparent' }),
      activeLayerId: group.id,
      layers: [base, top, group],
    })
    await frame()
    const createMs = elapsed(start)
    addAdjustments(t(), [
      { ...adj('exposure'), ev: 0.25 },
      { ...adj('brightnessContrast'), contrast: 5 },
    ])
    w.perform({ kind: 'newLayer' })
    w.selectTool('brush')
    choose('foreground', { hex: '#ff9955', alpha: 100 })
    adjust({ size: 30, opacity: 100 })
    await frame()
    const samples = [],
      view = []
    for (let i = 0; i < 10; i++) {
      const start = now(),
        s = begin(t())
      s.engine.path.add(point({ x: 1450 + i * 65, y: 1080 }))
      s.engine.path.finish()
      while (!s.flush(12)) continue
      if (!s.commit()) throw Error('stroke')
      samples.push(elapsed(start))
    }
    const state = t().stateId
    const h = now()
    for (let i = 0; i < 10; i++) w.history('undo')
    for (let i = 0; i < 10; i++) w.history('redo')
    const historyMs = elapsed(h)
    if (state !== t().stateId) throw Error('history')
    for (const zoom of [0.0625, 0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 32]) {
      const a = now()
      w.zoom(zoom)
      w.pan({ x: 5, y: -8 })
      await frame()
      view.push([t().view.zoom, elapsed(a)])
    }
    const s = now(),
      f = await serialize(d(), t().view, signal),
      save = elapsed(s),
      r = now()
    const fresh = await deserialize(f.file, signal),
      open = elapsed(r)
    if (fresh.doc.layers.length !== d().layers.length) throw Error('round trip')
    releaseDoc(fresh.doc)
    const o = now(),
      png = await output(d(), defaults('png', 72), signal),
      exportMs = elapsed(o)
    const img = await createImageBitmap(png.blob)
    if (img.width !== 3840 || img.height !== 2160) throw Error('output')
    img.close()
    const layers = d().layers.length
    w.close(d().id)
    await frame()
    const stress = []
    for (const count of [5, 10, 20]) {
      const b = { width: 512, height: 512 }
      const items = Array.from({ length: count }, (_, j) => {
        const row = {
          ...layerDefaults('Paint ' + j, 512, 512),
          type: 'background',
          color: '#2468ca',
          resourceId: null,
        }
        return { ...row, pasteMask: attached(row, build(b, 155)) }
      })
      const doc = {
        ...createDocument({ ...b, background: 'transparent', name: 'Masks' }),
        activeLayerId: items[0].id,
        layers: items,
      }
      const time = now(),
        result = await output(doc, defaults('png', 72), signal)
      stress.push([count, elapsed(time), result.blob.size])
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(f.file)
    link.download = 'large.bcanvas'
    link.click()
    return {
      createMs,
      samples,
      view,
      historyMs,
      save,
      open,
      exportMs,
      layers,
      stress,
      bytes: f.file.size,
      images: resources.count,
    }
  })
  console.log('LARGE50', JSON.stringify(result))
  expect(result.images).toBe(0)
  const data = await readFile(await (await file).path())
  await p.reload()
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'large.bcanvas', mimeType: 'application/octet-stream', buffer: data })
  await expect(p.locator('.status')).toContainText('3840 × 2160', { timeout: 30000 })
  expect(
    await p.evaluate(async () => {
      const path = '/src/stores/workspace.ts'
      const { useWorkspace, current } = await import(path),
        layers = current(useWorkspace.getState()).doc.layers
      return [
        layers.length,
        layers[1].clip.base === layers[0].id,
        layers[1].filterStack.filters.length,
        layers.filter((l: { type: string }) => l.type === 'adjustment').length,
      ]
    }),
  ).toEqual([result.layers, true, 1, 2])
})
