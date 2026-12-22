import { test, expect } from '@playwright/test'
test('05–16, 24–33, 41–45 · coverage, masked backdrops, tile boundaries, zoom and cache invalidation', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { layerDefaults } = await load('core/layer/model'),
      { createDocument } = await load('core/document/model')
    const { composite } = await load('engines/render/compositor'),
      { render } = await load('engines/file/output')
    const { surface } = await load('engines/blend/renderer'),
      { clipStats, releaseClips } = await load('engines/render/clipping'),
      { groupStats } = await load('engines/render/groups')
    const { makeStyle, makeFx } = await load('engines/styles/model'),
      { modes } = await load('core/layer/blend')
    const { build } = await load('engines/selection/mask'),
      { attached } = await load('engines/clipboard/mask'),
      { createVector, path, shape } = await load('engines/vector/model')
    const size = { width: 1030, height: 32 }
    const d = createDocument({ ...size, background: 'transparent', name: 'Boundary' })
    const row = (color: string) => ({
      ...layerDefaults(color, size.width, size.height),
      type: 'background',
      color,
      resourceId: null,
    })
    type Row = ReturnType<typeof row>
    const group = (composition = 'isolated') => ({
      ...row('group'),
      type: 'group',
      composition,
      color: undefined,
    })
    const frame = (...layers: Row[]) => ({ ...d, layers, activeLayerId: layers.at(-1).id })
    const clip = (base: Row, item: Row) => ({
      ...item,
      clip: { base: base.id, version: 1, revision: 1 },
    })
    function pixels(...layers: Row[]) {
      const g = render(frame(...layers))
      const out = g.getImageData(0, 5, size.width, 1).data
      g.canvas.width = 0
      return out as Uint8ClampedArray
    }
    let assertions = 0
    function near(got: number, want: number, tag: string, tol = 1) {
      assertions++
      if (!Number.isFinite(got) || Math.abs(got - want) > tol)
        throw Error(tag + ' got ' + got + ' expected ' + want)
    }
    const red = row('#ff0000'),
      blue = row('#0000ff'),
      base = row('#0000ff80'),
      content = clip(base, red)
    for (const opacity of [0, 0.25, 0.5, 0.75, 1])
      for (const fillOpacity of [0, 0.25, 0.5, 0.75, 1]) {
        const p = pixels(
          { ...base, opacity, fillOpacity },
          content,
          clip(base, row('#00ff00')),
          clip(base, row('#fa3577')),
        )
        for (const x of [0, 511, 512, 513, 1023, 1024, 1029])
          near(p[4 * x + 3]!, 128 * opacity * fillOpacity, 'base opacity', 2)
        const v = pixels(base, { ...content, opacity, fillOpacity })
        near(v[0]!, 255 * opacity * fillOpacity, 'colour', 3)
        near(v[3]!, 128, 'outside alpha')
      }
    near(pixels({ ...base, visible: false }, content)[3]!, 0, 'hidden')
    near(pixels(base, { ...content, visible: false })[2]!, 255, 'hidden member')
    near(pixels({ ...base, color: '#00000000' }, content)[3]!, 0, 'empty')
    for (const blendMode of modes) {
      const p = pixels(base, { ...content, blendMode })
      near(p[3]!, 128, blendMode)
      if (blendMode === 'multiply' || blendMode === 'screen' || blendMode === 'normal')
        near(p[0]!, blendMode === 'multiply' ? 0 : 255, blendMode + ' red')
    }
    const g = group(),
      raster = attached(g, build(size, 128))
    const rect = { x: 512, y: 0, width: 512, height: 32 }
    const vector = createVector(g, path('gate', [shape(rect)]))
    const leaf = { ...blue, parentId: g.id }
    // Outside the path, 50% density leaves half coverage. Verify that each
    // independent factor is applied only once (0.5^4 = 6.25%).
    const quarter = pixels({
      ...base,
      pasteMask: attached(base, build(size, 128)),
      vectorMask: { ...vector, density: 0.5 },
      opacity: 0.5,
    })
    near(quarter[3]!, 16, 'source × raster × vector × opacity')
    near(quarter[4 * 512 + 3]!, 32, 'inside vector')
    const dual = { ...g, pasteMask: raster, vectorMask: vector, opacity: 0.5 }
    const p = pixels(leaf, dual, clip(dual, red))
    for (const x of [0, 511, 512, 1023, 1024, 1029])
      near(p[x * 4 + 3]!, x >= 512 && x < 1024 ? 64 : 0, 'dual ' + x)
    near(
      pixels(leaf, { ...dual, pasteMask: { ...raster, enabled: false } })[4 * 512 + 3]!,
      128,
      'disabled',
    )
    const gs = [group(), group(), group()].map((l) => ({
      ...l,
      pasteMask: attached(l, build(size, 128)),
    }))
    gs[0].parentId = gs[1].id
    gs[1].parentId = gs[2].id
    near(pixels({ ...blue, parentId: gs[0].id }, ...gs)[3]!, 32, 'nested')
    const backdrop = row('#c04020')
    for (const blendMode of ['normal', 'multiply', 'screen', 'overlay']) {
      const one = { ...row('#4080c0'), blendMode, parentId: g.id }
      const before = pixels(backdrop),
        after = pixels(backdrop, { ...one, parentId: null })
      for (const alpha of [0, 128, 255]) {
        const pass = {
          ...g,
          composition: 'passThrough',
          pasteMask: attached(g, build(size, alpha)),
          vectorMask: vector,
        }
        for (const opacity of [0.5, 1]) {
          const value = pixels(backdrop, one, { ...pass, opacity })
          for (let k = 0; k < 4; k++) {
            near(value[511 * 4 + k]!, before[k]!, 'preserve backdrop', 0)
            near(
              value[512 * 4 + k]!,
              before[k]! + ((after[k]! - before[k]!) * alpha * opacity) / 255,
              blendMode + ' masked pass',
            )
          }
        }
      }
      if (blendMode === 'multiply') near(pixels(backdrop, one, g)[0]!, 64, 'isolated multiply')
    }
    const pass = { ...g, composition: 'passThrough', vectorMask: vector }
    const q = pixels(backdrop, leaf, pass, clip(pass, red))
    near(q[0]!, 192, 'pass base excludes backdrop')
    near(q[512 * 4]!, 255, 'pass base')
    const other = group('passThrough')
    near(pixels(base, { ...red, parentId: other.id }, clip(base, other))[3]!, 128, 'pass member')
    near(pixels(g, clip(g, red))[3]!, 0, 'empty group')
    const stroke = makeStyle(makeFx('stroke', { size: 3, color: '#00ff00', position: 'outside' }))
    const shaped = { ...blue, vectorMask: vector, style: stroke, fillOpacity: 0 }
    const sty = pixels(shaped, clip(shaped, red))
    near(sty[600 * 4 + 3]!, 0, 'zero fill')
    if (!sty[511 * 4 + 3]) throw Error('missing stroke')
    near(pixels({ ...shaped, clipView: 'alphaPreview' })[511 * 4]!, 0, 'stroke excluded')
    near(
      pixels({ ...blue, vectorMask: vector }, clip(blue, { ...red, style: stroke }))[511 * 4 + 3]!,
      0,
      'member effect cannot leak',
    )
    for (const z of [0.125, 0.25, 0.5, 1, 2, 4, 8, 16]) {
      const canvas = surface(128, 12)
      canvas.translate(64 - z * 512, 6 - z * 16)
      canvas.scale(z, z)
      composite(canvas, frame(leaf, dual, clip(dual, red)))
      const a = canvas.getImageData(0, 6, 128, 1).data
      near(a[63 * 4 + 3]!, 0, 'left ' + z)
      near(a[64 * 4 + 3]!, 64, 'right ' + z)
      near(a[64 * 4]!, 255, 'fringe ' + z)
      canvas.canvas.width = 0
    }
    // The split belongs to the document, even in a strip entirely left or right of its midpoint.
    for (const offset of [0, 700]) {
      const canvas = surface(128, 12)
      canvas.translate(-offset, 0)
      composite(
        canvas,
        frame({ ...blue, color: '#00000000', clipView: 'cxCompare' }, clip(blue, red)),
      )
      const a = canvas.getImageData(0, 6, 128, 1).data
      for (const x of [1, 65, 127])
        near(a[x * 4 + 3]!, offset ? 0 : 255, 'document split ' + offset, 0)
      canvas.canvas.width = 0
    }
    releaseClips()
    pixels(leaf, g)
    const hit = groupStats.hits
    pixels(leaf, g)
    if (groupStats.hits <= hit) throw Error('group miss')
    near(pixels({ ...leaf, color: '#ff0000' }, g)[0]!, 255, 'replaced child')
    pixels(base, content)
    const hits = clipStats.hits
    pixels(base, { ...content, x: 20 })
    if (clipStats.hits <= hits) throw Error('coverage not reused')
    near(pixels({ ...base, color: '#0000ff40' }, content)[3]!, 64, 'base invalidation')
    const bytes = groupStats.bytes + clipStats.bytes
    releaseClips()
    near(groupStats.bytes + clipStats.bytes, 0, 'release', 0)
    return { assertions, modes: modes.length, bytes }
  })
  console.log('CLIP_PIXELS', JSON.stringify(result))
  expect(result.assertions).toBeGreaterThan(420)
})
