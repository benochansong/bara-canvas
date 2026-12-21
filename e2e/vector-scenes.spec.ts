import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Part, Path } from '../src/engines/vector/model'
test('Vector scenes A–E · product edges, skyline, jewelry, icon, dual mask, archive and PNG', async ({
  page,
}) => {
  test.setTimeout(120000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const list = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState(),
      { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer'),
      { defaults } = await load('engines/file/registry')
    const { render, output } = await load('engines/file/output'),
      { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { anchor, component, path, shape } = await load('engines/vector/model'),
      { insert, handle, convert } = await load('engines/vector/bezier'),
      { pt } = await load('engines/transform/matrix')
    const { work, create, properties, transfer, focus, edit, documentPath } =
      await load('services/vectorEditor')
    const { layer } = await load('services/layerMask'),
      l = () => layer(tab()),
      m = () => l().vectorMask
    const { addMask, changeMask } = await load('services/masks'),
      { changeAppearance, applyDraft } = await load('services/maskEditor')
    const { begin, target } = await load('services/brush'),
      { point } = await load('engines/brush/input'),
      { modify } = await load('stores/drawing'),
      { choose } = await load('stores/brush')
    const { guide, defaults: precision } = await load('engines/precision/model'),
      { resolve, initial } = await load('engines/precision/snap')
    const size = { width: 240, height: 160 },
      g: CanvasRenderingContext2D = surface(240, 160),
      sig = new AbortController().signal,
      rows = []
    const check = (v: unknown, msg: string) => {
      if (!v) throw Error(msg)
    }
    const rgba = (d = tab().doc): Uint8ClampedArray => {
      const g = render(d),
        bytes = g.getImageData(0, 0, 240, 160).data
      g.canvas.width = 0
      return bytes
    }
    const alpha = (x: number, y: number) => rgba()[4 * (y * 240 + x) + 3]
    const box = (
      x: number,
      y: number,
      width: number,
      height: number,
      op = 'wind',
      oval = false,
    ): Part => shape({ x, y, width, height }, oval, op)
    const dot = (x: number, y: number, r: number, color: string) => {
      g.fillStyle = color
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
    for (const name of ['Car', 'Building', 'Ring', 'Icon', 'Dual']) {
      g.fillStyle = '#176190'
      g.fillRect(0, 0, 240, 160)
      let parts: Part[] = [box(20, 20, 200, 120)]
      g.fillStyle = '#eeac44'
      if (name === 'Car') {
        g.beginPath()
        g.moveTo(20, 110)
        g.lineTo(20, 80)
        g.bezierCurveTo(84, 14, 156, 14, 220, 80)
        g.lineTo(220, 110)
        g.fill()
        for (const x of [65, 175]) dot(x, 110, 20, '#172238')
        const p = component(
          [
            anchor(pt(20, 110)),
            { ...anchor(pt(20, 80)), out: pt(84, 14) },
            { ...anchor(pt(220, 80)), in: pt(156, 14) },
            anchor(pt(220, 110)),
          ],
          true,
        )
        parts = [p, box(45, 90, 40, 40, 'add', true), box(155, 90, 40, 40, 'add', true)]
      } else if (name === 'Building') {
        g.fillRect(38, 24, 164, 136)
        parts = [
          box(38, 24, 164, 136),
          box(50, 50, 24, 64, 'subtract'),
          box(125, 50, 30, 64, 'subtract'),
        ]
      } else if (name === 'Ring') {
        dot(120, 80, 65, '#fcc357')
        parts = [box(55, 15, 130, 130, 'wind', true), box(75, 35, 90, 90, 'wind', true)]
      } else if (name === 'Icon') {
        g.fillRect(20, 20, 200, 120)
        const square = parts[0]!
        square.anchors[0] = handle(convert(square.anchors[0]!, 'smooth'), 'out', pt(32, 8))
        parts.push(box(95, 55, 50, 50, 'exclude', true))
      } else g.fillRect(20, 20, 200, 120)
      const doc = createDocument(
        { ...size, name, background: 'transparent' },
        resources.add(await createImageBitmap(g.canvas)),
      )
      const src = doc.layers[1].resourceId,
        dest = crypto.randomUUID()
      if (name === 'Building' || name === 'Icon') {
        g.fillStyle = '#79caf8'
        g.fillRect(0, 0, 240, 160)
        doc.layers.splice(1, 0, {
          ...doc.layers[1],
          id: dest,
          resourceId: resources.add(await createImageBitmap(g.canvas)),
          name: 'Base',
        })
      }
      if (name === 'Building') {
        const grid = precision(doc)
        grid.guides = [guide(38, 0, 90), guide(0, 24, 0)]
        const q = resolve(pt(38.6, 24.9), doc, grid, 2, initial)
        check(
          q?.kind === 'guide' && Math.abs(q.point.x - 38) < 1e-7 && Math.abs(q.point.y - 24) < 1e-7,
          'guide intersection',
        )
        doc.precision = grid
      }
      w.add(doc)
      const p: Path = path(name, parts)
      if (name === 'Ring') p.rule = 'evenodd'
      work(tab(), p)
      create(tab(), 'work', name)
      check(m(), 'mask ' + name)
      if (name === 'Car') {
        const current: Path = documentPath(tab())
        edit(
          tab(),
          { ...current, parts: current.parts.map((a, i) => (i === 1 ? insert(a, 0, 0.5) : a)) },
          'vxEdit',
        )
        check(m().path.parts[1].anchors.length === 5, 'wheel detail')
        properties(tab(), { feather: 0.5 }, 'vxFeather')
        check(
          alpha(65, 120) === 255 &&
            alpha(3, 3) === 0 &&
            alpha(120, 110)! > 0 &&
            alpha(120, 110)! < 255,
          'body and wheel',
        )
      } else if (name === 'Building') {
        const bytes = rgba(),
          red = (x: number, y: number) => bytes[(240 * y + x) * 4]
        check(
          red(37, 24) === 121 && red(38, 24) === 238 && red(51, 60) === 121 && red(125, 60) === 121,
          'sky behind both windows',
        )
      } else if (name === 'Ring') {
        w.zoom(8)
        check(
          tab().view.zoom === 8 && alpha(120, 80) === 0 && alpha(175, 80) === 255,
          'ring opening',
        )
        for (const color of ['#fff', '#000']) {
          g.fillStyle = color
          g.fillRect(0, 0, 240, 160)
          const ctx = render(tab().doc)
          g.drawImage(ctx.canvas, 0, 0)
          ctx.canvas.width = 0
          check(
            g.getImageData(120, 80, 1, 1).data[0] === (color === '#fff' ? 255 : 0),
            'background',
          )
        }
      } else if (name === 'Icon') {
        const a = m()
        transfer(tab(), dest, 'copy')
        check(m().id !== a.id, 'duplicate')
        properties(tab(), { density: 0.2 }, 'vxDensity')
        check(tab().doc.layers.at(-1)?.vectorMask?.density === 1, 'independence')
        properties(tab(), { density: 1 }, 'vxDensity')
        check(alpha(120, 80) === 0 && alpha(90, 80) === 255, 'transparent')
        w.selectLayer(doc.activeLayerId)
      } else {
        addMask(tab(), 'lmReveal')
        target(tab(), true)
        w.selectTool('brush')
        modify({ size: 16, flow: 100, opacity: 100, hardness: 100, smoothing: 0 })
        choose('foreground', { hex: '#000000', alpha: 100 })
        const op = begin(tab())
        op.engine.path.add(point({ x: 120.5, y: 80.5 }))
        op.engine.path.finish()
        op.flush()
        check(op.commit() && alpha(120, 80) === 0, 'mask brush')
        changeAppearance(tab(), 'density', 80)
        applyDraft()
        focus(tab(), 'mask', 'vxDirect', false)
        properties(tab(), { feather: 2 }, 'vxFeather')
        check(alpha(120, 80) === 51 && alpha(1, 1) === 0, 'two masks')
        properties(tab(), { enabled: false }, 'vxEnable')
        check(alpha(1, 1) === 255 && alpha(120, 80) === 51, 'vector off')
        w.history('undo')
        changeMask(tab(), 'toggle')
        check(alpha(120, 80) === 255 && alpha(1, 1) === 0, 'raster off')
        w.history('undo')
        w.history('redo')
        w.history('undo')
        check(alpha(120, 80) === 51, 'redo')
      }
      check(l().resourceId === src, 'original pixels')
      const final = rgba(),
        file = await serialize(tab().doc, tab().view, sig),
        back = await deserialize(file.file, sig)
      const restored = layer({ ...tab(), doc: back.doc }).vectorMask
      check(
        restored.id === m().id &&
          restored.path.parts[0].anchors[0].id === m().path.parts[0].anchors[0].id &&
          restored.feather === m().feather,
        'identity',
      )
      check(
        rgba(back.doc).every((n, i) => n === final[i]),
        name + ' restored pixels',
      )
      releaseDoc(back.doc)
      const png = await output(tab().doc, defaults('png', 72), sig),
        image = await createImageBitmap(png.blob)
      g.clearRect(0, 0, 240, 160)
      g.drawImage(image, 0, 0)
      image.close()
      const bytes = g.getImageData(0, 0, 240, 160).data
      check(
        final.every((v, i) => v === bytes[i]),
        name + ' PNG',
      )
      if (name === 'Dual' || name === 'Ring') {
        const { rasterize } = await load('services/vectorJobs'),
          { vx } = await load('services/vectorEditor')
        focus(tab(), 'mask', 'vxDirect', false)
        rasterize(tab(), true, true, name === 'Dual' ? 'multiply' : 'replace')
        const deadline = performance.now() + 10000
        while (vx().busy && performance.now() < deadline)
          await new Promise((resolve) => setTimeout(resolve, 10))
        check(!vx().busy && !vx().error && l().pasteMask && m().enabled === false, 'rasterized')
        const r = rgba()
        check(
          r.every((v, i) => i % 4 !== 3 || Math.abs(v - final[i]!) <= 1),
          'effective raster alpha',
        )
        w.history('undo')
        check(m().enabled && rgba().every((v, i) => v === final[i]), 'restore after rasterization')
      }
      rows.push(name)
      w.close(tab().doc.id)
    }
    return rows
  })
  expect(list).toEqual(['Car', 'Building', 'Ring', 'Icon', 'Dual'])
  expect(errors).toEqual([])
})
