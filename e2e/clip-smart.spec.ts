import { test, expect } from '@playwright/test'
test('Smart base and content · independent copies, shared replacement, mask identity and project bytes', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { resources } = await load('services/resources'),
      { releaseDoc } = await load('engines/file/importer')
    const { useWorkspace, current } = await load('stores/workspace'),
      { clip, stackAction } = await load('services/relationships')
    const { surface } = await load('engines/blend/renderer'),
      { render } = await load('engines/file/output')
    const { prepare } = await load('engines/smart/resources'),
      { publish, replacement, convert } = await load('services/smart')
    const { attached } = await load('engines/clipboard/mask'),
      { build } = await load('engines/selection/mask')
    const { createVector, path, shape } = await load('engines/vector/model')
    const { serialize, deserialize } = await load('engines/file/project/io')
    const { signal } = new AbortController(),
      w = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    const g = surface(64, 64),
      size = { width: 64, height: 64 },
      spec = { ...size, name: 'Smart', background: 'transparent' }
    async function paint(color: string, x = 0) {
      g.clearRect(0, 0, 64, 64)
      g.fillStyle = color
      g.fillRect(x, 0, 64, 64)
      return resources.add(await createImageBitmap(g.canvas))
    }
    const a = { ...layerDefaults('Base', 64, 64), resourceId: await paint('white'), type: 'image' }
    const b = { ...layerDefaults('Inlay', 64, 64), resourceId: await paint('red'), type: 'image' }
    a.pasteMask = attached(a, build(size, 128))
    b.vectorMask = createVector(b, path('Insert', [shape({ x: 0, y: 0, ...size })]))
    w.add({ ...createDocument(spec), activeLayerId: a.id, layers: [a, b] })
    await convert(tab(), signal)
    w.selectLayer(b.id)
    await convert(tab(), signal)
    clip(tab(), 'createClip')
    stackAction(tab(), 'cxDuplicate')
    const layer = (i: number) => tab().doc.layers[i]
    if (
      layer(0).pasteMask.id === layer(2).pasteMask.id ||
      layer(1).vectorMask.id === layer(3).vectorMask.id
    )
      throw Error('shared mask')
    const ids = [layer(0).pasteMask.id, layer(3).vectorMask.id]
    function sample(doc = tab().doc) {
      const out = render(doc)
      const px = out.getImageData(0, 0, 64, 1).data
      out.canvas.width = 0
      return [px[3], px[200], px[202], px[203]]
    }
    const before = sample()
    async function replace(i: number, color: string, x = 0) {
      const src = layer(i),
        inside = createDocument(spec, await paint(color, x))
      const asset = await prepare(inside, signal, [], { previous: src.smart.asset })
      publish(tab(), 'smartReplace', await replacement(tab(), src, asset, inside, [], 'fit'))
      releaseDoc(inside)
    }
    await replace(0, 'white', 20)
    await replace(1, 'blue')
    if (
      layer(0).smart.asset.revision !== layer(2).smart.asset.revision ||
      layer(3).smart.asset.revision !== 2
    )
      throw Error('revision')
    if (ids[0] !== layer(0).pasteMask.id || ids[1] !== layer(3).vectorMask.id)
      throw Error('mask changed')
    const after = sample()
    w.history('undo')
    const undo = sample()
    w.history('redo')
    const file = await serialize(tab().doc, tab().view, signal),
      restored = await deserialize(file.file, signal)
    const reopened = sample(restored.doc)
    releaseDoc(restored.doc)
    w.close(tab().doc.id)
    g.canvas.width = 0
    return { before, after, undo, reopened }
  })
  expect(result.before).toEqual([192, 255, 0, 192])
  expect(result.after).toEqual([0, 0, 255, 192])
  expect(result.undo).toEqual([0, 255, 0, 192])
  expect(result.reopened).toEqual(result.after)
})
