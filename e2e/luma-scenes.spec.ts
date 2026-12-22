import { test, expect } from '@playwright/test'
test('A–G · tonal corrections, editable exposure blend and dynamic history', async ({ page }) => {
  test.setTimeout(180000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const checks = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace, current } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      t = () => current(useWorkspace.getState()),
      d = () => t().doc
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources')
    const { publish } = await load('services/smart'),
      { createVector, path, shape } = await load('engines/vector/model')
    const { raw, rendered, latest, resolve, layer, write } = await load('services/channels'),
      l = () => layer(d())
    const { solid } = await load('engines/channels/model'),
      { at } = await load('engines/selection/mask')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { defaults } = await load('engines/luma/model'),
      { generate } = await load('engines/luma/engine'),
      { blend, baseline, align, warp, identity } = await load('engines/luma/exposure')
    const { safe, checkGraph } = await load('engines/luma/dependencies')
    const { recipe, save, select, assign, input, freeze, local, group, readGroup, blendGroup } =
      await load('services/luma')
    const { addAdjustments, editAdjustment } = await load('services/adjustments'),
      { defaults: adjust } = await load('engines/adjust/model')
    const { png, decode } = await load('engines/channels/png')
    const { signal } = new AbortController()
    const width = 144,
      height = 96,
      s = { width, height }
    let checks = 0
    function check(v: unknown, why: string) {
      if (!v) throw Error(why)
      checks++
    }
    const equal = (a: Uint8Array, b: Uint8Array) =>
      a.length === b.length && a.every((v, i) => v === b[i])
    const pattern = (fn: (x: number, y: number) => number[]) => {
      const data = new Uint8Array(width * height * 4)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) data.set(fn(x, y), (x + y * width) * 4)
      return { ...s, data }
    }
    type Image = ReturnType<typeof pattern>
    const gray = (n: number) => [n, n, n, 255]
    const px = (im: Image, x = 0, y = 0, k = 0) => im.data[(x + y * width) * 4 + k]!
    async function open(name: string, p: Image) {
      const id = resources.add(
        await createImageBitmap(new ImageData(new Uint8ClampedArray(p.data), width, height)),
      )
      w.add(createDocument({ ...s, name, background: 'transparent' }, id))
    }
    const round = async () => {
      const f = await serialize(d(), t().view, signal),
        back = await deserialize(f.file, signal)
      check(equal(rendered(back.doc).data, rendered(d()).data), 'round trip ' + d().name)
      return back.doc
    }
    const change = (patch: object) =>
      publish(t(), 'luMask', {
        ...d(),
        layers: d().layers.map((r: { id: string }) => (r.id === l().id ? { ...r, ...patch } : r)),
      })
    const curves = adjust('curves')
    curves.channels[0] = [
      { x: 0, y: 0 },
      { x: 160, y: 93 },
      { x: 255, y: 255 },
    ]
    const sky = pattern((_x, y) => (y < 48 ? [165, 196, 220, 255] : gray(72)))
    await open('A', sky)
    const h3 = { ...defaults(), level: 3, spatial: 'selection' }
    const region = generate(
      pattern((_x, y) => gray(y < 48 ? 255 : 0)),
      defaults(),
    )
    select(t(), region, 'replace', 'none')
    const m = generate(input(d(), 'merged'), h3, resolve(d(), 'selection')),
      r = recipe(t(), h3, 'merged', false)
    check(at(m, 0, 0) > 90 && at(m, 0, 60) === 0, '57 region')
    const stale = t()
    save(t(), [{ name: 'Sky H3', binding: r, pixels: m }])
    check(d().channels.items[0].pixels.sum === m.sum, '58 alpha')
    let blocked = false
    try {
      latest(stale)
    } catch {
      blocked = true
    }
    check(blocked, '78 stale')
    const base = l().id
    await write(
      t(),
      l(),
      pattern(() => gray(90)),
    )
    check(d().channels.items[0].pixels.sum === m.sum, '52 static')
    w.history('undo')
    addAdjustments(t(), [curves], undefined, 'luStudio', { pixels: m, binding: r })
    check(px(rendered(d())) < 165 && px(rendered(d()), 0, 60) === 72, '60 sky')
    check(equal(raw(d(), layer(d(), base)).data, sky.data), '80 source')
    releaseDoc(await round())
    w.close(d().id)
    const facade = pattern((_x, y) => gray(y < 20 ? 255 : 64))
    await open('B', facade)
    change({
      vectorMask: createVector(l(), path('Wall', [shape({ x: 0, y: 0, width: 80, height })])),
    })
    const b = {
      ...defaults(),
      type: 'shadows',
      level: 2,
      protectHigh: 1,
      spatial: 'vector:' + l().id,
    }
    const wall = generate(facade, b, resolve(d(), b.spatial))
    check(at(wall, 44, 40) > 100 && !at(wall, 96, 50) && !at(wall, 44, 5), 'B vector')
    change({ vectorMask: undefined })
    const ev = { ...adjust('exposure'), ev: 1 }
    addAdjustments(t(), [ev], undefined, 'luStudio', {
      pixels: wall,
      binding: recipe(t(), b, 'merged', false),
    })
    const bright = rendered(d())
    check(px(bright, 40, 40) > 64 && px(bright, 85, 40) === 64 && px(bright, 40, 5) === 255, 'B EV')
    w.close(d().id)
    const face = pattern((x) => (x < 45 ? gray(23) : [184 + (x % 6), 129, 114, 255]))
    await open('C', face)
    const skin = { ...defaults(), type: 'midtones', level: 2, color: 'similarity', tint: '#b88172' }
    const q = generate(face, skin),
      bind = recipe(t(), skin, 'merged', false)
    assign(t(), q, bind, 'filter', -1, 'surfaceBlur', 'replace')
    check(l().filterStack.filters[0].mask.pixels.sum === q.sum && at(q, 0, 0) === 0, '61 filter')
    const balance = adjust('colorBalance')
    balance.bands[1].red = 52
    addAdjustments(t(), [balance], undefined, 'luStudio', { pixels: q, binding: bind })
    check(px(rendered(d())) === 23 && px(rendered(d()), 64) > 190, 'C balance')
    releaseDoc(await round())
    w.close(d().id)
    const ring = pattern((x) => (x > 72 ? [248, 229, 206, 255] : [25, 122, 111, 255]))
    await open('D', ring)
    const h5 = { ...defaults(), level: 5 },
      metal = generate(ring, h5)
    const sat = adjust('hueSaturation')
    sat.bands[0].saturation = -52
    addAdjustments(t(), [curves, sat], 'Metal', 'luStudio', {
      pixels: metal,
      binding: recipe(t(), h5, 'merged', false),
    })
    check(at(metal, 100, 0) > at(metal, 10, 0) * 20 && px(rendered(d()), 100) < 248, 'D metal')
    w.close(d().id)
    const actor = pattern((x) => (x > 20 ? [182, 140, 115, 255] : [0, 0, 0, 0]))
    await open('E', actor)
    const h2 = { ...defaults(), level: 2 },
      matte = generate(actor, h2),
      ab = recipe(t(), h2, 'merged', false)
    assign(t(), matte, ab, 'layer', -1, 'surfaceBlur', 'replace')
    check(l().pasteMask.pixels.sum === matte.sum, '59 attach')
    w.history('undo')
    check(!l().pasteMask, '74 undo')
    w.history('redo')
    check(l().pasteMask.pixels.sum === matte.sum, '74 redo')
    w.history('undo')
    assign(t(), matte, ab, 'stack', -1, 'glowingEdges', 'replace')
    addAdjustments(t(), [balance], undefined, 'luStudio', { pixels: matte, binding: ab })
    change({ blendMode: 'screen' })
    const screen = rendered(d())
    change({ blendMode: 'softLight' })
    const soft = decode(png(rendered(d())))
    check(
      !equal(screen.data, soft.data) && !px(soft, 0, 0, 3) && px(soft, 60, 0, 3) > 0,
      'E transparent',
    )
    w.close(d().id)

    const chart = pattern((x, y) =>
      gray(Math.round(128 + 89 * Math.sin(x * 0.18) + 28 * Math.cos(y * 0.32) + (x % 8))),
    )
    await open('F', chart)
    const images = [
      warp(
        pattern((x, y) => gray(px(chart, x, y) >> 1)),
        { ...identity(), x: 4, y: 2 },
      ),
      chart,
      pattern((x, y) => gray(Math.min(255, px(chart, x, y) + 60))),
    ]
    const v = baseline(),
      a = align(chart, images[0])
    check(a.x === -4 && a.y === -2 && a.reliable, 'F align')
    v.moves[0] = { ...identity(), x: a.x, y: a.y }
    v.feather = 1
    const out = blend(images, v)
    check(px(out, 9) < px(chart, 9) && px(out, 26, 10) > px(chart, 26, 10), 'F weights')
    await group(t(), images, out, v, undefined, false, signal)
    check(equal(rendered(d()).data, out.data), 'F composite')
    const restored = await round(),
      g = blendGroup(restored),
      saved = readGroup(restored, g)
    check(equal(blend(saved.images, g.value, saved.protect).data, out.data), 'F recipe')
    releaseDoc(restored)
    const next = { ...v, normal: 2 },
      after = blend(images, next)
    await group(t(), images, after, next, undefined, true, signal)
    check(equal(rendered(d()).data, after.data) && d().layers.length === 7, 'F re-edit')
    w.history('undo')
    check(equal(rendered(d()).data, out.data), 'F history')
    w.close(d().id)
    await open(
      'G',
      pattern(() => gray(108)),
    )
    const source = l()
    for (const tool of ['rtDodge', 'rtBurn']) {
      local(t(), solid(s, 255), recipe(t(), defaults(), 'merged', false), tool, 36)
      const x = px(rendered(d()))
      check(tool === 'rtDodge' ? x > 108 : x < 108, '64,65 ' + tool + ' ' + x)
      releaseDoc(await round())
      w.history('undo')
    }
    const first = addAdjustments(t(), [adjust('exposure')])
    const live = recipe(t(), h2, 'below', true)
    addAdjustments(t(), [curves], undefined, 'luStudio', {
      pixels: generate(input(d(), 'merged'), h2),
      binding: live,
    })
    const value = () => at(l().pasteMask.pixels, 0, 0),
      old = value()
    check(!safe(d().layers, l(), { ...live, source: 'raw:' + l().id }), '54 self')
    const bad = {
      ...source,
      pasteMask: { ...l().pasteMask, luminosity: { ...live, source: 'layer:' + l().id } },
    }
    blocked = false
    try {
      checkGraph([bad, l()])
    } catch {
      blocked = true
    }
    check(blocked, '55 cycle')
    editAdjustment(t(), first, ev)
    const changed = value()
    check(changed > old, '53 dynamic')
    w.history('undo')
    check(value() === old, '73 undo')
    w.history('redo')
    check(value() === changed, '73 redo')
    const loaded = await round()
    check(layer(loaded).pasteMask.luminosity.mode === 'dynamic', '75 persisted')
    releaseDoc(loaded)
    freeze(t(), 'layer', -1)
    editAdjustment(t(), layer(d(), first.id), adjust('exposure'))
    check(value() === changed && l().pasteMask.luminosity.mode === 'static', '56 freeze')
    w.history('undo')
    w.history('undo')
    check(l().pasteMask.luminosity.mode === 'dynamic', 'undo freeze')
    w.history('redo')
    w.history('redo')
    check(value() === changed, 'redo freeze')
    return checks
  })
  expect(checks).toBeGreaterThanOrEqual(30)
  expect(errors).toEqual([])
})
