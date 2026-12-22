import { test, expect } from '@playwright/test'
test('B C D E G H · architectural clip, styled icon, cinematic grade and editable stacks', async ({
  page: p,
}) => {
  test.setTimeout(240000)
  const issues: string[] = []
  p.on('pageerror', (e) => issues.push(e.message))
  await p.goto('/')
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      fixture = '/e2e/composite-fixture.ts'
    const { chart, draft, pixels, px } = await import(fixture)
    const { useWorkspace, current } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      t = () => current(useWorkspace.getState()),
      d = () => t().doc
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { rendered } = await load('services/channels'),
      { output } = await load('engines/file/output'),
      { defaults: format } = await load('engines/file/registry')
    const { createVector, path, shape } = await load('engines/vector/model'),
      { makeStyle, makeFx } = await load('engines/styles/model')
    const { addAdjustments } = await load('services/adjustments'),
      { defaults: adj } = await load('engines/adjust/model')
    const { generate } = await load('engines/luma/engine'),
      { defaults: settings } = await load('engines/luma/model'),
      { recipe } = await load('services/luma')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { empty, create } = await load('engines/filters/model'),
      { publish } = await load('services/smart')
    const { commitComposite, read, session } = await load('services/composite'),
      { run } = await load('engines/composite/jobs')
    const { focusMap, ghostMap } = await load('engines/composite/weights'),
      { solid } = await load('engines/channels/model')
    const { signal } = new AbortController()
    const sizes: number[] = []
    function check(ok: unknown, why: string) {
      if (!ok) throw Error(why)
    }
    const source = async (
      name: string,
      im: { width: number; height: number; data: Uint8Array },
    ) => ({
      ...layerDefaults(name, im.width, im.height),
      type: 'image',
      resourceId: resources.add(
        await createImageBitmap(new ImageData(new Uint8ClampedArray(im.data), im.width, im.height)),
      ),
    })
    const scene = (
      name: string,
      size: { width: number; height: number },
      ...layers: Awaited<ReturnType<typeof source>>[]
    ) => {
      w.add({
        ...createDocument({
          name,
          width: size.width,
          height: size.height,
          background: 'transparent',
        }),
        layers,
        activeLayerId: layers.at(-1)!.id,
      })
    }
    const save = async () => {
      const { file } = await serialize(d(), t().view, signal),
        r = await deserialize(file, signal)
      const before = rendered(d()).data,
        after = rendered(r.doc).data
      check(
        before.length === after.length && before.every((n: number, i: number) => n === after[i]),
        'archive pixels ' + d().name,
      )
      return r.doc
    }
    async function png(scale = 100) {
      const result = await output(d(), { ...format('png'), scale }, signal)
      const bitmap = await createImageBitmap(result.blob)
      check(
        bitmap.width === Math.round((d().width * scale) / 100) &&
          bitmap.height === Math.round((d().height * scale) / 100),
        'export ' + d().name,
      )
      bitmap.close()
      sizes.push(result.blob.size)
    }
    const glow = () => makeStyle(makeFx('stroke'), makeFx('outerGlow'))
    const luma = (item: object) => {
      const v = settings()
      addAdjustments(t(), [item], undefined, 'luStudio', {
        pixels: generate(rendered(d()), v),
        binding: recipe(t(), v, 'merged', false),
      })
    }
    const filter = (id: string, kind: string) =>
      publish(t(), 'layerStyle', {
        ...d(),
        layers: d().layers.map((l: { id: string }) =>
          l.id === id ? { ...l, filterStack: { ...empty(), filters: [create(kind)] } } : l,
        ),
      })
    for (const icon of [false, true]) {
      const size = icon ? 1024 : 256,
        a = chart(size, size)
      const base = await source('Silhouette', a)
      const front = await source(icon ? 'Character' : 'Facade', chart(size, size, 67))
      base.vectorMask = createVector(
        base,
        path('Outline', [
          shape({ x: size / 8, y: size / 8, width: size * 0.75, height: size * 0.75 }, icon),
        ]),
      )
      front.clip = { version: 1, base: base.id, revision: 1 }
      if (icon) {
        base.style = glow()
        scene('Icon', a, base, front)
      } else {
        const sky = await source('Sky', chart(size, size, 115))
        sky.transform = [1.15, 0, 0, 1.12, -8, -4]
        sky.transformVersion = 1
        sky.projection = [0.0002, 0.0001]
        scene('Architecture', a, sky, base, front)
      }
      luma({ ...adj('exposure'), ev: 0.45 })
      await png()
      if (icon) {
        await png(50)
        await png(25)
      }
      releaseDoc(await save())
      w.close(d().id)
    }
    const image = chart(192, 128),
      photo = await source('Scene', image)
    scene('Cinema', image, photo)
    const levels = adj('levels'),
      curve = adj('curves'),
      balance = adj('colorBalance')
    levels.channels[0].black = 8
    curve.channels[0].splice(1, 0, { x: 128, y: 159 })
    balance.bands[1].blue = 14
    for (const a of [levels, curve, balance]) addAdjustments(t(), [a])
    luma(adj('gradientMap'))
    filter(photo.id, 'addNoise')
    check(
      rendered(d()).data.some((n: number, i: number) => n !== image.data[i]),
      'grade',
    )
    await png()
    releaseDoc(await save())
    w.close(d().id)
    const im = (k: number, focus = false) =>
      pixels(192, 128, (x: number, y: number) => {
        const flat = focus && x < 96 !== k < 1
        return [0, 1, 2]
          .map((c) =>
            flat ? 135 : Math.min(255, Math.round(px(image, x, y, c) * (focus ? 1 : k))),
          )
          .concat(255)
      })
    for (const focus of [false, true]) {
      const images = [image, im(0.72, focus), im(1.32, focus)]
      const a = draft(images, {
        mode: focus ? 'focusStack' : 'exposureFusion',
        ghost: focus ? 0 : 0.75,
      })
      const aligned = await run('align', 'register', a, signal, () => {})
      aligned.sources.forEach((s: object, i: number) => {
        a.items[i].s = s
      })
      const map = focus ? focusMap(images[1], a.options) : ghostMap(images[1], image, a.options)
      check(map.length === 192 * 128 && map.every(Number.isFinite), 'weight map')
      const { stroke, ink } = await load('engines/channels/edit')
      a.items[1].mask = stroke(solid(image, 128), [{ x: 32, y: 45, pressure: 1 }], ink)
      const result = await run('result', 'compose', a, signal, () => {})
      const src = await source('Input', image)
      scene('Stack', image, src)
      await commitComposite(t(), a, result, 'group', signal)
      const group = session(d()).group.id
      if (focus) {
        const renderedLayer = session(d()).rows.find(
          (l: { metadata: { cpPart: string } }) => l.metadata.cpPart === 'output',
        )
        filter(renderedLayer.id, 'smartSharpen')
        await png()
      } else addAdjustments(t(), [{ ...adj('exposure'), ev: 0.25 }])
      w.selectLayer(group)
      const back = await save()
      const edited = read(back, session(back))
      check(edited.items[1].mask.sum === a.items[1].mask.sum, 'manual mask')
      edited.options.levels = 2
      releaseDoc(back)
      await commitComposite(
        t(),
        edited,
        await run('reedit', 'compose', edited, signal, () => {}),
        'update',
        signal,
      )
      check(session(d()).v.revision === 2, 'revision')
      w.close(d().id)
    }
    const product = await source('Product', image)
    const { component, anchor } = await load('engines/vector/model')
    const outline = component(
      [
        [57, 30],
        [130, 27],
        [138, 89],
        [44, 95],
      ].map(([x, y]) => anchor({ x, y })),
      true,
    )
    product.vectorMask = createVector(product, path('Pen outline', [outline]))
    scene('Product', image, product)
    const subject = rendered(d())
    check(subject.data[3] === 0, 'outline')
    const frame = draft([chart(192, 128, 50), subject], {
      mode: 'manual',
      reflect: 0.45,
      reach: 0.6,
      contact: 0.4,
      rough: 2,
      match: 'statistics',
      light: 0.25,
    })
    await commitComposite(
      t(),
      frame,
      await run('poster', 'compose', frame, signal, () => {}),
      'layer',
      signal,
    )
    return sizes
  })
  expect(result).toHaveLength(6)
  await p.locator('.toolbar').getByRole('button', { name: 'Type Tool' }).click()
  await p.locator('.artwork input[type=text]').fill('STUDIO')
  await p.locator('.artwork .primary').click()
  await expect(p.locator('.artwork')).toHaveCount(0)
  expect(
    await p.evaluate(async () => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const { getTab } = await load('services/selection'),
        { output } = await load('engines/file/output'),
        { defaults } = await load('engines/file/registry')
      const d = getTab().doc,
        r = await output(d, defaults('png'), new AbortController().signal)
      return d.layers.at(-1).name === 'STUDIO' && r.blob.size > 0
    }),
  ).toBe(true)
  expect(issues).toEqual([])
})
