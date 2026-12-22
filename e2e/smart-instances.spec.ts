import { test, expect } from '@playwright/test'
test('Smart Filters · shared asset replacement, independent instance edits and roundtrip', async ({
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

    const { empty, create, change } = await load('engines/filters/model'),
      { applyStack, commit } = await load('services/filters')
    const a = { ...layerDefaults('Base', 64, 64), resourceId: await paint('gray'), type: 'image' }
    const b = { ...layerDefaults('Top', 64, 64), resourceId: await paint('red'), type: 'image' }

    b.vectorMask = createVector(b, path('Insert', [shape({ x: 0, y: 0, ...size })]))
    w.add({ ...createDocument(spec), activeLayerId: a.id, layers: [a, b] })
    const layer = (i: number) => tab().doc.layers[i]
    await convert(tab(), signal)
    const stack = {
      ...empty(),
      mask: attached(layer(0), build(size, 255)),
      filters: [create('addNoise')],
    }
    await applyStack(tab(), layer(0), stack, signal)
    w.selectLayer(layer(1).id)
    clip(tab(), 'createClip')
    stackAction(tab(), 'cxDuplicate')
    const copy = layer(2).filterStack
    if (
      !copy ||
      copy.id === stack.id ||
      copy.filters[0].id === stack.filters[0].id ||
      copy.mask.id === stack.mask.id
    )
      throw Error('shared stack')
    w.selectLayer(layer(2).id)
    commit(tab(), layer(2), change(copy, 0, { enabled: false }))
    function sample(index: number, doc = tab().doc) {
      const out = render({ ...doc, layers: [doc.layers[index]] })
      const px = out.getImageData(0, 0, 64, 1).data
      out.canvas.width = 0
      return [...px]
    }
    const before = sample(0)
    if (before.every((v, i) => v === sampleValue(i))) throw Error('no effect')
    function sampleValue(i: number) {
      return i % 4 === 3 ? 255 : 128
    }
    if (!sample(2).every((v, i) => v === sampleValue(i))) throw Error('disabled')
    async function replace(i: number, color: string, x = 0) {
      const src = layer(i),
        inside = createDocument(spec, await paint(color, x))
      const asset = await prepare(inside, signal, [], { previous: src.smart.asset })
      publish(tab(), 'smartReplace', await replacement(tab(), src, asset, inside, [], 'fit'))
      releaseDoc(inside)
    }

    w.selectLayer(layer(0).id)
    await replace(0, '#405060')
    if (
      layer(0).smart.asset.revision !== 2 ||
      layer(2).smart.asset.revision !== 2 ||
      layer(0).filterStack.id !== stack.id ||
      layer(2).filterStack.id !== copy.id
    )
      throw Error('replacement')
    const after = sample(0)
    if (
      after.every((v, i) => before[i] === v) ||
      !sample(2).every((v, i) => v === [64, 80, 96, 255][i % 4])
    )
      throw Error('cache')
    w.history('undo')
    if (!sample(0).every((v, i) => v === before[i])) throw Error('undo')
    w.history('redo')
    const file = await serialize(tab().doc, tab().view, signal),
      back = await deserialize(file.file, signal)
    const same =
      sample(0, back.doc).every((v, i) => v === after[i]) &&
      !back.doc.layers[2].filterStack.filters[0].enabled
    releaseDoc(back.doc)
    w.close(tab().doc.id)
    g.canvas.width = 0
    return same
  })
  expect(result).toBe(true)
})
