import { test, expect } from '@playwright/test'
test('A–H · registration, placement, focus, fusion, studio effects and native group revision', async ({
  page,
}) => {
  test.setTimeout(240000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      fixture = '/e2e/composite-fixture.ts'
    const { chart, pixels, gray, draft, px } = await import(fixture)
    const { useWorkspace, current } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      t = () => current(useWorkspace.getState()),
      d = () => t().doc
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources'),
      { releaseDoc } = await load('engines/file/importer')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { raw, layer, rendered, latest, key } = await load('services/channels')
    const { run } = await load('engines/composite/jobs'),
      { compose } = await load('engines/composite/render')
    const { replace } = await load('engines/composite/model'),
      { homography, rect, project, pt } = await load('engines/transform/matrix')
    const { commitComposite, session, read, pin } = await load('services/composite'),
      { addAdjustments } = await load('services/adjustments')
    const { solid } = await load('engines/channels/model'),
      { decode, png } = await load('engines/channels/png')
    const { stroke, ink } = await load('engines/channels/edit')
    const { signal } = new AbortController(),
      progress = () => {}
    let count = 0
    const assert = (value: unknown, why: string) => {
      if (!value) throw Error(why)
      count++
    }
    const equal = (a: Uint8Array, b: Uint8Array) =>
      a.length === b.length && a.every((x, i) => x === b[i])
    const world = chart(144, 100),
      image = (fn: (x: number, y: number) => number[]) => pixels(144, 100, fn)
    const subject = image((x, y) =>
      x > 40 && x < 90 && y > 18 && y < 70 ? [160, 90, 52, 255] : [0, 0, 0, 0],
    )
    const id = resources.add(
      await createImageBitmap(new ImageData(new Uint8ClampedArray(world.data), 144, 100)),
    )
    w.add(
      createDocument(
        { name: 'Studio', width: 144, height: 100, background: 'transparent', color: '' },
        id,
      ),
    )
    const original = t(),
      source = layer(d())
    async function roundtrip() {
      const file = await serialize(d(), t().view, signal),
        back = (await deserialize(file.file, signal)).doc
      const saved = read(back, session(back)),
        out = compose(saved)
      const row = session(back).rows.find(
        (r: { metadata: Record<string, string> }) => r.metadata.cpPart === 'output',
      )
      const rawBytes = raw(back, row).data
      assert(
        out.image.data.length === rawBytes.length &&
          out.image.data.every((x: number, i: number) => Math.abs(x - rawBytes[i]) <= 1),
        'round trip output',
      )
      assert(equal(raw(back, layer(back, source.id)).data, world.data), 'round trip input')
      releaseDoc(back)
      return saved
    }
    const a = draft(
      [2, 0, 4, 1, 3].map((i) => chart(144, 100, 32 * i)),
      { mode: 'panorama', projection: 'cylindrical', crop: true, match: 'luminance' },
    )
    const reg = await run('A', 'register', { ...a, reference: '' }, signal, progress)
    a.reference = reg.reference
    reg.sources.forEach((s: object, i: number) => (a.items[i].s = s))
    const panorama = await run('A', 'compose', a, signal, progress)
    assert(
      panorama.image.width > 150 &&
        reg.sources.every((s: { confidence: number }) => s.confidence > 0.35),
      'A nonsequential',
    )
    assert(equal(decode(png(panorama.image)).data, panorama.image.data), 'A PNG')
    await commitComposite(t(), a, panorama, 'group', signal)
    await roundtrip()
    w.history('undo')
    const b = draft([world, chart(90, 68)], {
      mode: 'manual',
      fit: false,
      match: 'statistics',
      light: 0.2,
      gradient: 0.25,
      cast: 0.4,
      grain: 1,
      texture: 0.4,
    })
    const logo = b.items[1],
      quad = [pt(12, 16), pt(123, 15), pt(120, 89), pt(20, 80)]
    logo.s.matrix = homography(rect(logo.image), quad)
    b.items[1] = replace(logo, chart(54, 78, 28), 'Brand')
    const corner = project(b.items[1].s.matrix, pt(54, 78))
    assert(Math.abs(corner.x - 120) < 1e-6 && Math.abs(corner.y - 89) < 1e-6, 'B pin')
    await pin(t(), b.items[1], signal)
    assert(!!layer(d()).smart && !!layer(d()).projection, 'B smart')
    w.history('undo')
    const bill = compose(b)
    assert(!equal(bill.image.data, world.data), 'B light')
    const c = draft(
      Array.from({ length: 5 }, (_, k) =>
        image((x, y) =>
          Math.floor(x / 29) === k || y < 32
            ? [px(world, x, y), px(world, x, y, 1), px(world, x, y, 2), 255]
            : gray(123),
        ),
      ),
      { mode: 'focusStack' },
    )
    const focus = await run('C', 'register', c, signal, progress)
    assert(focus.sources.length === 5, 'C align')
    c.items[2].mask = stroke(solid(world, 128), [{ x: 68, y: 55, pressure: 1 }], ink)
    await commitComposite(t(), c, compose(c), 'group', signal)
    const back = await roundtrip()
    assert(back.items[2].mask.sum === c.items[2].mask.sum, 'C brush')
    const updated = { ...back, options: { ...back.options, sensitivity: 5 } }
    await commitComposite(t(), updated, compose(updated), 'update', signal)
    assert(session(d()).v.revision === 2, 'C edit')
    const stored = session(d())
    let missing = false
    try {
      read(d(), { ...stored, rows: stored.rows.slice(1) })
    } catch {
      missing = true
    }
    assert(missing, '85 missing')
    w.history('undo')
    w.history('undo')
    const interior = draft(
      [
        world,
        ...[0.6, 1.35].map((k) =>
          image((x, y) => [0, 1, 2].map((c) => Math.min(255, px(world, x, y, c) * k)).concat(255)),
        ),
      ],
      { mode: 'exposureFusion', ghost: 0.8 },
    )
    const aligned = await run('D', 'register', interior, signal, progress)
    assert(
      aligned.sources.filter((s: { confidence: number }) => s.confidence > 0.35).length >= 2,
      'D registration',
    )
    interior.items[1].mask = stroke(solid(world, 128), [{ x: 78, y: 25, pressure: 1 }], ink)
    const fused = compose(interior).image
    assert(Math.abs(px(fused, 78, 25) - px(interior.items[1].image, 78, 25)) <= 1, 'D interior')
    const poster = draft([world, subject], {
      mode: 'manual',
      rim: 0.4,
      contact: 0.5,
      feather: 2,
      match: 'statistics',
      light: 0.25,
      grain: 2,
    })
    await commitComposite(t(), poster, compose(poster), 'layer', signal)
    addAdjustments(t(), [{ kind: 'exposure', ev: 0.4, offset: 0, gamma: 1 }])
    assert(!equal(rendered(d()).data, world.data), 'E poster')
    w.history('undo')
    w.history('undo')
    const product = draft([world, subject], {
      mode: 'manual',
      temp: 0.22,
      reflect: 0.45,
      reach: 0.7,
      contact: 0.4,
      rough: 2,
      matte: 'defringe',
    })
    const p = compose(product)
    await commitComposite(t(), product, p, 'group', signal)
    await roundtrip()
    w.history('undo')
    const copy = draft([world, subject], {
      mode: 'seamlessClone',
      clone: 'mixed',
      iterations: 500,
      colorKeep: 0.1,
    })
    const normal = compose({ ...copy, options: { ...copy.options, clone: 'alpha' } })
    const gradient = compose(copy)
    assert(gradient.residual < 0.1 && !equal(gradient.image.data, normal.image.data), 'G gradient')
    await commitComposite(t(), copy, gradient, 'group', signal)
    w.history('undo')
    assert(equal(raw(d(), source).data, world.data), '81 undo')
    w.history('redo')
    assert(!!session(d()), '81 redo')
    w.history('undo')
    const haze = draft([world, subject, subject], {
      mode: 'manual',
      depthBlur: 3,
      haze: 0.5,
      reduction: 0.4,
      focus: 0.1,
    })
    haze.depth = stroke(solid(world, 255), [{ x: 78, y: 25, pressure: 1 }], { ...ink, value: 0 })
    await commitComposite(t(), haze, compose(haze), 'group', signal)
    const h = await roundtrip()
    assert(h.depth.sum === haze.depth.sum, 'H depth')
    let stale = false
    try {
      latest(original)
    } catch {
      stale = true
    }
    assert(stale, '87 stale')
    const cancel = new AbortController(),
      abort = run(key(t()), 'compose', haze, cancel.signal, progress).then(
        () => false,
        (e: Error) => e.name === 'AbortError',
      )
    cancel.abort()
    assert(await abort, '86 cancel')
    assert(equal(raw(d(), source).data, world.data), '82 original')
    return {
      count,
      panorama: [panorama.image.width, panorama.image.height],
      confidence: reg.sources.map((s: { confidence: number }) => s.confidence),
      residual: gradient.residual,
    }
  })
  console.log('STUDIO', JSON.stringify(result))
  expect(result.count).toBeGreaterThanOrEqual(24)
  expect(errors).toEqual([])
})
