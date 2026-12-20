import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Options, Task, solve as solveLayout } from '../src/engines/alignment/solver'
import type { Layer } from '../src/core/layer/model'
test('Alignment · A–F real icons, scale, ring, grid, cubic arc and shared source round trip', async ({
  page,
}) => {
  test.setTimeout(60000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      state = w.getState,
      tab = (): Tab => current(state())
    const { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer'),
      { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model')
    const { publish, convert, openContents, saveContents } = await load('services/smart'),
      { effect } = await load('services/advanced'),
      { solve, options } = await load('engines/alignment/solver'),
      { curve, angleDelta } = await load('engines/alignment/path')
    const { pt, decompose, matrix } = await load('engines/transform/matrix'),
      { middle } = await load('engines/alignment/bounds')
    const { guide, defaults, annotation } = await load('engines/precision/model'),
      { dist, readings } = await load('engines/precision/math'),
      { standard } = await load('engines/alignment/config'),
      { registry, resolve } = await load('engines/alignment/snap'),
      { initial } = await load('engines/precision/snap')
    const { applyArray } = await load('services/clipboard'),
      { fragment, assemble } = await load('engines/clipboard/transfer'),
      { defaults: array } = await load('engines/clipboard/arrays')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer'),
      sig = new AbortController().signal
    const ensure = (v: unknown, name: string) => {
      if (!v) throw Error(name)
    }
    const close = () => {
      for (const t of state().tabs) state().close(t.doc.id)
    }
    const make = async (name: string, n: number) => {
      const d = createDocument({
        name,
        width: 2048,
        height: 1024,
        background: 'transparent',
        resolution: 254,
      })
      const ids = []
      for (let i = name === 'Ring' ? -1 : 0; i < n; i++) {
        const w =
          i === -1
            ? 640
            : name === 'Buttons'
              ? 140 + i * 8
              : name === 'Windows'
                ? 32
                : 16 + 2 * (i % 5)
        const h = i === -1 ? 640 : name === 'Buttons' ? 36 + i * 4 : name === 'Windows' ? 64 : 20
        const g = surface(w, h)
        g.fillStyle = 'hsl(' + i * 39 + ' 65% 55%)'
        if (i === -1) {
          g.strokeStyle = '#bf9658'
          g.lineWidth = 18
          g.arc(320, 320, 308, 0, 2 * Math.PI)
          g.stroke()
        } else if (name === 'Windows') {
          g.strokeStyle = '#366'
          g.lineWidth = 2
          g.strokeRect(1, 1, w - 2, h - 2)
          g.fillRect(w / 2 - 1, 0, 2, h)
        } else if (name === 'Ring') {
          g.beginPath()
          g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
          g.fill()
        } else g.fillRect(0, 0, w, h)
        const resourceId = resources.add(await createImageBitmap(g.canvas))
        g.canvas.width = 0
        const l = {
          ...layerDefaults(name + ' ' + i, w, h),
          type: 'image',
          resourceId,
          x: i < 0 ? 704 : 60 + 41 * i,
          y: i < 0 ? 192 : 48 + 35 * i,
        }
        d.layers.push(l)
        d.activeLayerId = l.id
        if (i >= 0) ids.push(l.id)
      }
      const p = defaults(d)
      p.grid = { ...p.grid, x: 8, y: 8, divisions: 1, unit: 'px' }
      p.guides = [guide(0, 48, 0)]
      if (name === 'Windows') {
        p.mode = 'drawing'
        p.unit = 'mm'
        p.denominator = 100
      }
      d.precision = p
      state().add(d)
      state().selectLayers(ids, ids[0])
      return ids
    }
    const run = (task: Task, patch: Partial<Options> = {}) => {
      const t = tab(),
        r: ReturnType<typeof solveLayout> = solve(t, task, { ...options(t.doc), ...patch })
      if (r.changed) publish(t, r.type, r.after.doc, r.after.selected)
      return r
    }
    const loc = (layers: Layer[]) =>
      JSON.stringify(layers.filter((l) => l.resourceId).map((l) => matrix(l)))
    await make('Buttons', 5)
    run('alignCenterX')
    const buttons = run('gapY', { gap: 24 })
      .items.map((i) => i.box)
      .sort((a, b) => a.y - b.y)
    const gaps = buttons.slice(1).map((b, i) => b.y - buttons[i]!.y - buttons[i]!.height)
    ensure(
      buttons.every((b) => middle(b).x === middle(buttons[0]).x),
      'center',
    )
    state().perform({ kind: 'groupLayers' })
    const before = loc(tab().doc.layers),
      group = run('alignBoth').items[0]!,
      after = loc(tab().doc.layers)
    ensure(dist(middle(group.box), pt(1024, 512)) < 1e-7, 'group center')
    state().history('undo')
    ensure(loc(tab().doc.layers) === before, 'undo')
    state().history('redo')
    ensure(loc(tab().doc.layers) === after, 'redo')
    const flow = run('alAuto')
    ensure(flow.items.length === 5 && !flow.hits.count, 'flow')
    close()
    const [key] = await make('Windows', 10)
    run('alignTop', { key })
    const windows = run('gapX', { key, gap: 150 })
      .items.map((i) => i.box)
      .sort((a, b) => a.x - b.x)
    ensure(
      windows.every(
        (b, i) => b.x === 60 + i * 182 && b.y === tab().doc.precision!.guides[0]!.point.y,
      ),
      'facade',
    )
    const physical = readings(
      {
        points: [pt(windows[0]!.x + 32, 48), pt(windows[1]!.x, 48)],
        kind: 'distance',
        dimension: annotation('horizontal', 'm'),
      },
      tab().doc.precision,
      tab().doc,
    ).value
    close()
    await make('Ring', 24)
    const o = { ...options(tab().doc).orbit, radius: 308 },
      ring = run('alRadial', { orbit: o, orientation: 'tangent' })
    const angleError = Math.max(
      ...ring.items.map((v, i) => Math.abs(angleDelta(decompose(v.quad).rotation, 15 * i + 90))),
    )
    ensure(
      ring.items.every((i) => Math.abs(dist(middle(i.box), o.center) - 308) < 1e-7) &&
        !ring.hits.count,
      'ring',
    )
    close()
    const ids = await make('HUD', 6)
    state().selectLayers(ids.slice(-1))
    const r = registry(tab(), standard, initial),
      probe = (x: number, y: number, v = {}) =>
        resolve({ x, y, width: 0, height: 0 }, r, 1, { ...standard, ...v })
    ensure(probe(61, 13, { grid: false }).delta.x === -1, 'edge')
    ensure(probe(67, 13, { grid: false }).delta.x === 1, 'center')
    ensure(probe(15, 17, { guides: false }).delta.x === 1, 'grid')
    state().selectLayers(ids)
    run('alMove', { position: pt(0.2, 0.7) })
    const snapped = run('alPixel', { keepAnchor: false })
    ensure(
      snapped.items.every((i) => Number.isInteger(i.box.x) && Number.isInteger(i.box.y)),
      'pixels',
    )
    close()
    await make('Bezier', 12)
    const route = curve(options(tab().doc).path),
      base = loc(tab().doc.layers),
      icons = run('alPath', { orientation: 'tangent' }).items
    const lengthError = Math.max(
      ...icons.map((i, k) =>
        Math.abs(route.closest(middle(i.box)).offset - (k * route.total) / 11),
      ),
    )
    ensure(
      icons.every(
        (v, i) =>
          Math.abs(
            angleDelta(decompose(v.quad).rotation, route.sample((i * route.total) / 11).degrees),
          ) < 1e-7,
      ),
      'tangent',
    )
    const rev = run('alPath', { orientation: 'tangent', reverse: true })
    ensure(dist(middle(rev.items[0]!.box), middle(icons[11]!.box)) < 1e-7, 'reverse')
    state().history('undo')
    state().history('undo')
    ensure(loc(tab().doc.layers) === base, 'restore')
    close()
    await make('Smart', 1)
    await convert(tab(), sig)
    const f = fragment(tab()),
      settings = { ...array('gridArray', f.box), columns: 10, rows: 10, group: false }
    applyArray(tab(), assemble(tab(), f, { settings }), settings)
    const smart = () => tab().doc.layers.filter((l) => l.smart)
    ensure(smart().length === 100, '100 instances')
    state().selectLayers(smart().map((l) => l.id))
    run('spaceCenterX')
    state().perform({ kind: 'groupLayers' })
    const hit = resolve(
      { x: 31, y: 47, width: 0, height: 0 },
      registry(tab(), standard, initial),
      1,
      standard,
    )
    ensure(hit.delta.x === 1 && hit.delta.y === 1, 'guide grid')
    run('alMove', { position: pt(hit.delta.x + 64, hit.delta.y + 32) })
    const pos = loc(smart()),
      parent = tab()
    await openContents(parent, smart()[0]!.smart!.asset, sig)
    effect(tab(), { op: 'addEffect', type: 'invert' })
    await saveContents(tab(), sig)
    state().activate(parent.doc.id)
    ensure(smart().every((l) => l.smart!.asset.revision === 2) && loc(smart()) === pos, 'sync')
    const file = await serialize(tab().doc, tab().view, sig),
      loaded = await deserialize(file.file, sig)
    ensure(
      loc(loaded.doc.layers) === pos &&
        new Set(
          loaded.doc.layers.filter((l: Layer) => l.smart).map((l: Layer) => l.smart!.asset.id),
        ).size === 1,
      'project',
    )
    releaseDoc(loaded.doc)
    close()
    return { gaps, physical, angleError, lengthError, left: resources.count }
  })
  console.log('ALIGN19 ' + JSON.stringify(result))
  expect(result.gaps).toEqual([24, 24, 24, 24])
  expect(result.physical).toBe('1.50 m')
  expect(result.angleError).toBeLessThan(1e-7)
  expect(result.lengthError).toBeLessThan(1e-7)
  expect(result.left).toBe(0)
  expect(errors).toEqual([])
})
