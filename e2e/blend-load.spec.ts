import { test, expect } from '@playwright/test'
test('B–F · design studies, full tile sweep and resource lifecycle', async ({ page }) => {
  test.setTimeout(180000)
  await page.goto('/')
  const checks = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model'),
      { resources } = await load('services/resources')
    const { editClips } = await load('core/layer/clipping'),
      { LayerTree } = await load('core/layer/tree'),
      { captureComp, materialize } = await load('core/layer/comps')
    const { exportComps, compDefaults } = await load('engines/file/comps'),
      { render, output } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry')
    const { transformed } = await load('engines/transform/matrix')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { centered } = await load('engines/render/coordinates'),
      { releaseDoc } = await load('engines/file/importer')
    const { signal } = new AbortController(),
      side = 192
    const c = document.createElement('canvas')
    c.width = c.height = side
    const g = c.getContext('2d', { willReadFrequently: true })!
    async function paint(name: string, fn: () => void) {
      g.clearRect(0, 0, side, side)
      g.save()
      g.beginPath()
      fn()
      g.restore()
      return {
        ...layerDefaults(name, side, side),
        type: 'image',
        resourceId: resources.add(await createImageBitmap(c)),
      }
    }
    function gradient(a: string, b: string) {
      const fill = g.createLinearGradient(0, 0, side, side)
      fill.addColorStop(0, a)
      fill.addColorStop(0.48, b)
      fill.addColorStop(0.7, a)
      fill.addColorStop(1, b)
      g.fillStyle = fill
      g.fillRect(0, 0, side, side)
    }

    const { makeEffect } = await load('core/layer/effects'),
      { composite } = await load('engines/render/compositor')
    const { blendStats, releaseBlends, surface } = await load('engines/blend/renderer')
    const { defaults: config } = await load('engines/blend/settings')
    const b = config('light')
    b.enabled = true
    b.thisLayer.gray.blackInner = 80
    const u = config('wall')
    u.enabled = true
    Object.assign(u.underlying.gray, {
      blackOuter: 27,
      blackInner: 62,
      whiteInner: 195,
      whiteOuter: 245,
    })
    const base = await paint('Dusk', () => gradient('#0c0e1d', '#475267'))
    const fine = await paint('Texture', () => gradient('#997450', '#e9d4cc'))
    const glow = await paint('Spot', () => gradient('#000', '#b3dcff'))
    const wall = await paint('Wall', () => {
      gradient('#000', '#fff')
      g.fillStyle = '#985032'
      for (let y = 0; y < side; y += 13)
        for (let x = 0; x < side; x += 20) g.fillRect(x + 1, y + 1, 18, 11)
    })
    const ring = await paint('Ring', () => {
      g.arc(96, 96, 83, 0, Math.PI * 2)
      g.arc(96, 96, 41, 0, Math.PI * 2, true)
      g.fillStyle = '#afa99a'
      g.fill('evenodd')
    })
    const sprite = await paint('Sprite', () => {
      g.fillStyle = '#46c291'
      g.fillRect(34, 28, 120, 122)
    })
    const layer = (...layers: (typeof base)[]) => ({
      ...createDocument({ name: 'Study', width: side, height: side, background: 'transparent' }),
      layers,
      activeLayerId: layers.at(-1).id,
    })
    const study = layer(base, { ...fine, opacity: 0.5, blendMode: 'softLight' })
    const light = layer(base, { ...glow, blendMode: 'screen' })
    const facade = layer(
      wall,
      transformed(
        { ...fine, blendMode: 'multiply', blending: u },
        [1.25, 0, -8, 0, 1.25, -10, 0.001, 0.0002, 1],
      ),
    )
    const game = layer({ ...ring, blendMode: 'multiply', opacity: 0.4 }, sprite, {
      ...fine,
      blendMode: 'linearDodge',
      width: 84,
      height: 30,
      x: 54,
      y: 33,
    })
    function show(d: typeof study): Uint8ClampedArray {
      const ctx = render(d)
      const a = ctx.getImageData(0, 0, side, side).data
      ctx.canvas.width = 0
      return a
    }
    const measures: Record<string, number> = {}
    async function timed<T>(key: string, fn: () => T) {
      const t = performance.now(),
        v = await fn()
      measures[key] = +(performance.now() - t).toFixed(2)
      return v
    }
    const screen = show(light)
    light.layers[1] = { ...light.layers[1], blendMode: 'linearDodge', blending: b }
    if (!show(light).some((n, i) => screen[i] !== n)) throw Error('light')
    for (const [i, d] of [study, light, facade, game].entries()) {
      const file = await timed('export' + i, () =>
        output(d, defaults(i === 1 ? 'jpeg' : 'png'), signal),
      )
      const bmp = await createImageBitmap(file.blob)
      g.clearRect(0, 0, side, side)
      g.drawImage(bmp, 0, 0)
      bmp.close()
      const pixels = g.getImageData(0, 0, side, side).data,
        ref = show(d)
      const mae = pixels.reduce((s, v, j) => s + Math.abs(v - ref[j]!), 0) / pixels.length
      if (mae > (i === 1 ? 6 : 1) || !pixels[4 * (96 * side + 96) + 3] || (i === 3 && pixels[3]))
        throw Error('export ' + i + ' ' + mae)
      if (i === 2) {
        const lower = show(layer(wall))
        if (!ref.some((n, j) => n !== lower[j]) || ref[0] !== lower[0]) throw Error('underlying')
      }
    }
    const metal = (silver: boolean) =>
      layer(
        ...editClips(
          new LayerTree([
            ring,
            { ...fine, blendMode: 'color', visible: !silver },
            { ...glow, blendMode: 'screen', opacity: 0.33, blending: b },
          ]),
          [fine.id, glow.id],
          'createClip',
        ),
      )
    const doc = metal(false),
      comps = [captureComp(doc, 'Gold'), captureComp(metal(true), 'Silver')]
    const exports = await exportComps(doc, comps, { ...compDefaults, zip: false }, signal)
    for (const [i, file] of exports.entries()) {
      const bitmap = await createImageBitmap(file.blob)
      g.clearRect(0, 0, side, side)
      g.drawImage(bitmap, 0, 0)
      bitmap.close()
      const showRef = show(materialize(doc, comps[i]))
      const actual = g.getImageData(0, 0, side, side).data
      if (
        actual[3] ||
        !actual[(96 * side + 30) * 4 + 3] ||
        actual.some((v, j) => Math.abs(v - showRef[j]!) > 1)
      )
        throw Error('metal')
    }
    await timed('20comps', () => {
      for (let i = 0; i < 20; i++) show(materialize(doc, comps[i % 2]))
    })
    await timed('clip', () => show(doc))
    const group = {
      ...layerDefaults('Group', side, side),
      type: 'group',
      composition: 'isolated',
      blending: u,
    }
    await timed('group', () =>
      show(layer(base, { ...fine, parentId: group.id, blending: b }, group)),
    )
    await timed('effects', () =>
      show(
        layer(base, {
          ...fine,
          blending: u,
          effects: [makeEffect('brightness', 5), makeEffect('invert', 25)],
        }),
      ),
    )
    await timed('native', () => show(study))
    await timed('preview', () =>
      show(layer(base, { ...fine, blendView: 'combinedCoverage', blending: u })),
    )
    await timed('rgb', () =>
      show(layer(base, { ...fine, blending: { ...b, enabled: false, rgb: [false, true, true] } })),
    )
    await timed('if', () => show(layer(base, { ...fine, blending: b })))
    measures.range = blendStats.rangeMs
    for (const n of [1, 5, 10, 30, 50])
      await timed(n + 'layers', () =>
        show(
          layer(
            base,
            ...Array.from({ length: n }, () => ({
              ...fine,
              id: crypto.randomUUID(),
              blendMode: 'linearBurn',
              opacity: 0.25,
            })),
          ),
        ),
      )
    const project = await timed('save', () => serialize(study, centered(1), signal))
    for (let i = 0; i < 3; i++) {
      const copy = await timed('restore' + i, () => deserialize(project.file, signal))
      show(copy.doc)
      releaseDoc(copy.doc)
    }
    releaseDoc(layer(base, fine, glow, wall, ring, sprite))
    for (const [w, h] of [
      [1920, 1080],
      [2560, 1440],
      [3840, 2160],
      [4096, 4096],
      [8192, 8192],
    ] as const) {
      c.width = w
      c.height = h
      g.fillStyle = '#504328'
      g.fillRect(0, 0, w, h)
      const resourceId = resources.add(await createImageBitmap(c))
      c.width = c.height = 1
      const a = { ...layerDefaults('Big', w, h), type: 'image', resourceId }
      const d = {
        ...layer(a, { ...a, id: crypto.randomUUID(), blendMode: 'linearDodge' }),
        width: w,
        height: h,
      }
      const tile = surface(512, 512)
      function drawTile(x: number, y: number) {
        tile.setTransform(1, 0, 0, 1, -x, -y)
        tile.clearRect(x, y, 512, 512)
        composite(tile, d, undefined, { x, y, width: 512, height: 512 })
        if (tile.getImageData(0, 0, 1, 1).data[0] !== 160) throw Error('tile ' + w)
      }
      await timed('full' + w, () => {
        for (let y = 0; y < h; y += 512) for (let x = 0; x < w; x += 512) drawTile(x, y)
      })
      if (w === 1920) {
        releaseBlends()
        for (const flag of [false, true]) {
          blendStats.cache = flag
          const start = blendStats.hits
          await timed('repeat' + flag, () => {
            for (let i = 0; i < 10; i++) drawTile(0, 0)
          })
          measures['hits' + flag] = blendStats.hits - start
        }
      }
      tile.canvas.width = 0
      releaseDoc(d)
    }
    console.log(measures)
    return { measures, remaining: resources.count, stats: blendStats, files: exports.length }
  })
  console.log('BENCH13', JSON.stringify(checks))
  expect(checks.files).toBe(2)
  expect(checks.remaining).toBe(0)
  expect(checks.stats.bytes).toBe(0)
  expect(checks.measures.hitstrue).toBe(9)
})
