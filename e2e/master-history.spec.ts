import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Brush } from '../src/engines/library/definition'
import type { Options } from '../src/engines/patch/model'
test('Master · ten complete restoration sessions, every state undo/redo, native recovery and disposal', async ({
  page,
}) => {
  test.setTimeout(240000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts')
    const { useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { surface } = await load('engines/blend/renderer'),
      { render, output } = await load('engines/file/output'),
      reg = await load('engines/file/registry')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { markSaved } = await load('core/history/timeline')
    const { begin } = await load('services/brush'),
      { point } = await load('engines/brush/input'),
      { modify, switchTool } = await load('stores/drawing'),
      { choose } = await load('stores/brush')
    const { prepareRT } = await load('services/retouch'),
      rt = await load('stores/retouch'),
      { prepareFB } = await load('services/local'),
      fb = await load('stores/local')
    const { beginHealing } = await load('services/healing'),
      { configure, heal } = await load('stores/healing'),
      cl = await load('stores/clone'),
      { prepare: clone } = await load('services/clone')
    const { prepare } = await load('engines/patch/geometry'),
      { run } = await load('engines/patch/jobs'),
      { commit } = await load('services/patchOutput'),
      patch = await load('engines/patch/model'),
      { capture } = await load('engines/clone/source')
    const { shape } = await load('engines/selection/shapes'),
      { publish } = await load('services/smart'),
      { effect } = await load('services/advanced'),
      lib = await load('stores/library')
    const { backdrops } = await load('engines/local/cache'),
      { cache } = await load('engines/brush/tip')
    const { saveRecoveryCopies } = await load('services/autosave'),
      { storage } = await load('services/storage/database')
    const sig = new AbortController().signal,
      results = []
    const check = (v: unknown, k: string) => {
      if (!v) throw Error(k)
    }
    const size = { width: 220, height: 120 }
    const data = (): Uint8ClampedArray => {
      const g = render(tab().doc),
        p = g.getImageData(0, 0, size.width, size.height).data
      g.canvas.width = 0
      return p
    }
    const state = () => {
      const { doc, stateId } = tab()
      return {
        bytes: data(),
        stateId,
        info: JSON.stringify([
          doc.layers.map((l) => [
            l.id,
            l.name,
            l.resourceId,
            l.x,
            l.y,
            l.transform,
            l.pasteMask,
            l.localFilter,
            l.retouch,
            l.effects,
            l.visible,
          ]),
          doc.activeLayerId,
          doc.marquee,
        ]),
      }
    }
    await lib.initialize()
    const items: Brush[] = lib.library().data.items
    for (let round = 0; round < 10; round++) {
      const g = surface(size.width, size.height)
      g.fillStyle = '#7493ad'
      g.fillRect(0, 0, 220, 120)
      g.fillStyle = '#97533a'
      g.fillRect(20, 20, 42, 80)
      g.fillStyle = '#1a2636'
      for (const x of [40, 83, 121, 154]) g.fillRect(x, 73, 4, 4)
      w.add(
        createDocument(
          { ...size, name: 'Restoration ' + round, background: 'transparent' },
          resources.add(await createImageBitmap(g.canvas)),
        ),
      )
      g.canvas.width = 0
      const steps = [state()],
        times: Record<string, number> = {}
      let started = performance.now()
      const next = (name: string) => {
        check(
          tab().past.length === steps.length,
          'history ' +
            name +
            ' ' +
            tab().past.length +
            ' vs ' +
            steps.length +
            ' ' +
            heal().message,
        )
        times[name] = +(performance.now() - started).toFixed(2)
        steps.push(state())
        started = performance.now()
      }
      w.perform({ kind: 'duplicateLayer' })
      next('copy')
      w.perform({ kind: 'newLayer' })
      next('new')
      const paint = (
        tool: string,
        x: number,
        y: number,
        end = x,
        diameter = 14,
        extra: Record<string, unknown> = {},
      ) => {
        const draw = ['brush', 'pencil', 'eraser'].includes(tool)
        w.selectTool(draw ? 'brush' : tool)
        if (draw) switchTool(tool)
        const t = tab(),
          p = point({ x, y })
        if (tool === 'stamp') {
          cl.define(t, { x: 36, y: 45 })
          cl.editSlot({ scope: 'clAll', aligned: false })
        }
        if (tool.startsWith('rt')) {
          rt.setProfile({ output: 'rtDirect' })
          rt.configureRT({ mode: 'rtDesaturate', strength: 75, exposure: 55, range: 'rtAll' })
        }
        if (tool.startsWith('fb')) {
          fb.setFB({ output: 'fbDirect' })
          fb.configureFB({ strength: 80, threshold: 0 })
        }
        modify({ size: diameter, smoothing: 0, hardness: 85, opacity: 100, flow: 100, ...extra })
        const op = begin(
          t,
          false,
          p,
          undefined,
          tool === 'stamp' ? clone(t, p) : undefined,
          tool.startsWith('rt') ? prepareRT(t) : tool.startsWith('fb') ? prepareFB(t) : undefined,
        )
        op.engine.path.add(p)
        if (end !== x) op.engine.path.add(point({ x: end, y }))
        op.engine.path.finish()
        op.flush()
        check(op.commit(), 'no change ' + tool + ' ' + x)
      }
      choose('foreground', { hex: '#cc8237', alpha: 100 })
      paint('brush', 15, 35, 207, 26)
      next('brush')
      choose('foreground', { hex: '#5d1f30', alpha: 100 })
      paint('pencil', 38, 34, 93, 2)
      next('pencil')
      paint('eraser', 51, 35, 58, 5)
      next('erase')
      await lib.activate(items.find((b) => b.name === 'Grass'))
      paint('brush', 24, 104, 197, 19)
      next('library')
      lib.clearStyle()
      paint('stamp', 101, 35, 112, 15)
      next('stamp')
      for (const tool of ['healing', 'spotHealing']) {
        w.selectTool(tool)
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        if (tool === 'healing') {
          cl.define(tab(), { x: 100, y: 94 })
          cl.editSlot({ scope: 'clAll', aligned: false })
        }
        configure({
          method: tool === 'healing' ? 'hlSampled' : 'hlAuto',
          output: 'hlActive',
          scope: 'clAll',
          transparent: false,
          compare: false,
          threshold: 0,
        })
        modify({ size: 12, smoothing: 0, hardness: 100, flow: 100, opacity: 100 })
        const p = point({ x: tool === 'healing' ? 85 : 123, y: 75 }),
          op = beginHealing(tab(), p)
        op.engine.path.add(p)
        op.engine.path.finish()
        op.flush()
        await op.finish()
        next(tool)
      }
      for (const auto of [false, true]) {
        const t = tab(),
          selection = shape(size, { x: auto ? 150 : 36, y: 69, width: 12, height: 12 }),
          o: Options = {
            ...patch.defaults(),
            auto,
            grow: 0,
            feather: 0,
            scope: 'clAll',
            dx: 0,
            dy: -14,
            output: 'hlActive',
            protectAlpha: false,
          }
        const draft = { o, selection },
          snap = capture(t.doc, t.doc.activeLayerId, o.scope, 'clImage'),
          input = prepare(snap, draft)
        const req = {
          taskId: round + 1,
          sessionId: t.session,
          revision: 1,
          documentId: t.doc.id,
          sourceRevision: t.doc.revision,
          targetRevision: t.doc.revision,
          input,
        }
        if (auto) {
          const cancel = new AbortController()
          const task = run({ ...req, input: structuredClone(input) }, () => {}, cancel.signal)
          cancel.abort()
          check(
            (await task.then(
              () => false,
              () => true,
            )) && tab().doc === t.doc,
            'fill cancel',
          )
        }
        const reply = await run(req, () => {}, sig)
        commit(t, draft, reply)
        snap.clear()
        next(auto ? 'fill' : 'patch')
      }
      paint('rtDodge', 25, 35)
      next('dodge')
      paint('rtBurn', 32, 35)
      next('burn')
      paint('rtSponge', 75, 35)
      next('sponge')
      paint('fbBlur', 40, 23)
      next('blur')
      paint('fbSharpen', 41, 23)
      next('sharp')
      paint('fbSmudge', 78, 35, 99)
      next('smudge')
      paint('eraser', 111, 35, 114, 6, { target: 'drCreate', restore: false })
      next('createMask')
      paint('eraser', 120, 35, 125, 6, { target: 'smMask' })
      next('editMask')
      modify({ target: 'drPixels' })
      const t = tab()
      publish(t, 'brush', {
        ...t.doc,
        layers: t.doc.layers.map((l) => (l.id === t.doc.activeLayerId ? { ...l, x: l.x + 2 } : l)),
      })
      next('move')
      effect(tab(), { op: 'addEffect', type: 'invert' })
      next('effect')
      const final = tab(),
        file = await serialize(final.doc, final.view, sig)
      times.save = +(performance.now() - started).toFixed(2)
      w.maintain(final.session, (v: Tab) => markSaved(v, final, Date.now()))
      check(!tab().doc.dirty, 'saved dirty')
      const verify = (i: number, k: string) => {
        const a = steps[i]!,
          b = state()
        check(a.stateId === b.stateId && a.info === b.info, k + ' state ' + i)
        check(
          a.bytes.every((v, j) => v === b.bytes[j]),
          k + ' rgba ' + i,
        )
        check(tab().doc.dirty === (i !== steps.length - 1), k + ' dirty ' + i)
      }
      for (let i = steps.length - 2; i >= 0; i--) {
        w.history('undo')
        verify(i, 'undo')
      }
      for (let i = 1; i < steps.length; i++) {
        w.history('redo')
        verify(i, 'redo')
      }
      w.history('undo')
      w.perform({ kind: 'newLayer' })
      check(!tab().future.length && tab().doc.dirty, 'fork')
      w.close(tab().doc.id)
      const reopened = await deserialize(file.file, sig)
      w.add(reopened.doc)
      const bytes = steps.at(-1)!.bytes
      check(
        data().every((v, i) => v === bytes[i]),
        'archive',
      )
      const encoded = await output(tab().doc, reg.defaults('png', 72), sig)
      check(encoded.blob.size > 0, 'png')
      if (!round) {
        w.selectTool('fbSmudge')
        fb.setFB({ output: 'fbDirect' })
        const source = tab(),
          p = point({ x: 56, y: 33 }),
          op = begin(source, false, p, undefined, undefined, prepareFB(source, true))
        op.engine.path.add(p)
        op.engine.path.finish()
        op.flush(Infinity, true)
        check(op.doc && tab().doc === source.doc, 'preview isolation')
        await saveRecoveryCopies()
        const rows = await storage.list('recovery')
        check(
          rows.every((v: { stateId: string }) => v.stateId === source.stateId),
          'temporary saved',
        )
        op.cancel()
      }
      w.selectTool('hand')
      w.close(tab().doc.id)
      await new Promise(requestAnimationFrame)
      const heap = Math.round(
        ((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize ?? 0) / 1048576,
      )
      const stats = {
        round,
        states: steps.length,
        images: resources.count,
        tips: cache.bytes,
        filter: backdrops.used,
        heap,
        times,
      }
      check(!stats.images && !stats.tips && !stats.filter, 'leak ' + JSON.stringify(stats))
      results.push(stats)
    }
    return results
  })
  console.log('MASTER_HISTORY', JSON.stringify(result))
  expect(result).toHaveLength(10)
})
