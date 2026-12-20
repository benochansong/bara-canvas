import { test, expect } from '@playwright/test'
test('A–E · procedural portrait, lettering, brick perspective, costume and pendant variants', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.goto('/')
  const counts = await page.evaluate(async () => {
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
    const { transformed, rotate, mul, translate, scale, around, pt } = await load(
      'engines/transform/matrix',
    )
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
    const counts = []
    for (const shape of ['portrait', 'letter', 'brick', 'costume', 'pendant']) {
      const base = await paint(shape, () => {
        if (shape === 'letter') {
          g.font = 'bold 114px sans-serif'
          g.fillText('BA', 12, 135)
        } else if (shape === 'brick') g.fill(new Path2D('M26 44 L165 22 L165 164 L26 153 Z'))
        else if (shape === 'costume')
          g.fill(
            new Path2D(
              'M70 24 L96 48 L122 24 L178 61 L152 96 L132 82 L148 170 L44 170 L60 82 L40 96 L14 61 Z',
            ),
          )
        else {
          g.arc(96, 96, 74, 0, Math.PI * 2)
          if (shape === 'pendant') g.arc(96, 96, 43, 0, Math.PI * 2, true)
          g.fill('evenodd')
        }
      })
      const texture = await paint('Texture', () => {
        gradient('#326297', '#d5eadd')
        if (shape === 'portrait') {
          g.fillStyle = '#172339'
          g.arc(96, 81, 51, 0, Math.PI * 2)
          g.fill()
          g.fillStyle = '#cc8d65'
          g.beginPath()
          g.ellipse(96, 89, 35, 43, 0, 0, Math.PI * 2)
          g.fill()
          g.fillStyle = '#242031'
          for (const x of [80, 108]) g.fillRect(x, 86, 6, 4)
          g.fillStyle = '#405a24'
          g.fillRect(45, 130, 101, 62)
        } else if (shape === 'letter') {
          g.fillStyle = '#244634'
          g.fill(new Path2D('M0 125 L74 54 L102 105 L148 77 L192 139 V192 H0 Z'))
        } else if (shape === 'brick') {
          g.fillStyle = '#9c492a'
          for (let y = 0; y < side; y += 12)
            for (let x = y % 24 ? -12 : 0; x < side; x += 24) g.fillRect(x, y, 22, 10)
        } else if (shape === 'pendant') gradient('#ae712a', '#fae269')
        else gradient('#1b2453', '#70aada')
      })
      const multiple = shape === 'costume' || shape === 'pendant'
      const extra = multiple
        ? [
            await paint('Alternate', () =>
              gradient('#7f8997', shape === 'costume' ? '#de298e' : '#f9fafb'),
            ),
            await paint('Light', () => gradient('#ffffff00', '#fff')),
          ]
        : []
      const originals = [base, texture, ...extra]
      const clipped = editClips(
        new LayerTree(originals),
        originals.slice(1).map((l) => l.id),
        'createClip',
      )
      const m =
        shape === 'brick'
          ? [1.25, 0, -8, 0, 1.25, -10, 0.001, 0.0002, 1]
          : mul(translate(8, 4), around(pt(96, 96), shape === 'letter' ? rotate(16) : scale(1.2)))
      const design = (alt: boolean) => ({
        ...createDocument({ name: shape, width: side, height: side, background: 'transparent' }),
        layers: [
          base,
          transformed({ ...clipped[1], opacity: multiple ? (alt ? 0.45 : 0.93) : 1 }, m),
          ...clipped.slice(2).map((l: typeof base, i: number) => ({
            ...l,
            opacity: i ? (alt ? 0.18 : 0.32) : alt ? 1 : 0.04,
          })),
        ],
        activeLayerId: texture.id,
      })
      const doc = design(false)
      const comps = [captureComp(doc, 'A'), captureComp(design(true), 'B')]
      const files = multiple
        ? await exportComps(doc, comps, { ...compDefaults, zip: false }, signal)
        : [await output(doc, defaults('png'), signal)]
      if (shape === 'letter') {
        const file = (await serialize(doc, centered(1), signal)).file
        const copy = (await deserialize(file, signal)).doc
        if (copy.layers[1].clip.base !== base.id) throw Error('text mask')
        releaseDoc(copy)
      }
      const raw = render(doc, base),
        alpha = raw.getImageData(0, 0, side, side).data
      raw.canvas.width = 0
      const variants = new Set<number>()
      for (const [i, file] of files.entries()) {
        const bmp = await createImageBitmap(file.blob)
        g.clearRect(0, 0, side, side)
        g.drawImage(bmp, 0, 0)
        bmp.close()
        const data = g.getImageData(0, 0, side, side).data
        const output = render(materialize(doc, comps[i])),
          expected = output.getImageData(0, 0, side, side).data
        output.canvas.width = 0
        let sum = 0
        for (let j = 3; j < data.length; j += 4) {
          if (data[j] !== alpha[j] || data[j] !== expected[j]) throw Error('silhouette ' + shape)
          if (data[j] === 255) {
            if (data[j - 2] !== expected[j - 2]) throw Error('output ' + shape)
            sum += data[j - 2]!
          }
        }
        if (!sum) throw Error('empty ' + shape)
        variants.add(sum)
      }
      counts.push(variants.size)
      releaseDoc(doc)
    }
    return counts
  })
  expect(counts).toEqual([1, 1, 1, 2, 2])
})
