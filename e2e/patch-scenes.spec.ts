import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Options } from '../src/engines/patch/model'
test('Patch outputs, transformed window, transparent and excluded source, repair chain and project', async ({
  page: p,
}) => {
  test.setTimeout(150000)
  await p.goto('/')
  const n = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState(),
      { getTab, apply, record } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model'),
      { shape } = await load('engines/selection/shapes'),
      { capture } = await load('engines/clone/source')
    const { defaults } = await load('engines/patch/model'),
      { prepare } = await load('engines/patch/geometry'),
      { run } = await load('engines/patch/jobs'),
      { commit } = await load('services/patchOutput')
    const { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer'),
      { render, output } = await load('engines/file/output')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      reg = await load('engines/file/registry'),
      { layer } = await load('services/layerMask')
    const { begin } = await load('services/brush'),
      cl = await load('stores/clone'),
      { beginHealing } = await load('services/healing'),
      { configure } = await load('stores/healing')
    const { point } = await load('engines/brush/input'),
      { modify } = await load('stores/drawing')
    const { prepare: clone } = await load('services/clone')
    const sig = new AbortController().signal
    const width = 320,
      height = 200,
      b = { x: 136, y: 76, width: 40, height: 40 },
      s = { width, height }
    const check = (v: unknown, k: string) => {
      if (!v) throw Error(k)
    }
    const bytes = (t = tab()): Uint8ClampedArray =>
      render(t.doc).getImageData(0, 0, width, height).data
    const rgba = (x: number, y: number, t = tab()) =>
      render(t.doc).getImageData(x, y, 1, 1).data.join()
    async function open() {
      const g = surface(width, height)
      g.fillStyle = '#80a0c0'
      g.fillRect(0, 0, width, height)
      g.fillStyle = '#713120'
      g.fillRect(48, 52, 34, 58)
      g.fillStyle = '#151515'
      g.fillRect(143, 84, 20, 22)
      g.fillRect(91, 90, 4, 4)
      g.fillRect(239, 90, 4, 4)
      g.clearRect(221, 135, 12, 12)
      g.clearRect(12, 12, 2, 2)
      g.fillStyle = 'rgba(120,80,180,0.5)'
      g.fillRect(12, 12, 2, 2)
      w.add(
        createDocument(
          { name: 'Belvedere', width, height, background: 'transparent' },
          resources.add(await createImageBitmap(g.canvas)),
        ),
      )
      w.selectTool('hand')
      await new Promise(requestAnimationFrame)
    }
    async function patch(o: Partial<Options>, box = b, protect = false) {
      const t = tab(),
        options = { ...defaults(), grow: 0, feather: 0, color: 0, dx: 44, ...o },
        selection = shape(s, box),
        draft = {
          selection,
          o: options,
          protection: protect ? shape(s, { x: 151, y: 94, width: 2, height: 2 }) : undefined,
        }
      const snap = capture(t.doc, t.doc.activeLayerId, options.scope, 'clImage'),
        input = prepare(snap, draft)
      const r = await run(
        {
          taskId: 1,
          sessionId: t.session,
          revision: 1,
          documentId: t.doc.id,
          sourceRevision: t.doc.revision,
          targetRevision: t.doc.revision,
          input,
        },
        () => {},
        sig,
      )
      commit(t, draft, r)
      check(tab().past.length === t.past.length + 1, 'one history')
      snap.clear()
    }
    await open()
    const base = tab(),
      original = bytes(),
      same = (v: Uint8ClampedArray) => {
        const current = bytes()
        return v.every((k, i) => k === current[i])
      }
    let flat: Uint8ClampedArray | undefined
    for (const output of ['hlActive', 'hlNew', 'ptMasked', 'hlRetouch', 'ptDuplicate'] as const) {
      await patch({ output, opacity: 68, feather: 12 }, b, true)
      check(
        rgba(12, 12) === rgba(12, 12, base),
        'outside patch alpha ' + output + ' ' + rgba(12, 12),
      )
      check(rgba(151, 94) === rgba(151, 94, base), 'protection')
      check(rgba(144, 88) !== rgba(144, 88, base), 'patch')
      if (output === 'ptMasked') check(layer(tab()).pasteMask, 'mask')
      const current = bytes()
      if (!flat) flat = current
      else
        check(
          flat.every((v, i) => Math.abs(v - current[i]!) <= 1),
          'double alpha ' + output,
        )
      w.history('undo')
      check(same(original), 'undo ' + output)
      w.history('redo')
      check(same(current), 'redo ' + output)
      w.history('undo')
    }
    await patch(
      { mode: 'ptDestination', rotation: 90, sx: 125, sy: 120, dx: 160, dy: 3, flipX: true },
      { x: 54, y: 68, width: 20, height: 20 },
    )
    check(rgba(224, 81) === rgba(64, 78, base) && rgba(64, 78) === rgba(64, 78, base), 'window')
    w.history('undo')
    await patch({ auto: true, protectAlpha: false }, { x: 220, y: 134, width: 14, height: 14 })
    check(rgba(225, 140) === '128,160,192,255', 'fill alpha ' + rgba(225, 140))
    w.history('undo')
    w.perform({ kind: 'duplicateLayer' })
    apply(tab(), shape(s, b))
    await patch({ output: 'hlActive', dx: 52 })
    check(rgba(151, 94) === '128,160,192,255', 'source')
    await patch(
      { auto: true, output: 'hlRetouch', scope: 'clAll', grow: 3, color: 5 },
      { x: 89, y: 88, width: 8, height: 8 },
    )
    check(rgba(92, 91) === '128,160,192,255', 'automatic')
    record(tab(), 'selNew', { active: undefined })
    w.selectTool('healing')
    await new Promise(requestAnimationFrame)
    cl.define(tab(), { x: 123, y: 50 })
    cl.editSlot({ scope: 'clAll' })
    // The current retouch layer is blank at this location. Allow painting its transparent pixels.
    configure({
      scope: 'clAll',
      output: 'hlActive',
      transparent: false,
      method: 'hlSampled',
      threshold: 0,
    })
    modify({ size: 16, hardness: 100, smoothing: 0, flow: 100, opacity: 100 })
    const pos = point({ x: 241, y: 92 }),
      heal = beginHealing(tab(), pos)
    heal.engine.path.add(pos)
    heal.engine.path.finish()
    heal.flush()
    await heal.finish()
    check(rgba(241, 92) === '128,160,192,255', 'healing ' + rgba(241, 92))
    w.selectTool('stamp')
    await new Promise(requestAnimationFrame)
    cl.define(tab(), { x: 65, y: 80 })
    cl.editSlot({ scope: 'clAll' })
    const pt = point({ x: 262, y: 80 }),
      stroke = begin(tab(), false, pt, undefined, clone(tab(), pt))
    stroke.engine.path.add(pt)
    stroke.engine.path.finish()
    stroke.flush()
    check(stroke.commit(), 'stamp')
    check(rgba(262, 80) === rgba(65, 80, base), 'clone')
    const saved = bytes()
    for (let j = 0; j < 3; j++) w.history('undo')
    for (let j = 0; j < 3; j++) w.history('redo')
    check(same(saved), 'redo chain')
    const file = await serialize(tab().doc, tab().view, sig)
    w.close(tab().doc.id)
    const fresh = await deserialize(file.file, sig)
    w.add(fresh.doc)
    check(same(saved), 'saved')
    const png = await output(tab().doc, reg.defaults('png', 72), sig),
      bmp = await createImageBitmap(png.blob),
      g = surface(width, height)
    g.drawImage(bmp, 0, 0)
    bmp.close()
    const result = g.getImageData(0, 0, width, height).data
    check(
      saved.every((v, i) => v === result[i]),
      'png',
    )
    const layers = tab().doc.layers.length
    w.close(tab().doc.id)
    return layers
  })
  expect(n).toBe(4)
})
