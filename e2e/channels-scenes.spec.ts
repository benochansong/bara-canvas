import { test, expect } from '@playwright/test'
test('A–G · hair, sky, game textures, history and native project round trip', async ({ page }) => {
  test.setTimeout(160000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const count = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace, current } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources')
    const { publish } = await load('services/smart'),
      { apply } = await load('services/selection')
    const { createVector, path, shape } = await load('engines/vector/model'),
      { empty: stack, create } = await load('engines/filters/model')
    const {
      active,
      raw,
      rendered,
      latest,
      resolve,
      existing,
      output,
      commit,
      setMask,
      layer,
      write,
      asset,
      inputs,
      key,
    } = await load('services/channels')
    const { add, change, solid, colors } = await load('engines/channels/model')
    const { mask, gray, replace, initial } = await load('engines/channels/pixels'),
      { stroke, tone, ink } = await load('engines/channels/edit')
    const { job } = await load('engines/channels/jobs'),
      { decode, png } = await load('engines/channels/png')
    const { pack, defaults, preset, bundle } = await load('engines/channels/packing')
    const { at, invert } = await load('engines/selection/mask')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { signal } = new AbortController()
    const width = 256,
      height = 160,
      s = { width, height }
    let checks = 0
    const check = (v: unknown, label: string) => {
      checks++
      if (!v) throw Error(label)
    }
    const equal = (a: Uint8Array, b: Uint8Array) =>
      a.length === b.length && a.every((v, i) => b[i] === v)
    function pattern(pixel: (x: number, y: number) => number[]) {
      const data = new Uint8Array(width * height * 4)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) data.set(pixel(x, y), (y * width + x) * 4)
      return { ...s, data }
    }
    async function open(name: string, image: ReturnType<typeof pattern>) {
      const id = resources.add(
        await createImageBitmap(new ImageData(new Uint8ClampedArray(image.data), width, height)),
      )
      w.add(createDocument({ ...s, name, background: 'customColor', color: '#3074ff' }, id))
    }
    const doc = () => tab().doc,
      l = () => layer(doc()),
      c = () => active(doc())
    const hair = pattern((x, y) => {
      const edge = 75 + Math.floor(7 * Math.sin(y * 0.22))
      return [x > edge ? 218 : x === edge ? 130 : x === edge - 5 && y > 15 ? 172 : 25, 75, 122, 255]
    })
    await open('A · Hair', hair)
    const original = raw(doc(), l())
    check(equal(original.data, hair.data), 'loaded')
    for (const k of colors.slice(0, 3)) {
      const part = mask(original, k)
      check(at(part, 100, 40) - at(part, 30, 40) > 150 === (k === 'r'), 'red contrast')
    }
    const red = mask(original, 'r')
    await write(tab(), l(), replace(original, { r: solid(s, 33) }))
    check(
      raw(doc(), l()).data.every((v: number, i: number) => v === (i % 4 ? original.data[i] : 33)),
      'direct R edit',
    )
    w.history('undo')
    check(equal(raw(doc(), l()).data, hair.data), 'undo direct R')
    commit(tab(), add(c(), red, 'Strands'))
    const a = c().items[0],
      m = stroke(tone(a.pixels, 25, 218, 1, 145), [{ x: 106.5, y: 120.5, pressure: 1 }], {
        ...ink,
        value: 0,
        size: 8,
      })
    commit(tab(), change(c(), a.id, { pixels: m }))
    apply(tab(), m)
    setMask(tab(), l(), resolve(doc(), 'selection'))
    const pixel = (im: typeof hair, x: number, y: number, k = 0) =>
      im.data[(x + y * width) * 4 + k]!
    const composite = rendered(doc())
    check(
      pixel(composite, 0, 0) === 48 && pixel(composite, 125, 5) === 218,
      'replacement background',
    )
    check(pixel(composite, 75, 0) > 48 && pixel(composite, 75, 0) < 130, 'soft hair edge')
    check(pixel(composite, 106, 120) === 48, 'retouch')
    w.close(doc().id)
    const blocks = pattern((x, y) => [120, 105, y > 40 + (x % 36) ? 12 : 240, 255])
    await open('B · Skyline', blocks)
    const blue = mask(rendered(doc()), 'b')
    commit(tab(), add(c(), blue, 'Blue'))
    const sky = await job(
      key(tab()),
      'calculate',
      [blue, blue, s, { ...initial, scale: 1.15 }],
      signal,
    )
    apply(tab(), sky)
    const building = invert(sky)
    commit(tab(), add(c(), resolve(doc(), 'selection'), 'Sky'))
    setMask(tab(), l(), building)
    const v = createVector(l(), path('Facade', [shape({ x: 0, y: 0, width: 200, height })]))
    const filter = create('gaussianBlur')
    publish(tab(), 'chMask', {
      ...doc(),
      layers: [
        doc().layers[0],
        { ...l(), vectorMask: v, filterStack: { ...stack(), filters: [filter] } },
      ],
    })
    const dual = resolve(doc(), 'dual:' + l().id)
    check(at(dual, 50, 140) > 250 && at(dual, 50, 0) < 3 && at(dual, 245, 140) === 0, 'dual mask')
    setMask(tab(), l(), sky, true)
    check(existing(doc(), l(), 'filters').sum === sky.sum, 'filters')
    const b = rendered(doc())
    check(pixel(b, 75, 0, 2) > 250 && pixel(b, 80, 150, 2) < 20, 'new sky')
    const game = pattern((x, y) => [x, y, (x + y) % 256, x % 2 ? 255 : 0])
    const texture = asset('Game', decode(png(game)))
    const sources = [0, 1, 2].map((i) =>
      asset(['AO', 'Roughness', 'Metal'][i], decode(png(gray(texture.planes[i]), 1))),
    )
    const normals = asset(
      'Normal',
      pattern((x, y) => [x, y, 255, 255]),
    )
    const bricks = asset(
      'Brick',
      pattern((x, y) =>
        y % 18 < 2 || (x + Math.floor(y / 18) * 14) % 40 < 2
          ? [71, 71, 71, 255]
          : [171, 64, 35, 255],
      ),
    )
    const assets = [...sources, texture, normals, bricks]
    const orm = defaults('ORM', s)
    sources.forEach((a, i) => (orm.slots[i].source = 'asset:' + a.id))
    const packed = pack(orm, inputs(doc(), orm, assets))
    check(
      equal(
        decode(png(packed)).data,
        game.data.map((v, i) => (i % 4 === 3 ? 255 : v)),
      ),
      'C · ORM',
    )
    const metal = {
      ...orm,
      normal: 'asset:' + normals.id,
      baseColor: 'asset:' + texture.id,
      flipNormalY: true,
      convention: 'directx',
    }
    const maps = bundle(metal, inputs(doc(), metal, assets), packed)
    const n = decode(maps.files[maps.manifest.textures.normal]).data
    check(
      n.every(
        (v: number, i: number) =>
          v === [Math.floor(i / 4) % width, 255 - Math.floor(i / 4 / width), 255, 255][i % 4],
      ),
      'D · normal G flip',
    )
    check(
      equal(decode(maps.files[maps.manifest.textures.baseColor]).data, game.data),
      'metal color',
    )
    const brick = preset(18, s).value
    brick.baseColor = 'asset:' + bricks.id
    brick.slots[0].source = orm.slots[0].source
    brick.slots[1].source = orm.slots[1].source
    brick.slots[3].source = 'asset:' + texture.id
    for (const width of [2048, 4096]) {
      const v = { ...brick, width, height: width }
      const made = await job('E', 'produce', [v, inputs(doc(), v, assets), 'png', []], signal)
      const pngData = await job('E', 'decode', [made.files['Material_ORM.png']], signal)
      check(
        pngData.width === width &&
          pngData.data[2] === 0 &&
          pngData.data[3] === 0 &&
          pngData.data.at(-1) === 255,
        'E · height',
      )
    }
    const custom = preset(20, s).value
    for (const slot of custom.slots) slot.source = 'asset:' + texture.id
    const out = await job(
      'F',
      'produce',
      [custom, inputs(doc(), custom, assets), 'png', []],
      signal,
    )
    const unpack = decode(out.files['Material_RGBA.png'])
    check(equal(unpack.data, game.data), 'F · damage, wetness, dirt, emissive')
    const planes = await job(
      'F',
      'produce',
      [custom, inputs(doc(), custom, assets), 'split', [true, true, true, true]],
      signal,
    )
    await output(tab(), planes.split, 'alpha')
    let ch = c()
    for (let i = 0; i < 4; i++)
      ch = add(
        ch,
        stroke(blue, [{ x: 60 + i * 5, y: 40, pressure: 1 }], { ...ink, size: 6, value: 30 * i }),
      )
    check(ch.items.length === 10, '10 channels')
    custom.slots[0].source = 'alpha:' + ch.items[2].id
    commit(tab(), { ...ch, assets, lab: custom })
    const before = tab()
    const running = job(key(before, a.id), 'calculate', [sky, sky, s, initial], signal)
    commit(tab(), change(c(), ch.items[9].id, 'delete'))
    let stale = false
    await running
    try {
      latest(before)
    } catch {
      stale = true
    }
    check(stale && c().items.length === 9, '65 · stale after delete')
    for (let i = 0; i < 10; i++) {
      w.history('undo')
      check(c().items.length === 10, 'undo')
      w.history('redo')
      check(c().items.length === 9, 'redo')
    }
    w.history('undo')
    const file = await serialize(doc(), tab().view, signal)
    const back = await deserialize(file.file, signal)
    const restored = back.doc.channels
    check(restored.items.length === 10, 'G · count')
    for (const [i, r] of restored.items.entries())
      check(equal(gray(r.pixels).data, gray(ch.items[i].pixels).data), 'restored ' + i)
    check(equal(resolve(back.doc, 'asset:' + texture.id).data, game.data), 'data texture')
    check(
      back.doc.marquee.active.sum === sky.sum &&
        existing(back.doc, layer(back.doc), 'mask').sum === building.sum,
      'saved masks',
    )
    const lab = restored.lab
    const packedAgain = pack(lab, inputs(back.doc, lab, restored.assets))
    check(equal(packedAgain.data, game.data), 'repack')
    lab.slots[0].invert = true
    check(pack(lab, inputs(back.doc, lab, restored.assets)).data[0] === 255, 're-edit')
    releaseDoc(back.doc)
    w.close(doc().id)
    return checks
  })
  expect(count).toBeGreaterThan(50)
  expect(errors).toEqual([])
})
