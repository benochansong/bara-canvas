import { expect, test } from '@playwright/test'
test('A–F · adjustment charts, scopes, original, masks, comparison and output', async ({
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
    const { defaults: make, kinds } = await load('engines/adjust/model')
    const { sCurve } = await load('engines/adjust/curves')
    const { builtins } = await load('engines/adjust/presets')
    const { sample, analyze } = await load('engines/adjust/input')
    const { composite } = await load('engines/render/compositor')
    const { addAdjustments, editAdjustment } = await load('services/adjustments')
    const { plan } = await load('core/layer/operations')
    const { previewDoc, fresh } = await load('workspace/adjust/session')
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

    const curve = make('curves')
    curve.channels[0] = sCurve()
    const ev = { ...make('exposure'), ev: 0.72 },
      v = { ...make('vibrance'), vibrance: 62, skin: 95 }
    const hue = make('hueSaturation')
    hue.bands[0].hue = 85
    const balance = make('colorBalance')
    balance.bands[2].red = 25
    balance.bands[0].blue = 35
    const levels = make('levels')
    levels.channels[0].black = 16
    levels.channels[0].white = 239
    const aj = (adjustment: object) => ({
      ...layerDefaults('Adj', width, height),
      type: 'adjustment',
      resourceId: null,
      adjustment,
      parameterVersion: 1,
      processingVersion: 1,
    })
    const row = () => tab().doc.layers.at(-1)
    const chart = async (name: string) =>
      source(name, () => {
        const bg = g.createLinearGradient(0, 0, width, 0)
        bg.addColorStop(0, '#0a192c')
        bg.addColorStop(0.5, '#e99963')
        bg.addColorStop(1, '#f5f2de')
        g.fillStyle = bg
        g.fillRect(0, 0, width, height)
        g.fillStyle = '#2163ad'
        g.fillRect(0, 0, width, 23)
      })
    const left = build(size, 0, (_: number, x: number, y: number, w: number, h: number) =>
      tile(x, y, w, h, (px: number) => (px < 120 ? 255 : 0)),
    )
    const save = async () => {
      const d = tab().doc,
        file = await serialize(d, tab().view, signal),
        back = await deserialize(file.file, signal)
      check(equal(bytes(d), bytes(back.doc)), 'roundtrip ' + d.layers.length)
      check(
        d.layers.filter((l: Row) => l.type === 'adjustment').length ===
          back.doc.layers.filter((l: Row) => l.type === 'adjustment').length,
        'editable',
      )
      releaseDoc(back.doc)
    }
    const out = async (kind: string) => {
      const file = await output(tab().doc, defaults(kind, 72), signal)
      const image = await createImageBitmap(file.blob)
      g.clearRect(0, 0, width, height)
      g.drawImage(image, 0, 0)
      image.close()
      const decoded = g.getImageData(0, 0, width, height).data,
        expected = bytes()
      let sum = 0,
        max = 0
      decoded.forEach((v, i) => {
        const dist = Math.abs(expected[i]! - v)
        sum += dist
        max = Math.max(max, dist)
      })
      const mean = sum / decoded.length
      check(kind === 'png' ? max === 0 : mean < 5, kind + ' ' + mean + ' ' + max)
      return { mean, max }
    }
    const a = await chart('Skin chart'),
      plain = doc(a),
      original = bytes(plain)
    w.add({ ...plain, marquee: { active: left, saved: [], revision: 1 } })
    for (const value of [ev, curve, v]) addAdjustments(tab(), [value])
    check(row().pasteMask && equal(original, bytes(plain)), 'A selection / source')
    const adjusted = bytes(),
      state = tab().stateId
    check(
      !equal(original, adjusted) && channel(adjusted, 188, 50, 1) === channel(original, 188, 50, 1),
      'A face mask',
    )
    const comparison = { ...fresh, id: row().id, initial: v, mode: 'ajBefore', scope: 'ajAll' }
    check(
      equal(original, bytes(previewDoc(tab().doc, comparison))) && state === tab().stateId,
      'A comparison',
    )
    const preview = previewDoc(tab().doc, {
      ...comparison,
      mode: 'ajAfter',
      draft: { layer: row(), value: make('vibrance') },
    })
    check(!equal(adjusted, bytes(preview)), 'A draft')
    await save()
    check(equal(adjusted, bytes()), 'A preview isolated')
    for (const kind of kinds) {
      const filter = aj(make(kind))
      bytes(doc(a, filter))
      check(equal(original, bytes(plain)), 'source ' + kind)
    }
    const blank = doc(aj(ev))
    check(!bytes(blank).some(Boolean) && !sample(blank, blank.activeLayerId, 1, 1, 3), 'empty')
    const empty = { ...plain, marquee: { active: build(size, 0), saved: [], revision: 1 } }
    const mask = attached(a, empty.marquee.active)
    check(equal(bytes(doc(a, { ...aj(ev), pasteMask: mask })), original), 'zero selection')
    const selected = await analyze(tab().doc, row().id, 'ajSel', true, signal)
    check(selected.count === 120 * height, 'weighted selection')
    w.close(tab().doc.id)
    const b = await chart('Facade'),
      color = aj(balance),
      sky = aj(hue),
      gate = { x: 25, y: 40, width: 180, height: 100 }
    color.vectorMask = createVector(color, path('Facade', [shape(gate)]))
    sky.vectorMask = createVector(sky, path('Sky', [shape({ x: 0, y: 0, width, height: 23 })]))
    const mapped = aj(builtins[16].items[0])
    mapped.opacity = 0.32
    w.add(doc(b, aj(levels), color, sky, mapped))
    const png = await out('png')
    await save()
    const dual = aj(make('invert'))
    dual.pasteMask = attached(dual, build(size, 128))
    dual.vectorMask = createVector(dual, path('Door', [shape(gate)]))
    dual.vectorMask.density = 0.5
    const blue = await source('Blue', '#204080'),
      both = bytes(doc(blue, dual))
    check(
      Math.abs(channel(both, 100, 80, 0) - 128) <= 1 && Math.abs(channel(both, 4, 80, 0) - 80) <= 1,
      'dual mask exact weight ' + [channel(both, 100, 80, 0), channel(both, 4, 80, 0)],
    )
    const isolated = group('Isolated'),
      inside = { ...aj(ev), parentId: isolated.id }
    check(equal(bytes(doc(blue, inside, isolated)), bytes(doc(blue))), 'isolated')
    check(
      equal(
        bytes(doc(blue, inside, { ...isolated, composition: 'passThrough' })),
        bytes(doc(blue, aj(ev))),
      ),
      'pass',
    )
    w.close(tab().doc.id)
    const bg = await source('Background', '#223355'),
      gear = await source('Gear', () => {
        g.fillStyle = '#ca421880'
        g.fillRect(45, 40, 150, 85)
      })
    const base = bytes(doc(bg, gear))
    w.add(doc(bg, gear))
    for (const value of [hue, curve, balance]) {
      addAdjustments(tab(), [value])
      clip(tab(), 'createClip')
    }
    const painted = bytes()
    check(!equal(base, painted) && channel(base, 5, 50, 0) === channel(painted, 5, 50, 0), 'C clip')
    const clipped = tab().doc.layers.slice(1)
    check(channel(bytes(doc(...clipped)), 88, 85) === 128, 'C half alpha')
    check(sample(tab().doc, clipped[1].id, 88, 85, 1)[0] > 190, 'C sampled raw input')
    await save()
    clip(tab(), 'releaseClip')
    check(!equal(bytes(), painted), 'C release')
    w.history('undo')
    check(equal(bytes(), painted), 'C undo')
    w.history('redo')
    const preset = builtins[29]
    addAdjustments(tab(), preset.items, preset.name, 'ajPreset')
    const copy = plan(tab().doc, [row().id], { kind: 'duplicateLayer' }).after.layers
    check(
      copy.at(-1).type === 'group' && copy.at(-2).adjustment !== copy.at(-6).adjustment,
      'C duplicate',
    )
    w.close(tab().doc.id)
    const gold = await chart('Metal')
    const selective = make('selectiveColor')
    selective.bands[1].yellow = 45
    const mixer = make('channelMixer')
    mixer.rows[0].green = 18
    const ring = group('Ring')
    ring.composition = 'passThrough'
    ring.vectorMask = createVector(
      ring,
      path('Metal', [
        shape({ x: 60, y: 20, width: 120, height: 120 }, true),
        shape({ x: 85, y: 45, width: 70, height: 70 }, true, 'subtract'),
      ]),
    )
    const rows = [curve, selective, mixer].map((v) => ({ ...aj(v), parentId: ring.id }))
    const product = doc(gold, ...rows, ring),
      before = bytes(doc(gold))
    const after = bytes(product)
    check(
      !equal(before, after) && channel(after, 121, 80, 0) === channel(before, 121, 80, 0),
      'D ring',
    )
    for (const zoom of [0.125, 0.25, 0.5, 1, 2, 4, 8, 16]) {
      const surface1 = surface(96, 64)
      surface1.translate(48, 32)
      surface1.scale(zoom, zoom)
      surface1.translate(-60, -80)
      composite(surface1, product)
      const pixels = surface1.getImageData(0, 0, 96, 64).data
      check(
        pixels.some((v: number, i: number) => i % 4 === 3 && v === 255) &&
          !surface1.isContextLost(),
        'D zoom ' + zoom,
      )
      surface1.canvas.width = 0
    }
    w.add(doc(gold, ...[ev, curve, balance, mapped.adjustment, make('photoFilter')].map(aj)))
    addAdjustments(tab(), preset.items, preset.name, 'ajPreset')
    const film = bytes()
    check(
      equal(before, bytes(previewDoc(tab().doc, { ...comparison, id: tab().doc.activeLayerId }))),
      'E original',
    )
    check(!equal(before, film), 'E preset')
    await out('png')
    const jpeg = await out('jpeg')
    await save()
    w.close(tab().doc.id)
    const f = await chart('Noir'),
      noir = make('blackWhite')
    noir.weights[0] = 30
    const sepia = { ...make('photoFilter'), color: '#9b632e' }
    w.add(
      doc(
        f,
        ...[noir, curve, sepia].map((value) => {
          const l = aj(value)
          l.pasteMask = attached(l, left)
          return l
        }),
      ),
    )
    check(
      channel(bytes(), 190, 14, 0) === channel(bytes(doc(f)), 190, 14, 0),
      'F color restoration',
    )
    await save()
    editAdjustment(tab(), row(), { ...sepia, density: 78 })
    await save()
    w.close(tab().doc.id)
    g.canvas.width = 0
    return { checks, png, jpeg }
  })
  console.log('ADJUST_SCENES', JSON.stringify(result))
  expect(result.checks).toBeGreaterThan(45)
  expect(errors).toEqual([])
})
