import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Integration · document switch, close during analysis and inter-document paste', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  const events: string[] = []
  page.on('pageerror', (e) => events.push(e.message))
  const counts = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      { useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      { surface } = await load('engines/blend/renderer'),
      { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { getTab, apply, save } = await load('services/selection'),
      { shape } = await load('engines/selection/shapes'),
      { copy, paste } = await load('services/clipboard'),
      { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer'),
      ref = await load('services/refine'),
      { get } = await load('stores/refine'),
      mt = await load('services/matting')
    const t = (): Tab => getTab(),
      frame = () =>
        new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      sig = new AbortController().signal
    const docs: Tab[] = []
    for (const [width, height, name] of [
      [1920, 1080, 'Portrait'],
      [3840, 2160, 'Landscape'],
      [1024, 1024, 'Sprite'],
    ] as const) {
      const g = surface(width, height)
      if (name !== 'Sprite') {
        g.fillStyle = '#465b83'
        g.fillRect(0, 0, width, height)
      }
      g.fillStyle = '#d89171'
      g.beginPath()
      g.ellipse(250, 250, 185, 210, 0, 0, Math.PI * 2)
      g.fill()
      w.add(
        createDocument(
          { name, width, height, background: 'transparent' },
          resources.add(await createImageBitmap(g.canvas)),
        ),
      )
      g.canvas.width = 0
      apply(t(), shape(t().doc, { x: 55, y: 35, width: 360 + docs.length * 6, height: 430 }, true))
      save(t(), name)
      w.zoom(1 + docs.length * 0.25)
      await frame()
      docs.push(t())
    }
    const [a, b, c] = docs as [Tab, Tab, Tab]
    w.activate(a.doc.id)
    const entry = await copy(t(), 'clipCopy', false)
    ref.open(t())
    mt.refineHair()
    await frame()
    await new Promise((r) => setTimeout(r, 170))
    w.activate(b.doc.id)
    await frame()
    if (get() || t().stateId !== b.stateId) throw Error('late job on B')
    await paste(t(), { entry }, 'pasteAt')
    if (t().doc.layers.length !== 3 || t().past.length !== b.past.length + 1) throw Error('paste')
    w.history('undo')
    const counts = []
    for (const orig of docs) {
      w.activate(orig.doc.id)
      if (
        orig.stateId !== t().stateId ||
        orig.doc.activeLayerId !== t().doc.activeLayerId ||
        t().view.zoom !== orig.view.zoom ||
        t().doc.marquee!.active !== orig.doc.marquee!.active
      )
        throw Error('isolation')
      const { file } = await serialize(t().doc, t().view, sig),
        opened = await deserialize(file, sig)
      if (opened.doc.marquee.saved[0].mask.sum !== orig.doc.marquee!.active!.sum)
        throw Error('selection')
      counts.push(opened.doc.marquee.active.count)
      releaseDoc(opened.doc)
    }
    ref.open(t())
    mt.refineHair()
    await frame()
    await new Promise((r) => setTimeout(r, 150))
    w.close(c.doc.id)
    await frame()
    if (get() || t().stateId !== b.stateId) throw Error('session close')
    return counts
  })
  expect(new Set(counts).size).toBe(3)
  expect(events).toEqual([])
  await expect
    .poll(() => page.workers().filter((w) => w.url().includes('refine.worker')).length)
    .toBe(0)
})
test('Integration · six synthetic cutout workflows from rendered RGB to decoded PNG', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.goto('/')
  const results = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts'),
      w = (await load('stores/workspace')).useWorkspace.getState(),
      { surface } = await load('engines/blend/renderer'),
      { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { getTab: t, apply, command } = await load('services/selection'),
      { reader } = await load('engines/color/source'),
      { createEngine: wand } = await load('engines/wand/engine'),
      { defaults } = await load('engines/wand/settings'),
      { defaults: quick } = await load('engines/quick/settings'),
      { start } = await load('engines/quick/brush'),
      { createQuick: segment } = await load('engines/quick/engine'),
      { makeStyle, makeFx } = await load('engines/styles/model'),
      { scale, transformed } = await load('engines/transform/matrix'),
      { solid } = await load('engines/image/geometry'),
      { publish } = await load('services/smart'),
      { output } = await load('engines/file/output'),
      reg = await load('engines/file/registry'),
      { decode, inspect } = await load('engines/file/pipeline'),
      ref = await load('services/refine'),
      { get } = await load('stores/refine'),
      mt = await load('services/matting')
    const sig = new AbortController().signal,
      rows = []
    for (const [i, mode] of [
      'mtHair',
      'mtProduct',
      'mtGame',
      'mtArchitecture',
      'mtHair',
      'mtFine',
    ].entries()) {
      const width = i === 4 ? 1280 : 400,
        height = i === 4 ? 720 : 256,
        doc = { width, height },
        g = surface(width, height),
        x = width / 2,
        y = height / 2
      const fill = i === 1 ? '#ffffff' : i === 0 ? '#28b97a' : '#6483bf'
      g.fillStyle = fill
      g.fillRect(0, 0, width, height)
      g.fillStyle = g.strokeStyle = i === 5 ? '#f2c471' : '#442118'
      if (i === 1 || i === 3) {
        g.fillRect(x - 96, y - 60, 192, 132)
        if (i === 3) {
          for (let n = -90; n <= 90; n += 10) g.fillRect(x + n, y - 94, 2, 38)
          g.fillRect(x - 94, y - 95, 188, 3)
          g.fillStyle = fill
          g.fillRect(x - 60, y - 20, 28, 40)
        }
      } else if (i === 5) {
        g.lineWidth = 3
        for (let j = -6; j <= 6; j++) {
          g.beginPath()
          g.ellipse(x + j * 19, y + j * j, 13, 8, 0, 0, Math.PI * 2)
          g.stroke()
        }
      } else {
        g.beginPath()
        g.ellipse(x, y, 61, 82, 0, 0, Math.PI * 2)
        g.fill()
        g.fillRect(x - 87, y + 63, 174, 74)
        for (let j = 0; j < 55; j++) {
          g.beginPath()
          g.moveTo(x, y - 38)
          g.quadraticCurveTo(x + j * 3 - 80, y - 125, x + j * 4 - 110, y - 98 + (j % 7) * 11)
          g.stroke()
        }
        if (i === 2) {
          g.fillRect(x + 60, y + 24, 114, 8)
          g.fillStyle = '#d1834090'
          g.fillRect(x - 114, y, 68, 52)
        }
      }
      const file = new File([await new Promise<Blob>((r) => g.canvas.toBlob(r))], 'scene.png', {
        type: 'image/png',
      })
      w.add(
        createDocument(
          { ...doc, name: mode, background: 'transparent' },
          resources.add(await decode(file, await inspect(file, sig), sig)),
        ),
      )
      const source = t().stateId,
        read = reader(t().doc, { source: 'mgRendered', effects: true })
      if (!i || i === 4) {
        const o = { ...quick, range: 220, size: 40 }
        const r = await segment()(
          {
            doc,
            source,
            o,
            strokes: [start(o, 'replace', { x, y, time: 0, pressure: 1 })],
            preview: false,
          },
          read,
          () => {},
          sig,
        )
        apply(t(), r.mask)
      } else {
        const r = await wand()(
          {
            doc,
            source,
            seed: { x: 0, y: 0 },
            kind: 'wand',
            o: { ...defaults, tolerance: 0, contiguous: false, aa: false },
          },
          read,
          () => {},
          sig,
        )
        apply(t(), r.mask)
        command(t(), 'selInvert')
      }
      ref.open(t())
      if (mode === 'mtHair' || mode === 'mtGame') mt.refineHair()
      if (mode !== 'mtHair') mt.choose(mode)
      if (!i) mt.configure({ color: 75, spill: true })
      while (get().busy) await new Promise((r) => setTimeout(r, 12))
      if (get().error || !get().preview.evidence.stats.unknown) throw Error(mode + ' estimates')
      ref.output({ target: i === 2 ? 'smNew' : 'smNewMask' })
      await ref.apply()
      if (get() || t().doc.layers.length !== 3) throw Error(mode + ' output ' + get()?.error)
      if (i === 4) {
        const { targetId, switchPalette, choose } = await load('stores/brush')
        const { modify } = await load('stores/drawing'),
          { begin } = await load('services/brush'),
          { point } = await load('engines/brush/path')
        const current = () => t().doc.layers.at(-1)
        const source = current().resourceId,
          prev = current().pasteMask.pixels.sum
        w.selectTool('brush')
        switchPalette(targetId(t()))
        modify({ size: 20, flow: 100, opacity: 100, hardness: 100, smoothing: 0 })
        choose('foreground', { hex: '#000000', alpha: 100 })
        const op = begin(t())
        op.engine.path.add(point({ x: x + 58, y }))
        op.engine.path.finish()
        while (!op.flush(12)) continue
        if (
          !op.commit() ||
          source !== current().resourceId ||
          prev === current().pasteMask.pixels.sum
        )
          throw Error('edge correction')
        switchPalette('')
      }
      const bg = [0, 3, 4].includes(i)
      const d = t().doc,
        layers = d.layers.slice()
      if (bg) layers.splice(1, 0, solid('#35abc2', 0, 0, width, height))
      const top = layers.at(-1)
      if (i === 1 || i === 4)
        layers[layers.length - 1] = {
          ...(i === 4 ? transformed(top, scale(0.92)) : top),
          style:
            i === 4
              ? makeStyle(makeFx('dropShadow'), makeFx('stroke'))
              : makeStyle(makeFx('dropShadow')),
        }
      if (bg || i === 1) publish(t(), 'layerStyle', { ...d, layers })
      const png = await output(t().doc, reg.defaults('png'), sig)
      const im = await createImageBitmap(png.blob)
      g.clearRect(0, 0, width, height)
      g.drawImage(im, 0, 0)
      if (im.width !== width || im.height !== height || !png.blob.size) throw Error('size')
      im.close()
      const a: Uint8ClampedArray = g.getImageData(0, 0, width, height).data
      if (a[3] !== (bg ? 255 : 0)) throw Error(mode + ' background')
      if (!a.some((v, k) => k % 4 === 3 && v > 0 && a[k - 3] !== a[0]))
        throw Error(mode + ' empty subject')
      if (i === 2 && !a.some((v, k) => k % 4 === 3 && v > 0 && v < 255)) throw Error('partial')
      if (i === 4) {
        const { serialize, deserialize } = await load('engines/file/project/io'),
          { releaseDoc } = await load('engines/file/importer')
        const cutout = {
          ...t().doc,
          layers: t().doc.layers.map((l: { id: string }) =>
            l.id === layers[1].id ? { ...l, visible: false } : l,
          ),
        }
        const file = await output(cutout, reg.defaults('png'), sig)
        const bitmap = await createImageBitmap(file.blob)
        g.clearRect(0, 0, width, height)
        g.drawImage(bitmap, 0, 0)
        bitmap.close()
        if (g.getImageData(0, 0, 1, 1).data[3] !== 0) throw Error('transparent export')
        const project = await serialize(t().doc, t().view, sig),
          back = await deserialize(project.file, sig)
        if (back.doc.layers.at(-1).pasteMask.pixels.sum !== top.pasteMask.pixels.sum)
          throw Error('mask archive')
        releaseDoc(back.doc)
      }
      rows.push(png.blob.size)
      g.canvas.width = 0
      w.close(t().doc.id)
    }
    return rows
  })
  expect(results).toHaveLength(6)
})
