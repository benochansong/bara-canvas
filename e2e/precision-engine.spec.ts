import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Mark, Precision } from '../src/engines/precision/model'
import type { Point } from '../src/core/types/geometry'
test('Precision · A–F drawing, facade, ring, HUD, press, calibration, project and clean PNG', async ({
  page,
}) => {
  test.setTimeout(100000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const results = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace: w, current } = await load('stores/workspace'),
      { resources } = await load('services/resources')
    const { createDocument } = await load('core/document/model'),
      { surface } = await load('engines/blend/renderer')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { output, render } = await load('engines/file/output'),
      reg = await load('engines/file/registry')
    const { commit } = await load('services/precision'),
      { applyArray } = await load('services/clipboard'),
      { assemble, fragment } = await load('engines/clipboard/transfer')
    const { pt, matrix, project, translate } = await load('engines/transform/matrix'),
      { apply, preview, begin } = await load('engines/transform/session')
    const { defaults: array } = await load('engines/clipboard/arrays')
    const { guide, defaults, annotation } = await load('engines/precision/model'),
      { layout, layoutBase, gridPresets } = await load('engines/precision/layouts')
    const { calibrate, readings, physicalToDocument, dist } = await load('engines/precision/math')
    const { snapBox, initial } = await load('engines/precision/snap'),
      { polarPoint, printFrames } = await load('engines/precision/grid')
    const { paint } = await load('engines/precision/draw')
    const state = w.getState,
      tab = (): Tab => current(state()),
      sig = new AbortController().signal
    const verify = (ok: unknown, msg: string) => {
      if (!ok) throw Error(msg)
    }
    const start = resources.count
    const close = () => state().close(tab().doc.id)
    const make = async (name: string, width: number, height: number, sprite = 0) => {
      const d = createDocument({
        width,
        height,
        name,
        background: 'white',
        color: '#ffffff',
        resolution: 300,
      })
      const add = async (g: CanvasRenderingContext2D, name: string, x = 0, y = 0) => {
        const id = resources.add(await createImageBitmap(g.canvas))
        const layer = createDocument(
          { name, width: g.canvas.width, height: g.canvas.height, background: 'transparent' },
          id,
        ).layers[1]
        d.layers.push({ ...layer, x, y })
        d.activeLayerId = layer.id
        g.canvas.width = 0
      }
      if (sprite) {
        const back = surface(width, height),
          icon = surface(sprite, sprite)
        back.fillStyle = '#273244'
        back.strokeStyle = '#bda35d'
        back.lineWidth = 50
        icon.fillStyle = '#68cbdb'
        if (name === 'Ring') {
          back.beginPath()
          back.arc(1000, 1000, 625, 0, Math.PI * 2)
          back.stroke()
          icon.beginPath()
          icon.arc(12, 12, 12, 0, Math.PI * 2)
          icon.fill()
        } else {
          back.fillRect(32, 32, width - 64, height - 64)
          icon.fillRect(0, 0, sprite, sprite)
          if (name === 'HUD') {
            icon.fillStyle = '#0566ee'
            icon.fillRect(4, 4, 12, 8)
          }
        }
        await add(back, name)
        await add(icon, 'Slot', name === 'Facade' ? 99 : 80, 80)
      } else if (name === 'Reference') {
        const g = surface(width, height)
        g.fillRect(40, 20, 500, 2)
        g.fillRect(40, 50, 250, 2)
        g.strokeRect(40, 100, 200, 100)
        await add(g, name)
      }
      state().add(d)
      return defaults(d) as Precision
    }
    const line = (a: Point, b: Point): Mark => ({
      id: crypto.randomUUID(),
      kind: 'distance',
      direction: 'interior',
      points: [a, b],
    })
    const verifyFile = async () => {
      const t = tab(),
        file = await serialize(t.doc, t.view, sig),
        loaded = await deserialize(file.file, sig)
      verify(
        JSON.stringify(loaded.doc.precision?.marks.map((m: Mark) => m.points)) ===
          JSON.stringify(t.doc.precision?.marks.map((m) => m.points)),
        'points',
      )
      verify(
        loaded.doc.precision?.guides.length === t.doc.precision?.guides.length &&
          loaded.doc.precision.grid.type === t.doc.precision?.grid.type,
        'guides',
      )
      verify(loaded.doc.resolution === 300, 'resolution')
      const data = loaded.doc.precision as Precision
      releaseDoc(loaded.doc)
      return data
    }
    const a = await make('Plan', 1920, 1080),
      L = physicalToDocument(50, 'mm', 300)
    a.mode = 'drawing'
    a.unit = 'mm'
    a.denominator = 100
    a.marks = [
      { ...line(pt(24, 30), pt(24 + L, 30)), dimension: annotation('horizontal', 'm') },
      { ...line(pt(30, 30), pt(30, 30 + L)), dimension: annotation('vertical', 'm') },
    ]
    verify(commit(tab(), 'dimensionCreate', a), 'save A')
    const stored = await verifyFile(),
      measure = stored.marks.map((m) => readings(m, stored, tab().doc).value)
    state().history('undo')
    verify(!tab().doc.precision, 'undo')
    state().history('redo')
    verify(!!tab().doc.precision, 'redo')
    close()
    const b = await make('Facade', 1200, 960, 40)
    b.guides = [guide(100, 0, 90), guide(0, 80, 0)]
    b.grid = gridPresets(tab().doc)[11].value
    verify(commit(tab(), 'gridSettings', b), 'facade')
    const before = fragment(tab())
    const snap = snapBox(before.box, tab().doc, b, 1, { ...initial, grid: true })
    verify(
      snap && Math.abs(snap.delta.x - 1) < 1e-7,
      'guide snap ' + JSON.stringify({ snap, box: before.box }),
    )
    apply(preview(begin(tab()), translate(snap.delta.x, snap.delta.y), 'freeTransform'))
    const part = fragment(tab()),
      settings = { ...array('gridArray', part.box), columns: 8, rows: 5, gapX: 60, gapY: 60 }
    applyArray(tab(), assemble(tab(), part, { settings }), settings)
    const building = tab().doc.layers.map((l) => matrix(l))
    state().zoom(8)
    state().zoom(0.25)
    verify(
      building.length === 42 &&
        JSON.stringify(building) === JSON.stringify(tab().doc.layers.map((l) => matrix(l))),
      'facade zoom',
    )
    close()
    const c = await make('Ring', 2000, 2000, 24)
    c.origin = pt(1000, 1000)
    c.grid = gridPresets(tab().doc)[17].value
    c.marks = ['radius', 'diameter'].map((k) => ({
      ...line(c.origin, pt(1625, 1000)),
      dimension: annotation(k, 'px'),
    }))
    verify(commit(tab(), 'rulerOrigin', c), 'ring')
    const jewel = fragment(tab()),
      radial = {
        ...array('radialArray', jewel.box),
        count: 24,
        centerX: 1000,
        centerY: 1000,
        radius: 625,
      }
    applyArray(tab(), assemble(tab(), jewel, { settings: radial }), radial)
    const max = Math.max(
      ...tab()
        .doc.layers.slice(2)
        .map((l, i) => dist(project(matrix(l), pt(12, 12)), polarPoint(c.grid, tab().doc, i, 5))),
    )
    verify(tab().doc.layers.length === 26 && max < 1e-7, 'ring ' + max)
    const ring = c.marks.map((m) => readings(m, c, tab().doc).value)
    close()
    const d = await make('HUD', 1920, 1080, 24)
    d.grid = gridPresets(tab().doc)[3].value
    d.guides = [guide(960, 0, 90), guide(0, 540, 0)]
    d.print = { ...d.print, enabled: true, unit: 'px', safe: 32 }
    d.marks = [{ ...line(pt(500, 500), pt(1100, 500)), dimension: annotation('aligned', 'px') }]
    verify(commit(tab(), 'gridSettings', d), 'HUD')
    state().zoom(16)
    const ctx = surface(600, 300)
    paint(ctx, tab().doc, ctx.canvas, tab().view, d, { ...initial, pixels: true, grid: true })
    verify(ctx.getImageData(300, 150, 1, 1).data[3], 'pixel grid')
    const png = await output(tab().doc, reg.defaults('png'), sig)
    const img = await createImageBitmap(png.blob),
      out = surface(1920, 1080),
      clean = render({ ...tab().doc, precision: undefined })
    out.drawImage(img, 0, 0)
    const data = out.getImageData(0, 0, 1920, 1080).data,
      expected = clean.getImageData(0, 0, 1920, 1080).data
    verify(
      data.every((n: number, i: number) => n === expected[i]),
      'clean export',
    )
    out.canvas.width = clean.canvas.width = ctx.canvas.width = 0
    img.close()
    close()
    const e = await make('A4', 2480, 3508)
    e.print = { ...e.print, enabled: true }
    const res = layout(
      tab().doc,
      { ...layoutBase, unit: 'mm', left: 15, top: 15, right: 15, bottom: 15, gutterX: 5 },
      'Print',
    )
    e.groups = [res.owner]
    e.guides = res.guides
    verify(commit(tab(), 'precLayoutNew', e), 'press')
    const press = await verifyFile(),
      frames = printFrames(tab().doc, press.print)
    const vertical = press.guides
      .filter((g) => g.angle === 90)
      .map((g) => g.point.x)
      .sort((a, b) => a - b)
    verify(
      vertical.length === 6 && Math.abs(vertical[2]! - vertical[1]! - (5 * 300) / 25.4) < 1e-7,
      'gutters',
    )
    verify(
      Math.abs(frames[1].x + (3 * 300) / 25.4) < 1e-7 &&
        Math.abs(frames[3].y - (15 * 300) / 25.4) < 1e-7,
      'press margins',
    )
    close()
    const f = await make('Reference', 900, 400)
    f.marks = [
      line(pt(40, 20), pt(540, 20)),
      line(pt(40, 50), pt(290, 50)),
      {
        ...line(pt(40, 100), pt(240, 100)),
        kind: 'area',
        points: [pt(40, 100), pt(240, 100), pt(240, 200), pt(40, 200)],
      },
    ]
    f.mode = 'calibrated'
    f.unit = 'm'
    f.denominator = 100
    f.mmPerPixel = calibrate(
      readings(f.marks[0], { ...f, mode: 'pixel' }, tab().doc).distance,
      5,
      'm',
    )
    verify(commit(tab(), 'calibrateScale', f), 'calibration')
    const saved = await verifyFile(),
      cal = saved.marks.map((m) => readings(m, saved, tab().doc).value)
    close()
    return {
      measure,
      building: building.length,
      ring,
      max,
      bytes: data.length,
      lines: vertical.length,
      cal,
      delta: resources.count - start,
    }
  })
  console.log('Precision workflows', JSON.stringify(results))
  expect(results.measure).toEqual(['5.00 m', '5.00 m'])
  expect(results.ring).toEqual(['R 625.00 px', 'Ø 1250.00 px'])
  expect(results.cal).toEqual(['5.00 m', '2.50 m', '2.00 m²'])
  expect(results.delta).toBe(0)
  expect(errors).toEqual([])
})
