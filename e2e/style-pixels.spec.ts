import { test, expect } from '@playwright/test'
test('A–D · logo, button, blueprint, jewelry and tile compositor', async ({ page }) => {
  test.setTimeout(120000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { layerDefaults } = await load('core/layer/model'),
      { createDocument } = await load('core/document/model')
    const { makeFx, makeStyle } = await load('engines/styles/model'),
      { defaultStyles } = await load('engines/styles/library')
    const { styleStats } = await load('engines/styles/renderer'),
      { resources } = await load('services/resources')
    const { composite } = await load('engines/render/compositor'),
      { surface } = await load('engines/blend/renderer')
    const { output } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry')
    const { captureComp, materialize } = await load('core/layer/comps'),
      { defaults: blend } = await load('engines/blend/settings')
    const { signal } = new AbortController(),
      w = 675,
      h = 180
    const src = surface(w, h)
    src.fillStyle = 'rgba(0,0,0,.5)'
    src.fillRect(10, 10, 28, 30)
    src.beginPath()
    src.arc(510, 90, 74, 0, Math.PI * 2)
    src.arc(510, 90, 44, 0, Math.PI * 2, true)
    src.fillStyle = 'black'
    src.fill('evenodd')
    const image = await createImageBitmap(src.canvas),
      resourceId = resources.add(image)
    const a = { ...layerDefaults('Ring', w, h), type: 'image', resourceId }
    const doc = {
      ...createDocument({ width: w, height: h, background: 'transparent', name: 'Logo' }),
      activeLayerId: a.id,
      layers: [a],
    }
    function draw(d: typeof doc, x = 0, width = w, zoom = 1): Uint8ClampedArray {
      const g = surface(width, h)
      g.setTransform(zoom, 0, 0, zoom, -x, 0)
      composite(g, d)
      const result = g.getImageData(0, 0, width, h).data
      g.canvas.width = 0
      return result
    }
    const index = (20 * w + 20) * 4
    const white = makeFx('colorOverlay'),
      style = makeStyle(white)
    const layer = (style: typeof a, patch = {}) => ({ ...doc, layers: [{ ...a, style, ...patch }] })
    const sample = draw(layer(style, { fillOpacity: 0 })).slice(index, index + 4)
    if (sample[0] !== 255 || Math.abs(sample[3]! - 128) > 1) throw Error('fill')
    if (draw(layer(style, { opacity: 0 })).some(Boolean)) throw Error('opacity')
    const settings = blend(a.id)
    settings.enabled = true
    settings.thisLayer.red.whiteInner = settings.thisLayer.red.whiteOuter = 80
    if (draw(layer(style, { blending: settings })).some(Boolean)) throw Error('if')
    const group = { ...layerDefaults('Isolated', w, h), type: 'group', style }
    if (draw({ ...doc, layers: [{ ...a, parentId: group.id }, group] })[index] !== 255)
      throw Error('group')
    const clipped = { ...a, id: crypto.randomUUID(), clip: { base: a.id }, style }
    if (Math.abs(draw({ ...doc, layers: [a, clipped] })[index + 3]! - 128) > 1) throw Error('clip')
    const library = defaultStyles(),
      files = [],
      colors = new Set()
    for (const i of [3, 4, 2, 11, 12]) {
      const entry = library[i].value,
        e = entry.effects[0]
      const s =
        i === 11
          ? makeStyle(e, { ...library[6].value.effects[0], opacity: 45 })
          : i === 12
            ? makeStyle(
                e,
                makeFx('patternOverlay', {
                  pattern: 'Technical Grid',
                  scale: 141,
                  angle: 35,
                  x: -12,
                  opacity: 50,
                }),
              )
            : makeStyle({ ...white, enabled: false }, e)
      const d = layer(s)
      const ref = draw(d),
        part = draw(d, 480, 126)
      for (let j = 0; j < part.length; j++)
        if (part[j] !== ref[(Math.floor(j / 504) * w + 480) * 4 + (j % 504)]) throw Error('seam')
      const comp = materialize(doc, captureComp(d, 'Metal'))
      if (draw(comp).some((v, j) => ref[j] !== v)) throw Error('comp')
      if (i === 12) {
        const zoom = draw(d, 3 * 480, 300, 3)
        if (Math.abs(zoom[4 * (300 * 61 + 91)]! - ref[(w * 20 + 510) * 4]!) > 2) throw Error('zoom')
      }
      const file = await output(d, defaults('png'), signal),
        bmp = await createImageBitmap(file.blob)
      const g = surface(w, h)
      g.drawImage(bmp, 0, 0)
      bmp.close()
      const data = g.getImageData(0, 0, w, h).data
      if (data.some((n: number, j: number) => Math.abs(n - ref[j]!) > 1) || data[3])
        throw Error('png')
      colors.add(data[(w * 20 + 510) * 4])
      files.push(file.blob.size)
    }
    if (colors.size < 4) throw Error('variants')
    for (const ext of ['jpeg', 'webp', 'psd'])
      files.push((await output(layer(style), defaults(ext), signal)).blob.size)
    const times = []
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [4096, 4096],
      [8192, 8192],
    ] as const) {
      const bg = {
        ...layerDefaults('White', width, height),
        type: 'background',
        color: '#222222',
        style: library[3].value,
      }
      const g = surface(512, 512),
        d = { ...doc, width, height, layers: [bg] },
        t = performance.now()
      for (let y = 0; y < height; y += 512)
        for (let x = 0; x < width; x += 512) {
          g.setTransform(1, 0, 0, 1, -x, -y)
          g.clearRect(x, y, 512, 512)
          composite(g, d, undefined, { x, y, width: 512, height: 512 })
          if (!g.getImageData(0, 0, 1, 1).data[3]) throw Error('tile')
        }
      times.push([width, performance.now() - t])
      g.canvas.width = 0
    }
    resources.release(resourceId)
    return { sample: [...sample], files, times, stats: styleStats, remaining: resources.count }
  })
  console.log('STYLE14', JSON.stringify(result))
  expect(result.stats.hits).toBeGreaterThan(0)
  expect(result.stats.bytes).toBe(0)
  expect(result.remaining).toBe(0)
})
