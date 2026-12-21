import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Brush } from '../src/engines/library/definition'
test('Master · ink, icon, starlight, retouch, patterned 4K and repeated sessions with real codecs', async ({
  page,
}) => {
  test.setTimeout(300000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts'),
      { useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState()
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { surface } = await load('engines/blend/renderer'),
      { render, output } = await load('engines/file/output'),
      reg = await load('engines/file/registry')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { begin } = await load('services/brush'),
      { point } = await load('engines/brush/input'),
      { modify, switchTool } = await load('stores/drawing'),
      { choose } = await load('stores/brush')
    const { prepareRT } = await load('services/retouch'),
      rt = await load('stores/retouch'),
      { prepareFB } = await load('services/local'),
      fb = await load('stores/local')
    const { beginHealing } = await load('services/healing'),
      { configure } = await load('stores/healing'),
      cl = await load('stores/clone'),
      { prepare: clone } = await load('services/clone')
    const { prepare } = await load('engines/patch/geometry'),
      { run } = await load('engines/patch/jobs'),
      { commit } = await load('services/patchOutput'),
      patch = await load('engines/patch/model'),
      { capture } = await load('engines/clone/source')
    const { shape } = await load('engines/selection/shapes'),
      { effect } = await load('services/advanced'),
      lib = await load('stores/library')
    const { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const check = (ok: unknown, k: string) => {
      if (!ok) throw Error(tab().doc.name + ' ' + k)
    }
    const frame = () => new Promise(requestAnimationFrame),
      sig = new AbortController().signal
    const color = (hex: string) => choose('foreground', { hex, alpha: 100 })
    const data = (t: Tab = tab()): Uint8ClampedArray => {
      const g = render(t.doc),
        v = g.getImageData(0, 0, t.doc.width, t.doc.height).data
      g.canvas.width = 0
      return v
    }
    await lib.initialize()
    const style = async (name: string, custom = false) => {
      w.selectTool('brush')
      const b = structuredClone(
        lib.library().data.items.find((b: Brush) => b.name === name),
      ) as Brush
      if (custom) {
        b.builtIn = false
        b.name = 'Night sparks'
        b.id = crypto.randomUUID()
        b.material.scatter.on = true
        b.material.colors.on = true
        b.material.colors.brightness = 18
        check(await lib.saveBrush(b, {}, true), 'preset save')
      } else await lib.activate(b)
      check(lib.library().active?.brush.name === b.name, 'activate ' + name)
    }
    const draw = (
      tool: string,
      x: number,
      y: number,
      size: number,
      end = x,
      dy = y,
      extra: Record<string, unknown> = {},
    ) => {
      const drawing = ['brush', 'pencil', 'eraser'].includes(tool)
      w.selectTool(drawing ? 'brush' : tool)
      if (drawing) switchTool(tool)
      const t = tab(),
        p = point({ x: x + 0.5, y: y + 0.5 })
      if (tool === 'stamp') {
        cl.define(t, { x: 36.5, y: 45.5 })
        cl.editSlot({ scope: 'clCurrent', aligned: false })
      }
      if (tool.startsWith('rt')) {
        rt.setProfile({ output: 'rtDirect' })
        rt.configureRT({ mode: 'rtDesaturate', strength: 65, exposure: 40, range: 'rtAll' })
      }
      if (tool.startsWith('fb')) {
        fb.setFB({ output: 'fbDirect' })
        fb.configureFB({ strength: 90, threshold: 0, ...extra })
      }
      modify({
        size,
        smoothing: 0,
        hardness: 90,
        opacity: 100,
        flow: 100,
        ...(drawing ? extra : {}),
      })
      const op = begin(
        t,
        false,
        p,
        undefined,
        tool === 'stamp' ? clone(t, p) : undefined,
        tool.startsWith('rt') ? prepareRT(t) : tool.startsWith('fb') ? prepareFB(t) : undefined,
      )
      op.engine.path.add(p)
      if (end !== x || dy !== y) op.engine.path.add(point({ x: end + 0.5, y: dy + 0.5 }))
      op.engine.path.finish()
      op.flush()
      check(op.commit(), tool + ' ' + x + ',' + y)
    }
    const start = async (name: string, width: number, height: number, photo = false) => {
      const g = surface(width, height)
      if (photo) {
        g.fillStyle = '#b67341'
        g.fillRect(0, 0, width, height)
        g.fillStyle = '#be7e4c'
        for (let j = 0; j < height; j += 16) g.fillRect(0, j, width, 4)
        g.fillStyle = '#865637'
        g.fillRect(30, 12, 20, 52)
        for (const x of [82, 120, 153]) {
          g.fillStyle = x === 120 ? '#ffffff' : '#111111'
          g.fillRect(x, 73, 5, 5)
        }
        g.fillStyle = '#6b473a'
        g.fillRect(193, 40, 3, 69)
      }
      w.add(
        createDocument(
          { width, height, name, background: 'transparent' },
          resources.add(await createImageBitmap(g.canvas)),
        ),
      )
      g.canvas.width = 0
      w.perform({ kind: photo ? 'duplicateLayer' : 'newLayer' })
    }
    const results: (number | string)[][] = []
    const finish = async (format = 'png', exact = false) => {
      const t = tab(),
        ref = data(),
        start = performance.now()
      const file = await serialize(t.doc, t.view, sig),
        saved = performance.now(),
        restored = await deserialize(file.file, sig),
        loaded = performance.now()
      const d = data({ ...t, doc: restored.doc })
      check(d.length === ref.length && ref.every((v, i) => v === d[i]), 'archive RGBA')
      check(
        restored.doc.layers.map((l: { id: string }) => l.id).join() ===
          t.doc.layers.map((l) => l.id).join(),
        'layers',
      )
      releaseDoc(restored.doc)
      const before = performance.now(),
        out = await output(t.doc, reg.defaults(format, 72), sig),
        end = performance.now(),
        bitmap = await createImageBitmap(out.blob)
      check(bitmap.width === t.doc.width && bitmap.height === t.doc.height, 'dimensions')
      if (exact) {
        const g = surface(bitmap.width, bitmap.height)
        g.drawImage(bitmap, 0, 0)
        const bytes = g.getImageData(0, 0, bitmap.width, bitmap.height).data
        check(
          bytes.every((v: number, i: number) => v === ref[i]),
          'PNG bytes',
        )
        g.canvas.width = 0
      }
      if (t.doc.name === 'A3') {
        for (const bg of ['black', 'white']) {
          const g = surface(bitmap.width, bitmap.height)
          g.fillStyle = bg
          g.fillRect(0, 0, bitmap.width, bitmap.height)
          g.drawImage(bitmap, 0, 0)
          check(
            g
              .getImageData(0, 0, bitmap.width, bitmap.height)
              .data.some((v: number, i: number) => i % 4 !== 3 && v > 0 && v < 255),
            'backdrop',
          )
          g.canvas.width = 0
        }
      }
      bitmap.close()
      results.push([
        t.doc.name,
        t.doc.width,
        t.past.length,
        file.file.size,
        Math.round(saved - start),
        Math.round(loaded - saved),
        format,
        Math.round(end - before),
      ])
      w.close(t.doc.id)
    }

    await start('A1', 2048, 2048)
    color('#12304a')
    await style('Ink Pen')
    draw('brush', 360, 320, 36, 820, 520)
    draw('brush', 820, 520, 36, 360, 710)
    lib.clearStyle()
    w.perform({ kind: 'newLayer' })
    color('#319bca')
    draw('brush', 400, 512, 300, 676)
    w.perform({ kind: 'lock', key: 'alphaLock', value: true })
    color('#11718c')
    draw('brush', 460, 612, 140, 760)
    w.perform({ kind: 'lock', key: 'alphaLock', value: false })
    draw('rtDodge', 441, 483, 65)
    draw('rtBurn', 493, 530, 80)
    draw('fbSmudge', 487, 528, 56, 502, 597)
    color('#91b3be')
    draw('pencil', 464, 545, 5, 530, 556)
    draw('fbSharpen', 493, 550, 110)
    await finish()
    await start('A2', 64, 64)
    w.zoom(16)
    ;(await load('stores/precision')).configure({ pixels: true, extras: true })
    color('#184567')
    draw('pencil', 8, 8, 1, 55, 55)
    draw('pencil', 8, 55, 1, 55, 8)
    color('#f69b30')
    draw('pencil', 13, 31, 3, 52)
    draw('eraser', 14, 31, 1, 14, 31, { rubber: 'pencil' })
    w.perform({ kind: 'duplicateLayer' })
    await finish('png', true)
    await start('A3', 512, 512)
    await style('Star Scatter', true)
    color('#63beeb')
    draw('brush', 60, 240, 40, 470)
    lib.clearStyle()
    color('#2ac7d5')
    draw('brush', 43, 239, 12, 470)
    color('#ee5013')
    draw('brush', 132, 240, 18)
    draw('fbSmudge', 132, 240, 32, 183)
    draw('fbBlur', 108, 240, 45)
    effect(tab(), { op: 'addEffect', type: 'invert' })
    await finish()
    for (const [name, width, height] of [
      ['B1', 768, 512],
      ['C3', 3840, 2160],
    ] as const) {
      await start(name, width, height, true)
      if (name === 'C3') {
        await style('Grass')
        color('#64803c')
        draw('brush', 10, 140, 28, 305)
        lib.clearStyle()
        draw('stamp', 55, 58, 15)
      }
      for (const tool of ['spotHealing', 'healing']) {
        w.selectTool(tool)
        await frame()
        await frame()
        if (tool === 'healing') {
          cl.define(tab(), { x: 103, y: 43 })
          cl.editSlot({ aligned: false })
        }
        configure({
          method: tool === 'healing' ? 'hlSampled' : 'hlAuto',
          output: 'hlActive',
          scope: 'clCurrent',
          threshold: 0,
          compare: false,
        })
        modify({ size: 14, flow: 100, opacity: 100, hardness: 90 })
        const p = point({ x: tool === 'healing' ? 122 : 84, y: 75 }),
          t = tab(),
          op = beginHealing(t, p)
        op.engine.path.add(p)
        op.engine.path.finish()
        op.flush()
        await op.finish()
        check(tab().past.length === t.past.length + 1, tool)
      }
      w.selectTool('patchTool')
      const t = tab(),
        selection = shape({ width, height }, { x: 149, y: 69, width: 13, height: 13 }),
        o = { ...patch.defaults(), grow: 0, feather: 0, dx: 0, dy: -16, output: 'hlActive' },
        draft = { selection, o }
      const snap = capture(t.doc, t.doc.activeLayerId, 'clCurrent', 'clImage'),
        input = prepare(snap, draft)
      const reply = await run(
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
      commit(t, draft, reply)
      snap.clear()
      check(tab().past.length === t.past.length + 1, 'patch')
      draw('rtDodge', 65, 36, 20)
      draw('rtBurn', 65, 45, 20)
      draw('rtSponge', 90, 45, 22)
      draw('fbBlur', 65, 81, 24, 65, 81, { blur: 'fbSurface', radius: 4 })
      draw('fbSharpen', 194, 75, 26)
      if (name === 'C3') {
        effect(tab(), { op: 'addEffect', type: 'invert' })
        const a = tab().stateId
        for (const op of ['undo', 'redo']) for (let i = 0; i < 4; i++) w.history(op)
        check(tab().stateId === a, 'timeline')
      }
      await finish(name === 'B1' ? 'jpeg' : 'png')
    }
    await start('C4', 512, 512)
    for (let i = 0; i < 108; i++) {
      color(i % 2 ? '#e09827' : '#3865d2')
      draw(
        i % 3 ? 'brush' : 'pencil',
        10 + (i % 18) * 25,
        10 + Math.floor(i / 18) * 34,
        i % 3 ? 18 : 2,
      )
      if (i % 9 === 0) {
        w.zoom(1 + (i % 7))
        w.selectTool('brush')
        const op = begin(tab())
        op.engine.path.add(point({ x: 10, y: 11 }))
        op.flush(Infinity, true)
        op.cancel()
        check(op.ended, 'cancel')
        await frame()
      }
    }
    color('#4812b3')
    draw('brush', 36, 45, 36)
    draw('stamp', 412, 365, 28)
    await finish()
    return results
  })
  console.log('MASTER_SCENES', JSON.stringify(result))
  expect(result).toHaveLength(6)
})
