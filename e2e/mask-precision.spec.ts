import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Mask precision A–E · composites, transformed ink, selection, Apply, lossless project and PNG', async ({
  page,
}) => {
  test.setTimeout(150000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const scenes = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState()
    const { getTab, record } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { layer } = await load('services/layerMask'),
      l = () => layer(tab()),
      m = () => l().pasteMask
    const { createDocument } = await load('core/document/model'),
      { shape } = await load('engines/selection/shapes'),
      { at, combine } = await load('engines/selection/mask')
    const { addMask, bake, loadMask } = await load('services/masks'),
      { askTransfer } = await load('services/maskTransfer')
    const { startDraft, draft, displayDraft, changeDraft, changeAppearance, applyDraft } =
      await load('services/maskEditor')
    const { numeric } = await load('engines/masks/geometry'),
      { coverage, inDocument } = await load('engines/clipboard/mask')
    const { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer'),
      { defaults } = await load('engines/file/registry')
    const { render, output } = await load('engines/file/output'),
      { serialize, deserialize } = await load('engines/file/project/io')
    const { releaseDoc } = await load('engines/file/importer'),
      { begin } = await load('services/brush'),
      { point } = await load('engines/brush/input')
    const { modify } = await load('stores/drawing'),
      { choose } = await load('stores/brush')
    const check = (ok: unknown, msg: string) => {
      if (!ok) throw Error(tab().doc.name + ' ' + msg)
    }
    const wait = async () => {
      const now = performance.now()
      while (draft()?.pending && performance.now() - now < 15000)
        await new Promise((r) => setTimeout(r, 20))
      check(draft() && !draft().pending, 'preview')
    }
    const sig = new AbortController().signal,
      rows = [],
      size = { width: 240, height: 160 },
      g = surface(240, 160)
    const rgba = (d = tab().doc): Uint8ClampedArray => {
      const ctx = render(d),
        out = ctx.getImageData(0, 0, 240, 160).data
      ctx.canvas.width = 0
      return out
    }
    const circle = (r: number) =>
      shape(size, { x: 120 - r, y: 80 - r, width: 2 * r, height: 2 * r }, true)
    const sky = shape(size, { x: 0, y: 0, width: 240, height: 54 })
    const dot = (x: number, y: number, r: number, color: string) => {
      g.fillStyle = color
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
    for (const name of ['A portrait', 'B skyline', 'C icon', 'D ring', 'E sunset']) {
      const key = name[0]
      g.fillStyle = '#8a3828'
      g.fillRect(0, 0, 240, 160)
      let selection = circle(52)
      if (key === 'A') {
        dot(120, 80, 52, '#d0936c')
        dot(120, 55, 31, '#f6c2aa')
        dot(110, 52, 3, 'black')
        dot(130, 52, 3, 'black')
      } else if (key === 'B') {
        g.fillStyle = '#2258af'
        g.fillRect(0, 0, 240, 54)
        g.fillStyle = '#ecbe93'
        for (let i = 0; i < 14; i++) g.fillRect(6 + i * 18, 62, 10, 64)
        selection = sky
      } else if (key === 'C') {
        dot(120, 80, 52, '#3679bc')
        dot(120, 80, 27, '#f7b246')
      } else if (key === 'D') {
        dot(120, 80, 52, '#fac869')
        dot(120, 80, 42, '#372920')
        selection = combine(selection, circle(42), 'subtract')
      } else {
        g.fillStyle = '#de5545'
        g.fillRect(0, 0, 240, 90)
        dot(168, 48, 28, '#ffe482')
      }
      const doc = createDocument(
        { ...size, name, background: 'transparent' },
        resources.add(await createImageBitmap(g.canvas)),
      )
      g.fillStyle = key === 'D' ? '#ffffff' : '#09315c'
      g.fillRect(0, 0, 240, 160)
      if (key === 'E') dot(196, 40, 20, '#149ef3')
      const dest = crypto.randomUUID()
      doc.layers.splice(1, 0, {
        ...doc.layers[1],
        id: dest,
        resourceId: resources.add(await createImageBitmap(g.canvas)),
        name: 'Base',
      })
      w.add(doc)
      if (key === 'E') addMask(tab(), 'lmReveal')
      else {
        record(tab(), 'selNew', { active: selection })
        addMask(tab(), key === 'B' ? 'lmHideSelection' : 'lmShowSelection')
        record(tab(), 'selClear', { active: undefined })
      }
      const old = tab(),
        origin = m(),
        initial = rgba(),
        n = old.past.length,
        resource = l().resourceId
      startDraft(
        tab(),
        key === 'E' ? 'mxGradient' : key === 'C' ? 'mxTransform' : 'mxRefine',
        false,
      )
      if (key === 'A') {
        changeAppearance(tab(), 'feather', 2)
        changeAppearance(tab(), 'density', 85)
        displayDraft({ compare: 'mxVertical' })
      } else if (key === 'B') {
        changeDraft({ edges: { ...draft().edges, shift: -10 } })
        changeAppearance(tab(), 'feather', 1)
      } else if (key === 'C') {
        let mask = numeric(l(), m(), 'sx', 125)
        mask = numeric(l(), mask, 'sy', 75)
        mask = numeric(l(), mask, 'rotation', 25)
        mask = numeric(l(), mask, 'flipX', 1)
        changeDraft({ mask })
      } else if (key === 'D') {
        changeDraft({ edges: { ...draft().edges, contrast: 45, contract: 1 } })
        displayDraft({ preview: 'mxOnBlack' })
        await new Promise(requestAnimationFrame)
        displayDraft({ preview: 'mxOnWhite' })
      } else {
        changeDraft({
          gradient: {
            ...draft().gradient,
            start: { x: 12, y: 65 },
            end: { x: 218, y: 106 },
            reverse: true,
          },
        })
        changeAppearance(tab(), 'density', 82)
        changeAppearance(tab(), 'feather', 2.5)
      }
      await wait()
      check(tab().doc === old.doc && tab().stateId === old.stateId, 'preview document')
      check(m() === origin, 'preview mask')
      check(
        rgba().every((v, i) => v === initial[i]),
        'preview RGBA',
      )
      applyDraft()
      check(tab().past.length === n + 1 && l().resourceId === resource, 'atomic apply')
      const ref = rgba()
      check(
        ref.some((v, i) => v !== initial[i]),
        'visible edit',
      )
      const read = () => coverage(inDocument(l(), m()))
      if (key === 'A') {
        check(m().pixels === origin.pixels && m().density === 0.85 && m().feather === 2, 'preserve')
        await loadMask(tab(), 'replace', false)
        check(at(tab().doc.marquee!.active, 0, 0) === 0, 'raw')
        await loadMask(tab(), 'replace', true)
        check(at(tab().doc.marquee!.active, 0, 0) === 38, 'effective')
        record(tab(), 'selClear', { active: undefined })
        const before = m()
        await bake(tab())
        check(!m() && rgba().every((v, i) => Math.abs(v - ref[i]!) <= 1), 'bake')
        w.history('undo')
        check(m().id === before.id && m().density === 0.85 && m().feather === 2, 'restore')
        w.selectLayer(dest)
        const { publish } = await load('services/smart')
        const d = tab().doc
        publish(tab(), 'moveLayer', {
          ...d,
          layers: d.layers.map((row) => (row.id === dest ? { ...row, visible: false } : row)),
        })
        check(rgba()[3] === 38, 'change background')
        w.history('undo')
        w.selectLayer(doc.activeLayerId)
      } else if (key === 'B') {
        check(read()(120, 51) < 0.02 && read()(120, 59) > 0.98, 'skyline')
      } else if (key === 'C') {
        const first = m()
        askTransfer(tab(), 'mxDuplicate', dest)
        check(m().id !== first.id && m().pixels === first.pixels, 'independent id')
        w.selectTool('brush')
        modify({ size: 16, flow: 100, opacity: 100, hardness: 100, smoothing: 0 })
        choose('foreground', { hex: '#000000', alpha: 100 })
        const op = begin(tab())
        op.engine.path.add(point({ x: 131.5, y: 82.5 }))
        op.engine.path.finish()
        op.flush()
        check(op.commit(), 'paint')
        const r = read()
        check(
          r(131.5, 82.5) === 0 &&
            r(136.5, 82.5) === 0 &&
            r(131.5, 87.5) === 0 &&
            r(142.5, 82.5) === 1 &&
            r(131.5, 93.5) === 1,
          'document brush footprint',
        )
        check(coverage(first)(131.5, 82.5) === 1, 'source untouched')
      } else if (key === 'D') {
        check(read()(167, 80) > 0.99 && read()(160, 80) === 0 && read()(173, 80) === 0, 'ring')
      } else check(read()(0, 80) > 0.99 && read()(235, 80) < 0.19, 'reverse')
      const final = rgba(),
        file = await serialize(tab().doc, tab().view, sig),
        back = await deserialize(file.file, sig)
      const restored = layer({ ...tab(), doc: back.doc }).pasteMask
      check(
        m().id === restored.id &&
          m().density === restored.density &&
          m().feather === restored.feather &&
          JSON.stringify(m().transform) === JSON.stringify(restored.transform),
        'properties',
      )
      check(
        rgba(back.doc).every((v, i) => v === final[i]),
        'archive RGBA',
      )
      releaseDoc(back.doc)
      const out = await output(tab().doc, defaults('png', 72), sig),
        bitmap = await createImageBitmap(out.blob)
      g.clearRect(0, 0, 240, 160)
      g.drawImage(bitmap, 0, 0)
      bitmap.close()
      const png = g.getImageData(0, 0, 240, 160).data
      check(
        final.every((v, i) => v === png[i]),
        'PNG RGBA',
      )
      rows.push(name)
      w.close(tab().doc.id)
    }
    return rows
  })
  expect(scenes).toHaveLength(5)
  expect(errors).toEqual([])
})
