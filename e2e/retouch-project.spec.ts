import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Options } from '../src/engines/patch/model'
for (const filters of [false, true])
  test(
    filters
      ? 'Filter integration · duplicate, repair, retouch, filter stack, mask, save and exports'
      : 'Spot healing, patch, dodge, burn, saturation mask, editable project and exports',
    async ({ page: p }) => {
      test.setTimeout(150000)
      await p.goto('/')
      const n = await p.evaluate(async (filters) => {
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
          { beginHealing } = await load('services/healing'),
          { configure } = await load('stores/healing')
        const { point } = await load('engines/brush/input'),
          { modify } = await load('stores/drawing')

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
          g.fillStyle = '#8098a0'
          g.fillRect(0, 0, width, height)
          g.fillStyle = '#713120'
          g.fillRect(48, 52, 34, 58)
          g.fillStyle = '#151515'
          g.fillRect(143, 84, 20, 22)
          g.fillRect(91, 90, 4, 4)
          g.fillRect(239, 90, 4, 4)
          g.clearRect(221, 135, 12, 12)
          g.clearRect(218, 118, 12, 12)
          g.fillStyle = 'rgba(120,140,146,0.5)'
          g.fillRect(218, 118, 12, 12)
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

        const { prepareRT, editRetouch } = await load('services/retouch'),
          { configureRT, setProfile, updateRT, currentRT } = await load('stores/retouch')
        const base = tab(),
          original = bytes()
        const same = (v: Uint8ClampedArray) => {
          const data = bytes()
          return data.every((n, i) => v[i] === n)
        }
        if (filters) {
          w.perform({ kind: 'duplicateLayer' })
          w.edit(base.doc.activeLayerId, { visible: false })
        }
        const raster = tab().doc.activeLayerId
        w.selectTool('spotHealing')
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        configure({
          scope: 'clAll',
          output: 'hlRetouch',
          method: 'hlAuto',
          transparent: false,
          threshold: 0,
        })
        modify({ size: 14, hardness: 100, flow: 100, opacity: 100, smoothing: 0 })
        const pos = point({ x: 241, y: 92 }),
          spot = beginHealing(tab(), pos)
        spot.engine.path.add(pos)
        spot.engine.path.finish()
        spot.flush()
        await spot.finish()
        check(
          rgba(241, 92) !== rgba(241, 92, base),
          'spot ' + (await load('stores/healing')).heal().message,
        )
        await patch({ output: 'hlRetouch', scope: 'clAll', dx: 48, color: 0, feather: 2 })
        check(rgba(150, 90) !== rgba(150, 90, base), 'patch')
        const pre = bytes()
        const dab = (x: number, y: number, alt = false) => {
          const t = tab(),
            pt = point({ x, y }),
            rt = prepareRT(t, alt)
          if (!rt) return false
          const task = begin(t, false, pt, undefined, undefined, rt)
          task.engine.path.add(pt)
          task.engine.path.finish()
          task.flush()
          const result = task.commit()
          check(tab().past.length === t.past.length + Number(result), 'one entry')
          return result
        }
        w.selectTool('rtDodge')
        setProfile({ output: 'rtGray' })
        editRetouch(tab(), 'rtCreate')
        check(same(pre), 'neutral')
        configureRT({ exposure: 0 })
        check(!dab(82, 117), 'zero')
        configureRT({ exposure: 20 })
        modify({ size: 46, hardness: 100, opacity: 100, flow: 100 })
        const count = tab().doc.layers.length
        check(dab(85, 117) && tab().doc.layers.length === count, 'gray brush')
        check(Number(rgba(85, 117).split(',')[0]) > 128, 'gray light')
        check(dab(170, 119, true) && tab().doc.layers.length === count + 1, 'opposite')
        check(Number(rgba(170, 119).split(',')[0]) < 128, 'gray dark')
        const before = bytes()
        w.selectTool('rtSponge')
        setProfile({ output: 'rtMask' })
        modify({ size: 120, flow: 100, hardness: 100 })
        configureRT({ strength: 100, mode: 'rtDesaturate' })
        apply(tab(), shape(s, { x: 188, y: 95, width: 72, height: 75 }))
        check(dab(219, 132), 'sponge')
        const after = bytes()
        for (let i = 0; i < after.length; i++) {
          const x = (i >> 2) % width,
            y = Math.floor((i >> 2) / width)
          if (x < 188 || x >= 260 || y < 95 || y >= 170 || i % 4 === 3)
            check(after[i] === before[i], 'selection / alpha ' + i)
        }
        check(rgba(222, 122).split(',')[3] === '128', 'alpha')
        check(rgba(216, 114).split(',')[0] === rgba(216, 114).split(',')[1], 'desaturate')
        configureRT({ strength: 25, skin: true, samples: ['#805f51'] })
        editRetouch(tab(), 'rtChange')
        check(!same(after), 'reapply')
        const { prepareFB, editFB } = await load('services/local'),
          { configureFB, setFB, currentFB } = await load('stores/local')
        function paint(tool: string, x: number, y: number, output: string, move = 0) {
          w.selectTool(tool)
          setFB({ output })
          configureFB({ strength: 85, threshold: 0, radius: 3 })
          modify({ size: 32, hardness: 75, smoothing: 0 })
          const t = tab(),
            p = point({ x, y }),
            task = begin(t, false, p, undefined, undefined, prepareFB(t))
          task.engine.path.add(p)
          if (move) task.engine.path.add(point({ x: x + move, y }))
          task.engine.path.finish()
          task.flush()
          check(task.commit() && tab().past.length === t.past.length + 1, tool + ' ' + output)
        }
        if (filters) {
          record(tab(), 'selNew', { active: undefined })
          const start = bytes()
          paint('fbBlur', 82, 70, 'fbLocal')
          check(!same(start), 'blur')
          const low = bytes()
          configureFB({ radius: 7 })
          editFB(tab(), 'fbChange')
          check(!same(low), 'radius')
          const blurred = bytes()
          paint('fbSharpen', 82, 70, 'fbLocal')
          check(!same(blurred), 'sharp')
          const top = tab().doc.activeLayerId
          w.selectLayer(raster)
          const a = bytes()
          paint('fbSmudge', 74, 70, 'fbDirect', 18)
          check(!same(a), 'smear')
          w.selectLayer(top)
          const originalId = layer(tab()).resourceId
          paint('fbBlur', 95, 70, 'fbMask')
          paint('fbSharpen', 95, 70, 'fbMask')
          paint('fbSmudge', 89, 70, 'fbMask', 12)
          check(layer(tab()).resourceId === originalId, 'mask modified resource')
        }
        const saved = bytes()
        updateRT({ view: 'rtWarning', rgb: true, threshold: 28 })
        for (let i = 0; i < 3; i++) w.history('undo')
        for (let i = 0; i < 3; i++) w.history('redo')
        check(same(saved), 'redo chain')
        check(
          original.every((v, i) => v === pre[i] || i % 4 !== 3),
          'alpha',
        )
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
        const jpg = await output(tab().doc, reg.defaults('jpeg', 72), sig)
        check(jpg.blob.size > 100 && jpg.blob.type === 'image/jpeg', 'jpeg')
        const layers = tab().doc.layers.filter((l) => l.retouch).length
        check(layer(tab()).pasteMask?.pixels?.count > 0, 'restore mask')
        if (filters) {
          check(tab().doc.layers.filter((l) => l.localFilter).length === 2, 'filter count')
          editFB(tab(), 'fbLoad')
          check(currentFB().settings.tool === 'fbSharpen', 'reopen sharp')
          configureFB({ strength: 0 })
          editFB(tab(), 'fbChange')
          check(!same(saved), 'live settings')
          w.history('undo')
          check(same(saved), 'restore live settings')
          const blur = tab().doc.layers.find((l) => l.localFilter?.settings.tool === 'fbBlur')!
          w.selectLayer(blur.id)
          editFB(tab(), 'fbLoad')
          check(currentFB().settings.radius === 7, 'blur radius')
          configureFB({ radius: 1 })
          editFB(tab(), 'fbChange')
          check(!same(saved), 'edit blur')
          w.close(tab().doc.id)
          return layers
        }
        editRetouch(tab(), 'rtLoad')
        check(
          currentRT().settings.samples[0] === '#805f51' && currentRT().settings.strength === 25,
          'settings',
        )
        configureRT({ strength: 100, skin: false })
        editRetouch(tab(), 'rtChange')
        check(same(after), 'reapply after reopen')
        record(tab(), 'selNew', { active: undefined })
        editRetouch(tab(), 'rtEdit')
        check(same(before), 'reset mask')
        w.history('undo')
        check(same(after), 'undo reset')
        w.close(tab().doc.id)
        return layers
      }, filters)
      expect(n).toBe(3)
    },
  )
