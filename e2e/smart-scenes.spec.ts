import { expect, test } from '@playwright/test'
test('A–F · smart filter stacks · independent masks, motion, gallery worker, clipping and archives', async ({
  page,
}) => {
  test.setTimeout(120000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { useWorkspace, current } = await load('stores/workspace'),
      { clip } = await load('services/relationships')
    const { resources } = await load('services/resources'),
      { releaseDoc } = await load('engines/file/importer')
    const { surface } = await load('engines/blend/renderer'),
      { render, output } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry')
    const { defaults: make } = await load('engines/adjust/model')
    const { sCurve } = await load('engines/adjust/curves')
    const { builtins, instantiate } = await load('engines/filters/presets')
    const { create, parameters, copyStack, change, order, empty } =
      await load('engines/filters/model')
    const { composite } = await load('engines/render/compositor')
    const { applyStack, commit } = await load('services/filters')
    const { addAdjustments } = await load('services/adjustments')
    const { createVector, path, shape } = await load('engines/vector/model'),
      { attached } = await load('engines/clipboard/mask'),
      { build, tile } = await load('engines/selection/mask')
    const { serialize, deserialize } = await load('engines/file/project/io')
    const { signal } = new AbortController(),
      w = useWorkspace.getState(),
      tab = () => current(useWorkspace.getState())
    const width = 240,
      height = 160,
      size = { width, height }
    const g = surface(width, height) as CanvasRenderingContext2D
    async function source(name: string, paint: string | (() => void)) {
      g.clearRect(0, 0, width, height)
      if (typeof paint === 'string') {
        g.fillStyle = paint
        g.fillRect(0, 0, width, height)
      } else {
        g.save()
        paint()
        g.restore()
      }
      return {
        ...layerDefaults(name, width, height),
        type: 'image',
        resourceId: resources.add(await createImageBitmap(g.canvas)),
      }
    }
    type Row = Awaited<ReturnType<typeof source>>
    const group = (name: string) => ({
      ...layerDefaults(name, width, height),
      type: 'group',
      resourceId: null,
      composition: 'isolated',
    })
    function doc(...rows: Row[]) {
      return {
        ...createDocument({ ...size, name: 'Studio', background: 'transparent' }),
        layers: rows,
        activeLayerId: rows.at(-1).id,
      }
    }
    function bytes(d = tab().doc) {
      const out = render(d)
      const a = out.getImageData(0, 0, width, height).data as Uint8ClampedArray
      out.canvas.width = 0
      return a
    }
    const channel = (a: Uint8ClampedArray, x: number, y: number, k = 3) =>
      a[(y * width + x) * 4 + k]!
    const equal = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.every((v, i) => v === b[i])
    let checks = 0
    const check = (ok: unknown, label: string) => {
      checks++
      if (!ok) throw Error(label)
    }

    const createNode = (type: string, extra = {}) => ({
      ...create(type),
      parameters: parameters.parse({ type, ...extra }),
    })
    const s = (...filters: Row[]) => ({ ...empty(), filters })
    const last = () => tab().doc.layers.at(-1)
    const leave = () => w.close(tab().doc.id)
    const chart = (name: string) =>
      source(name, () => {
        const ramp = g.createLinearGradient(0, 0, width, height)
        ramp.addColorStop(0, '#ff9832')
        ramp.addColorStop(1, '#253da9')
        g.fillStyle = ramp
        g.fillRect(0, 0, width, height)
        g.fillStyle = '#f1e98c'
        for (let x = 4; x < width; x += 18)
          for (let y = 2; y < height; y += 20) g.fillRect(x, y, 9, 12)
        g.fillStyle = '#334482'
        g.beginPath()
        g.arc(130, 80, 40, 0, 7)
        g.fill()
      })
    const roundtrip = async () => {
      const file = await serialize(tab().doc, tab().view, signal),
        back = await deserialize(file.file, signal)
      check(equal(bytes(), bytes(back.doc)), 'restored pixels')
      check(!!back.doc.layers.find((r: Row) => r.filterStack), 'editable stack')
      releaseDoc(back.doc)
      return file.file.size
    }
    const skin = await chart('A · complexion')
    const plane = (eyes: boolean) =>
      build(size, 0, (_: number, x: number, y: number, w: number, h: number) =>
        tile(x, y, w, h, (u: number, v: number) =>
          u < 130 && (v > 52 && v < 74) === eyes ? 255 : 0,
        ),
      )
    const a = s(
      { ...createNode('surfaceBlur'), mask: attached(skin, plane(false)) },
      { ...createNode('unsharpMask'), mask: attached(skin, plane(true)) },
    )
    w.add(doc(skin))
    const original = bytes()
    await applyStack(tab(), last(), a, signal)
    const smooth = bytes()
    check(!equal(smooth, original) && equal(original, bytes(doc(skin))), 'A original')
    check(channel(smooth, 198, 53, 0) === channel(original, 198, 53, 0), 'A masked')
    const file = await roundtrip()
    commit(tab(), last(), change(a, 0, { opacity: 25 }))
    check(!equal(bytes(), smooth), 'A edit')
    const ctrl = new AbortController(),
      pending = applyStack(tab(), last(), change(a, 0, { opacity: 35 }), ctrl.signal)
    ctrl.abort()
    check(
      await pending.then(
        () => false,
        (e: Error) => e.name === 'AbortError',
      ),
      'cancel',
    )
    const stale = applyStack(tab(), last(), change(a, 0, { opacity: 40 }), signal)
    w.history('undo')
    check(
      (await stale.then(
        () => false,
        () => true,
      )) && equal(bytes(), smooth),
      'discard stale',
    )
    w.history('redo')
    leave()
    const car = await chart('B · wheels')
    const v = createVector(car, path('Body', [shape({ x: 44, y: 22, width: 148, height: 84 })]))
    const mask = attached(car, build(size, 180))
    const stack = {
      ...s(
        createNode('motionBlur', { angle: 12, distance: 27 }),
        createNode('radialBlur', { centerX: 33, centerY: 79, amount: 16 }),
      ),
      mask,
      vector: { ...v, inverted: true },
    }
    w.add(doc(car))
    const before = bytes()
    await applyStack(tab(), last(), stack, signal)
    check(
      channel(bytes(), 85, 54, 1) === channel(before, 85, 54, 1) && !equal(before, bytes()),
      'B vector',
    )
    await roundtrip()
    const moved = change(stack, 1, {
      parameters: createNode('radialBlur', { centerX: 72, centerY: 83 }).parameters,
    })
    const carResult = bytes()
    commit(tab(), last(), moved)
    check(!equal(bytes(), carResult), 'B moved wheel')
    leave()
    const facade = await chart('C · windows')
    w.add(doc(facade))
    commit(
      tab(),
      facade,
      s(createNode('noiseReduction'), createNode('unsharpMask'), {
        ...createNode('highPass'),
        blendMode: 'overlay',
      }),
    )
    addAdjustments(tab(), [{ ...make('exposure'), ev: 0.3 }])
    const layers = tab().doc.layers.map((r: Row) =>
      r.resourceId
        ? { ...r, transform: [16, 0, 0, 13.5, 0, 0] }
        : { ...r, width: 3840, height: 2160 },
    )
    const large = { ...tab().doc, layers, width: 3840, height: 2160 }
    const png = await output(large, defaults('png', 72), signal),
      bitmap = await createImageBitmap(png.blob)
    check(bitmap.width === 3840 && bitmap.height === 2160, 'C 4K export')
    const proof = render(large)
    g.drawImage(bitmap, -1280, -1024)
    check(
      equal(
        g.getImageData(0, 0, width, height).data,
        proof.getImageData(1280, 1024, width, height).data,
      ),
      'C pixels',
    )
    proof.canvas.width = 0
    bitmap.close()
    leave()
    const bg = await chart('D · background'),
      hero = await source('Hero', () => {
        g.fillStyle = '#fb8624'
        g.fillRect(45, 35, 150, 90)
        g.fillStyle = '#00f'
        g.fillRect(93, 25, 52, 35)
      })
    const top = s(createNode('sharpen'), {
      ...createNode('glowingEdges'),
      blendMode: 'screen',
      opacity: 78,
    })
    w.add(
      doc(
        { ...bg, filterStack: s(createNode('lensBlur', { shape: 'hexagon', depth: 'depthMap' })) },
        hero,
      ),
    )
    const depth = attached(bg, plane(true))
    const background = {
      ...bg,
      filterStack: s({
        ...createNode('lensBlur', { shape: 'hexagon', depth: 'depthMap' }),
        depthMap: depth,
      }),
    }
    const copy = copyStack(top)
    check(copy.id !== top.id && copy.filters[1].id !== top.filters[1].id, 'D independent')
    commit(tab(), last(), top)
    const texture = bytes()
    check(channel(texture, 22, 18) === 255, 'D backdrop')
    const clipped = { ...hero, id: crypto.randomUUID(), filterStack: copy }
    check(!equal(bytes(doc(background, clipped)), bytes(doc(background, hero))), 'D paste')
    clip(tab(), 'createClip')
    await roundtrip()
    leave()
    const metal = await chart('E · ring'),
      ring = s(
        createNode('dustScratches'),
        { ...createNode('highPass'), mask: attached(metal, plane(false)), blendMode: 'overlay' },
        {
          ...createNode('smartSharpen', { remove: 'lensBlur' }),
          mask: attached(metal, plane(true)),
        },
        createNode('gaussianBlur'),
      )
    const inside = group('Metal')
    inside.filterStack = ring
    const project = doc({ ...metal, parentId: inside.id }, inside)
    w.add(project)
    check(!equal(bytes(), bytes(doc(metal))), 'E isolated group')
    await roundtrip()
    for (const z of [0.125, 0.25, 0.5, 1, 2, 4, 8, 16]) {
      const ctx = surface(90, 70)
      ctx.translate(45, 35)
      ctx.scale(z, z)
      ctx.translate(-120, -80)
      composite(ctx, project)
      check(ctx.getImageData(45, 35, 1, 1).data[3] === 255 && !ctx.isContextLost(), 'E zoom ' + z)
      ctx.canvas.width = 0
    }
    leave()
    const poster = await chart('F · night')
    w.add(doc(poster))
    const film = s(createNode('addNoise', { seed: 908, amount: 20 }), ...instantiate(builtins[10]))
    commit(tab(), poster, film)
    const base = bytes()
    commit(tab(), last(), order(film, 0, 2))
    check(!equal(base, bytes()), 'F order')
    commit(tab(), last(), { ...film, enabled: false })
    check(equal(bytes(doc(poster)), bytes()), 'F disable')
    w.history('undo')
    const curve = make('curves')
    curve.channels[0] = sCurve()
    addAdjustments(tab(), [curve, make('gradientMap')], 'Cinematic')
    await roundtrip()
    const image = await output(tab().doc, defaults('png', 72), signal)
    const result = await createImageBitmap(image.blob)
    g.drawImage(result, 0, 0)
    result.close()
    check(equal(bytes(), g.getImageData(0, 0, width, height).data), 'F export')
    leave()
    g.canvas.width = 0
    return { checks, file, png: png.blob.size }
  })
  console.log('SMART_SCENES', JSON.stringify(result))
  expect(result.checks).toBeGreaterThan(30)
  expect(errors).toEqual([])
})
