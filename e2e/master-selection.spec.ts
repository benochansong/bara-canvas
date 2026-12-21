import { expect, test } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Mask } from '../src/engines/selection/mask'
test('Master · 14 editing tools × 10 selection states preserve every excluded byte', async ({
  page,
}) => {
  test.setTimeout(150000)
  await page.goto('/')
  const summary = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState(),
      { getTab, record } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model'),
      { surface } = await load('engines/blend/renderer'),
      { render } = await load('engines/file/output')
    const { begin } = await load('services/brush'),
      { point } = await load('engines/brush/input'),
      { modify, switchTool, profile } = await load('stores/drawing'),
      { choose } = await load('stores/brush')
    const { prepareRT } = await load('services/retouch'),
      rt = await load('stores/retouch'),
      { prepareFB } = await load('services/local'),
      fb = await load('stores/local')
    const { beginHealing } = await load('services/healing'),
      { configure, heal } = await load('stores/healing'),
      cl = await load('stores/clone'),
      { prepare: clone } = await load('services/clone'),
      { magic } = await load('services/magicEraser')
    const { prepare } = await load('engines/patch/geometry'),
      { run } = await load('engines/patch/jobs'),
      { commit } = await load('services/patchOutput'),
      patch = await load('engines/patch/model'),
      { capture } = await load('engines/clone/source')
    const { shape } = await load('engines/selection/shapes'),
      { at, build, invert, pixels, combine } = await load('engines/selection/mask'),
      { raster } = await load('engines/lasso/raster'),
      { feather } = await load('engines/selection/filters')
    const size = { width: 80, height: 80 },
      box = { x: 33, y: 34, width: 12, height: 14 },
      rect = shape(size, box)
    const masks: (Mask | undefined)[] = [
      undefined,
      build(size),
      build(size, 255),
      rect,
      shape(size, box, true),
      raster(
        size,
        [
          { x: 32, y: 34 },
          { x: 46, y: 32 },
          { x: 45, y: 44 },
          { x: 38, y: 48 },
        ].map((p) => ({ ...p, k: 'line' })),
        { aa: true, rule: 'evenodd', radius: 0 },
      ),
      feather(rect, 3),
      build(size, 128),
      pixels(size, { x: 0, y: 0, ...size }, (x: number, y: number) =>
        x < 36 || x >= 45 ? 0 : [64, 128, 192, 255][(x + y) % 4],
      ),
      invert(shape(size, { x: 42, y: 31, width: 26, height: 19 })),
    ]
    const g = surface(80, 80)
    g.fillStyle = '#7296cd'
    g.fillRect(0, 0, 80, 80)
    g.fillStyle = '#662f20'
    g.fillRect(37, 36, 6, 7)
    g.fillStyle = '#ab7741'
    g.fillRect(5, 4, 20, 26)
    w.add(
      createDocument(
        { ...size, name: 'Matte', background: 'transparent' },
        resources.add(await createImageBitmap(g.canvas)),
      ),
    )
    const data = (): Uint8ClampedArray => render(tab().doc).getImageData(0, 0, 80, 80).data
    const original = data()
    w.close(tab().doc.id)
    choose('foreground', { hex: '#ff3300', alpha: 100 })
    let cases = 0,
      excluded = 0
    for (const tool of [
      'brush',
      'pencil',
      'eraser',
      'backgroundEraser',
      'magicEraser',
      'stamp',
      'healing',
      'patchTool',
      'rtDodge',
      'rtBurn',
      'rtSponge',
      'fbBlur',
      'fbSharpen',
      'fbSmudge',
    ]) {
      w.add(
        createDocument(
          { ...size, name: tool, background: 'transparent' },
          resources.add(await createImageBitmap(g.canvas)),
        ),
      )
      const draw = ['brush', 'pencil', 'eraser', 'backgroundEraser', 'magicEraser'].includes(tool)
      w.selectTool(draw ? 'brush' : tool)
      if (draw) switchTool(tool)
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      if (tool.startsWith('rt')) {
        rt.setProfile({ output: 'rtDirect' })
        rt.configureRT({ range: 'rtAll', strength: 85, exposure: 50, mode: 'rtDesaturate' })
      }
      if (tool.startsWith('fb')) {
        fb.setFB({ output: 'fbDirect' })
        fb.configureFB({ threshold: 0, strength: 85 })
      }
      modify({ size: 24, smoothing: 0, hardness: 80, flow: 100, opacity: 100 })
      for (const [j, m] of masks.entries()) {
        record(tab(), 'selNew', { active: m })
        const t = tab(),
          p = point({ x: 39.5, y: 40.5 }),
          name = tool + '/' + j,
          empty = !!m && !m.count
        if (tool === 'patchTool') {
          const selection = m ? combine(rect, m, 'intersect') : rect
          if (selection.count) {
            const o = {
                ...patch.defaults(),
                grow: 0,
                feather: 0,
                dx: -24,
                dy: -24,
                output: 'hlActive',
                color: 0,
              },
              draft = { selection, o },
              snap = capture(t.doc, t.doc.activeLayerId, 'clCurrent', 'clImage'),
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
              new AbortController().signal,
            )
            commit(t, draft, reply)
            snap.clear()
          }
        } else {
          if (tool === 'stamp' || tool === 'healing') {
            cl.define(t, { x: 16, y: 15 })
            cl.editSlot({ aligned: false })
          }
          if (tool === 'healing')
            configure({
              output: 'hlActive',
              method: 'hlSampled',
              scope: 'clCurrent',
              threshold: 0,
              compare: false,
            })
          const region =
            tool === 'magicEraser' ? (await magic(t, p, profile()).run()).mask : undefined
          const op =
            tool === 'healing'
              ? beginHealing(t, p)
              : begin(
                  t,
                  false,
                  p,
                  region,
                  tool === 'stamp' ? clone(t, p) : undefined,
                  tool.startsWith('rt')
                    ? prepareRT(t)
                    : tool.startsWith('fb')
                      ? prepareFB(t)
                      : undefined,
                )
          op.engine.path.add(p)
          if (tool === 'fbSmudge') op.engine.path.add(point({ x: 51.5, y: 40.5 }))
          op.engine.path.finish()
          op.flush()
          if (tool === 'healing') await op.finish()
          else op.commit()
        }
        const bytes = data()
        let changed = 0
        for (let k = 0; k < bytes.length; k++) {
          const off = m && !at(m, (k >> 2) % 80, Math.floor(k / 320))
          if (off) excluded++
          if (original[k] === bytes[k]) continue
          if (off) throw Error(name + ' outside at ' + k)
          changed++
        }
        if (!changed !== empty || tab().past.length !== t.past.length + Number(!empty))
          throw Error(
            name +
              ' changed ' +
              changed +
              ' history ' +
              tab().past.length +
              '/' +
              t.past.length +
              ' ' +
              heal().message,
          )
        if (!empty) w.history('undo')
        if (!data().every((v, i) => v === original[i])) throw Error(name + ' undo')
        cases++
      }
      w.close(tab().doc.id)
    }
    return { cases, excluded }
  })
  console.log('MASTER_SELECTION', JSON.stringify(summary))
  expect(summary.cases).toBe(140)
})
