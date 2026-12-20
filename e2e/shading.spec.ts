import { test, expect } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
test('Shading · 40 preset atlas, seams, export, reload and performance', async ({ page }) => {
  test.setTimeout(180000)
  await page.goto('/')
  const { atlas, ...result } = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { layerDefaults } = await load('core/layer/model'),
      { createDocument } = await load('core/document/model')
    const { makeFx, makeStyle } = await load('engines/styles/model'),
      { professional } = await load('engines/styles/professional')
    const { styleStats } = await load('engines/styles/renderer'),
      { resources } = await load('services/resources')
    const { maskStats } = await load('engines/styles/shading')
    const { composite } = await load('engines/render/compositor'),
      { surface } = await load('engines/blend/renderer')
    const { output } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { centered } = await load('engines/render/coordinates'),
      { releaseDoc } = await load('engines/file/importer')
    const { signal } = new AbortController(),
      w = 664,
      h = 192
    const src = surface(150, 150)
    src.fillStyle = '#887048'
    src.beginPath()
    src.arc(75, 75, 57, 0, 2 * Math.PI)
    src.arc(75, 75, 33, 0, 2 * Math.PI, true)
    src.fill('evenodd')
    const resourceId = resources.add(await createImageBitmap(src.canvas))
    const a = { ...layerDefaults('Sign', 150, 150), type: 'image', resourceId, x: 437, y: 21 }
    const doc = {
      ...createDocument({ width: w, height: h, background: 'transparent', name: 'Light' }),
      activeLayerId: a.id,
      layers: [a],
      globalLight: { angle: 139, altitude: 50 },
    }
    function draw(d: typeof doc, x = 0, width = w, height = h) {
      const g = surface(width, height)
      g.translate(-x, 0)
      composite(g, d, undefined, { x, y: 0, width, height })
      return g
    }
    const presets = professional(),
      atlas = surface(5 * 168, 8 * 184)
    atlas.fillStyle = '#10131a'
    atlas.fillRect(0, 0, 840, 1472)
    atlas.font = '12px sans-serif'
    atlas.textAlign = 'center'
    for (const [i, { name, value }] of presets.entries()) {
      const d = { ...doc, layers: [{ ...a, style: value }] }
      const g = draw(d, 428, 168, 171)
      const x = (i % 5) * 168,
        y = Math.floor(i / 5) * 184
      atlas.fillStyle = i >= 36 ? '#505b6b' : '#1b202a'
      atlas.beginPath()
      atlas.roundRect(x + 4, y + 4, 160, 176, 8)
      atlas.fill()
      atlas.drawImage(g.canvas, x, y - 6)
      atlas.fillStyle = '#e4e8f3'
      atlas.fillText(name, x + 84, y + 166)
      g.canvas.width = 0
    }
    const kinds = [
      'stroke',
      'dropShadow',
      'innerShadow',
      'outerGlow',
      'innerGlow',
      'bevel',
      'satin',
      'patternOverlay',
      'gradientOverlay',
      'stroke',
    ]
    const all = kinds.map((k, i) =>
      makeFx(
        k,
        i === 3
          ? { noise: 35, jitter: 20, fill: 'gradient' }
          : i === 9
            ? { size: 1, position: 'inside', color: '#ffac10' }
            : {},
      ),
    )
    const frame = (style: typeof a) => ({ ...doc, layers: [{ ...a, style }] })
    const d = frame(makeStyle(...all))
    const bytes = (d: typeof doc, x = 0, width = w): Uint8ClampedArray => {
      const g = draw(d, x, width)
      const v = g.getImageData(0, 0, width, h).data
      g.canvas.width = 0
      return v
    }
    const full = bytes(d),
      tile = bytes(d, 450, 140)
    let seam = 0
    for (let i = 0; i < tile.length; i++)
      seam = Math.max(
        seam,
        Math.abs(tile[i]! - full[(Math.floor(i / 560) * w + 450) * 4 + (i % 560)]!),
      )
    if (seam > 1) throw Error('tile seam ' + seam)
    const start = performance.now(),
      png = await output(d, defaults('png'), signal),
      exportMs = performance.now() - start
    const bmp = await createImageBitmap(png.blob)
    const g = surface(w, h)
    g.drawImage(bmp, 0, 0)
    bmp.close()
    const pixels: Uint8ClampedArray = g.getImageData(0, 0, w, h).data
    if (pixels.some((v, i) => Math.abs(v - full[i]!) > 1)) throw Error('export')
    const saved = await serialize(d, centered(1), signal),
      restored = (await deserialize(saved.file, signal)).doc
    if (bytes(restored).some((v, i) => full[i] !== v)) throw Error('round trip')
    releaseDoc(restored)
    const neon = frame(makeStyle(...presets[8].value.effects.slice(1)))
    neon.layers[0].fillOpacity = 0
    const edge = bytes(neon)
    if (!edge.some(Boolean) || edge[(96 * w + 512) * 4 + 3]) throw Error('neon hole')
    const bg = { ...layerDefaults('Dark', w, h), type: 'background', color: '#000000' }
    if (!bytes({ ...neon, layers: [bg, ...neon.layers] }).some((v, i) => i % 4 !== 3 && v))
      throw Error('black')
    const times = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [8192, 8192],
    ] as const) {
      const scene = { ...doc, width, height }
      const row = []
      for (const indices of [[0], [1], [3], [5], [0, 1, 2, 3, 5], kinds.map((_, i) => i), [0, 3]]) {
        const layer = { ...a, style: makeStyle(...indices.map((i) => all[i])) }
        const layers =
          indices.length === 2 ? [layer, { ...layer, x: 478, id: crypto.randomUUID() }] : [layer]
        const view = { ...scene, layers }
        function run() {
          const t = performance.now()
          bytes(view, 384, 256)
          return +(performance.now() - t).toFixed(1)
        }
        const first = run(),
          warm = run()
        layers[0] = { ...layer, style: { ...layer.style, scale: 101 } }
        row.push([first, warm, run()])
      }
      times.push([width, row])
    }
    const peak = styleStats.peak,
      maskBytes = maskStats.bytes
    releaseDoc(d)
    return {
      atlas: atlas.canvas.toDataURL().split(',')[1]!,
      seam,
      exportMs,
      times,
      peak,
      maskBytes,
      remaining: resources.count,
      cleanup: maskStats.bytes,
    }
  })
  await writeFile('.tmp/shading.png', Buffer.from(atlas, 'base64'))
  console.log('SHADING15', JSON.stringify(result))
  expect(result.cleanup).toBe(0)
  expect(result.remaining).toBe(0)
})
