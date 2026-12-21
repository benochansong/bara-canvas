import { expect, test } from '@playwright/test'
test('A–F · raster lettering, silhouette, facade, icon, product and nested group project', async ({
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
    const { useWorkspace, current, displayDoc } = await load('stores/workspace'),
      { clip, stackAction, previewChain } = await load('services/relationships')
    const { resources } = await load('services/resources'),
      { releaseDoc } = await load('engines/file/importer')
    const { surface } = await load('engines/blend/renderer'),
      { render, output } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry')
    const { clipTransform, apply, cancel, move, change, preview } = await load(
      'engines/transform/session',
    )
    const { applyMatrix } = await load('engines/transform/selection'),
      { translate, around, rotate, mul } = await load('engines/transform/matrix')
    const { Command } = await load('core/commands/layers')
    const { makeStyle, makeFx } = await load('engines/styles/model')
    const { createVector, path, shape } = await load('engines/vector/model'),
      { attached } = await load('engines/clipboard/mask'),
      { build } = await load('engines/selection/mask')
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
    const add = (...layers: Row[]) => {
      w.add(doc(...layers))
      clip(
        tab(),
        'createClip',
        layers.slice(1).map((l) => l.id),
      )
    }
    const close = () => w.close(tab().doc.id)
    const text = (str: string) =>
      source('Raster type', () => {
        g.font = 'bold 28px sans-serif'
        g.textAlign = 'center'
        g.fillStyle = 'white'
        g.fillText(str, 120, 90)
      })
    const lettering = await text('BARA CANVAS')
    const sky = await source('Horizon', () => {
      const grad = g.createLinearGradient(0, 45, 0, 110)
      grad.addColorStop(0, '#2f66fe')
      grad.addColorStop(1, '#ff9c5d')
      g.fillStyle = grad
      g.fillRect(0, 0, width, height)
      g.fillStyle = '#404187'
      g.fill(new Path2D('M0 120 L60 71 L120 99 L170 68 L240 116 V160 H0 Z'))
    })
    add(lettering, sky)
    const glyph = bytes(doc(lettering)),
      flat = bytes()
    check(
      glyph.every((v, i) => i % 4 !== 3 || v === flat[i]),
      'A glyph coverage',
    )
    const saved = tab().stateId
    for (const mode of [
      'cxOverlay',
      'cxCompare',
      'alphaPreview',
      'originalContent',
      'clippedResult',
      'fullChain',
    ]) {
      previewChain(tab(), mode)
      const film = bytes(displayDoc(tab()))
      if (['cxOverlay', 'cxCompare', 'originalContent'].includes(mode))
        check(!equal(film, flat), 'preview ' + mode)
      check(tab().stateId === saved && equal(flat, bytes()), 'preview is temporary')
    }
    previewChain(tab())
    clipTransform(tab())
    change({ active: { ...preview(move().active, translate(4, 7), 'moveLayer'), outside: true } })
    check(tab().stateId === saved, 'no preview history')
    cancel()
    check(equal(flat, bytes()), 'cancel')
    clipTransform(tab())
    clipTransform(tab(), 'cxFill')
    apply(preview(move().active, translate(1, 1), 'moveLayer'))
    check(tab().doc.layers[0] === lettering, 'independent edit')
    const png = await output(tab().doc, defaults('png', 72), signal)
    const bitmap = await createImageBitmap(png.blob)
    g.clearRect(0, 0, width, height)
    g.drawImage(bitmap, 0, 0)
    bitmap.close()
    const decoded = g.getImageData(0, 0, width, height).data
    check(
      bytes().every((v, i) => i % 4 !== 3 || v === decoded[i]),
      'PNG alpha',
    )
    close()
    const hero = await source('Character', () => {
      g.fillStyle = '#638bf0'
      g.fill(
        new Path2D(
          'M54 145 Q55 105 98 91 L88 73 L86 23 L110 32 L151 20 L158 65 L140 94 Q185 104 187 145 Z',
        ),
      )
    })
    const tint = await source('Color', '#2460c1'),
      shade = { ...(await source('Shade', '#47457f')), blendMode: 'multiply', opacity: 0.5 }
    const light = { ...(await source('Rim', '#7bd3ff')), blendMode: 'screen', opacity: 0.4 }
    const texture = {
      ...(await source('Weave', () => {
        g.fillStyle = '#a5f8ed'
        for (let i = 0; i < width; i += 7) g.fillRect(i, 0, 2, height)
      })),
      opacity: 0.32,
    }
    add(hero, tint, shade, light, texture)
    const character = bytes()
    check(
      bytes(doc(hero)).every((v, i) => i % 4 !== 3 || v === character[i]),
      'B no leakage',
    )
    check(!equal(bytes(doc(hero)), character), 'B shaded')
    close()
    const facade = await source('Wall', '#eee')
    const gate = { x: 20, y: 12, width: 200, height: 136 },
      window = { x: 95, y: 50, width: 50, height: 50 }
    facade.vectorMask = createVector(
      facade,
      path('Facade', [shape(gate), shape(window, false, 'subtract')]),
    )
    const bricks = await source('Brick', () => {
      g.fillStyle = '#a04b2c'
      g.fillRect(0, 0, width, height)
      g.fillStyle = '#fbe3ca'
      for (let y = 0; y < height; y += 10) {
        g.fillRect(0, y, width, 1)
        for (let x = y % 20; x < width; x += 25) g.fillRect(x, y, 1, 10)
      }
    })
    add(facade, bricks, {
      ...(await source('Shadow', '#351441')),
      blendMode: 'multiply',
      opacity: 0.3,
    })
    w.selectLayer(bricks.id)
    clipTransform(tab(), 'cxFill')
    const wall = bytes()
    check(
      !channel(wall, 110, 75) && channel(wall, 45, 78) === 255 && !channel(wall, 19, 90),
      'C window cutout',
    )
    const edited = tab().doc.layers.map((l: Row) =>
      l === facade ? { ...l, vectorMask: createVector(l, path('Edited', [shape(gate)])) } : l,
    )
    check(channel(bytes(doc(...edited)), 110, 75) === 255, 'C vector invalidation')
    close()
    const icon = await source('Badge', '#eeb157')
    icon.vectorMask = createVector(
      icon,
      path('Badge', [shape({ x: 60, y: 20, width: 120, height: 120 }, true)]),
    )
    icon.style = makeStyle(makeFx('stroke', { color: '#f7a144', size: 3 }))
    const portrait = await source('Portrait', '#823168')
    add(icon, portrait, {
      ...(await source('Specular', '#9ccdee')),
      blendMode: 'screen',
      opacity: 0.25,
    })
    w.selectLayer(portrait.id)
    clipTransform(tab(), 'cxFill')
    check(Math.abs(tab().doc.layers[1].transform[0] - 0.75) < 0.001, 'D circle fill')
    const original = bytes()
    stackAction(tab(), 'cxDuplicate')
    const dup = tab().doc.layers.slice(3)
    check(dup[1].clip.base === dup[0].id && dup[0].vectorMask.id !== icon.vectorMask.id, 'D remap')
    const alt = await source('Alternate', '#0acbac')
    const replaced = doc(dup[0], { ...dup[1], resourceId: alt.resourceId }, dup[2])
    check(
      !equal(original, bytes(replaced)) &&
        equal(original, bytes(doc(...tab().doc.layers.slice(0, 3)))),
      'D independent',
    )
    resources.release(alt.resourceId)
    close()
    const ring = await source('Ring', '#d8aa68')
    ring.vectorMask = createVector(
      ring,
      path('Ring', [
        shape({ x: 60, y: 20, width: 120, height: 120 }, true),
        shape({ x: 85, y: 45, width: 70, height: 70 }, true, 'subtract'),
      ]),
    )
    add(
      ring,
      { ...(await source('Metal', '#efb450')), blendMode: 'overlay' },
      { ...(await source('Glint', '#e0ddbe')), blendMode: 'screen', opacity: 0.4 },
      { ...(await source('Finish', '#fe9b29')), blendMode: 'color', opacity: 0.7 },
    )
    stackAction(tab(), 'cxConvert')
    const { addMask } = await load('services/masks')
    addMask(tab(), 'lmReveal')
    const product = tab().doc.layers
    check(product.at(-1).pasteMask && channel(bytes(), 120, 80) === 0, 'E group mask')
    const black = await source('Black', '#000'),
      white = await source('White', '#fff')
    const dark = bytes(doc(black, ...product)),
      bright = bytes(doc(white, ...product))
    check(
      channel(dark, 120, 80, 0) === 0 &&
        channel(bright, 120, 80, 0) === 255 &&
        channel(dark, 70, 80, 0) === channel(bright, 70, 80, 0),
      'E on black and white',
    )
    resources.release(black.resourceId)
    resources.release(white.resourceId)
    close()
    const scene = group('Scene'),
      branches: Row[] = []
    scene.vectorMask = createVector(scene, path('Boundary', [shape(gate)]))
    for (let i = 0; i < 3; i++) {
      const sub = group('Pane ' + i)
      sub.parentId = scene.id
      sub.pasteMask = { ...attached(sub, build(size, 128)), linked: i === 0 }
      const base = {
        ...(await source('Glass ' + i, ['#aceddf', '#8c45ee', '#64d2aa'][i]!)),
        parentId: sub.id,
      }
      const sheen = {
        ...(await source('Tint', '#95adcc')),
        parentId: sub.id,
        clip: { base: base.id, version: 1, revision: 1 },
      }
      branches.push(base, sheen, sub)
    }
    const floor = await source('Floor', '#ab7476')
    branches[8].blendMode = 'multiply'
    w.add(doc(floor, ...branches, scene))
    const isolated = bytes()
    const { togglePass } = await load('services/advanced')
    togglePass(tab())
    check(!equal(isolated, bytes()), 'F pass versus isolated')
    const t = tab(),
      before = bytes(),
      delta = mul(translate(5, 3), around({ x: 120, y: 80 }, rotate(7)))
    check(w.record(t.session, new Command('freeTransform', t, applyMatrix(t, delta))), 'F command')
    const moved = bytes()
    check(!equal(before, moved), 'F geometry')
    w.history('undo')
    check(equal(before, bytes()), 'F undo')
    w.history('redo')
    check(equal(moved, bytes()), 'F redo')
    const file = await serialize(tab().doc, tab().view, signal),
      back = await deserialize(file.file, signal)
    check(
      equal(bytes(back.doc), moved) && back.doc.layers.at(-1).composition === 'passThrough',
      'F round trip',
    )
    releaseDoc(back.doc)
    close()
    g.canvas.width = 0
    return { checks, archive: file.file.size, png: png.blob.size }
  })
  console.log('CLIP_SCENES', JSON.stringify(result))
  expect(errors).toEqual([])
  expect(result.checks).toBeGreaterThan(24)
})
