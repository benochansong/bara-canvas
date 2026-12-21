import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Pressure sketch, shading, calligraphy, character, architecture, eraser and mouse scenes', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  const scenes = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const a = (await load('stores/workspace')).useWorkspace.getState(),
      { getTab } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { applyPen, configure, current, pressureChange } = await load('stores/dynamics')
    const { resources } = await load('services/resources'),
      { begin } = await load('services/brush'),
      { point } = await load('engines/brush/input')
    const { choose } = await load('stores/brush'),
      { modify } = await load('stores/drawing'),
      { createDocument } = await load('core/document/model')
    const { render, output } = await load('engines/file/output'),
      reg = await load('engines/file/registry')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const { surface } = await load('engines/blend/renderer'),
      sig = new AbortController().signal
    const w = 320,
      h = 240
    const results: string[] = []
    async function open(name: string) {
      const ctx = surface(w, h)
      ctx.strokeStyle = '#6993af'
      ctx.fillStyle = '#9bb9cc'
      if (name === 'character') {
        ctx.beginPath()
        ctx.arc(155, 95, 50, 0, 2 * Math.PI)
        ctx.fill()
        ctx.fillRect(105, 147, 100, 64)
      }
      if (name === 'architecture') {
        ctx.strokeRect(60, 18, 200, 190)
        for (let i = 0; i < 4; i++) ctx.strokeRect(76 + i * 44, 36, 30, 61)
      }
      const blob = await new Promise<Blob>((resolve) =>
        ctx.canvas.toBlob((v: Blob | null) => resolve(v!)),
      )
      const id = resources.add(await createImageBitmap(blob))
      a.add(createDocument({ name, width: w, height: h, background: 'transparent' }, id))
      a.perform({ kind: 'newLayer' })
      choose('foreground', { hex: '#162235', alpha: 100 })
    }
    function check(value: unknown, label: string) {
      if (!value) throw Error(label)
    }
    const alpha = (x: number, y: number) => render(tab().doc).getImageData(x, y, 1, 1).data[3]
    function draw(x: number, y: number, force: number, len = 0, curve = 0, mouse = false, dt = 8) {
      const n = tab().past.length,
        s = begin(tab())
      for (let j = 0; j <= (len ? 40 : 0); j++) {
        const t = j / 40,
          p = point({ x: x + len * t + 0.5, y: y + curve * Math.sin(t * Math.PI * 2) + 0.5 })
        s.engine.path.add({
          ...p,
          pointerType: mouse ? 'mouse' : 'pen',
          raw: force,
          pressure: force,
          time: j * dt,
          tiltX: Math.round(t * 60),
          twist: (350 + j) % 360,
        })
        if (j === 15) s.flush(5, true)
      }
      s.engine.path.finish()
      s.flush()
      check(s.commit() && tab().past.length === n + 1, 'history ' + x + ',' + y)
      return s.engine.path.last
    }
    async function verify() {
      const t = tab(),
        data = (g: CanvasRenderingContext2D) => g.getImageData(0, 0, w, h).data,
        src = data(render(t.doc))
      const file = await serialize(t.doc, t.view, sig),
        fresh = await deserialize(file.file, sig)
      const png = await output(t.doc, reg.defaults('png', 72), sig),
        bmp = await createImageBitmap(png.blob),
        g = surface(w, h)
      g.drawImage(bmp, 0, 0)
      bmp.close()
      const encoded = data(g),
        restored = data(render(fresh.doc))
      check(
        src.some((v, i) => i % 4 === 3 && v > 0) && src.some((v, i) => i % 4 === 3 && v === 0),
        'transparency',
      )
      check(
        src.every((v, i) => v === restored[i] && v === encoded[i]),
        'RGBA ' + t.doc.name,
      )
      releaseDoc(fresh.doc)
      results.push(t.doc.name)
      a.close(t.doc.id)
    }
    await open('sketch')
    applyPen('sketch')
    draw(30, 40, 0.2)
    draw(60, 40, 1)
    check(alpha(30, 40) < alpha(60, 40), 'contrast')
    const controls = current().tools.pencil.controls
    configure({ controls: { ...controls, size: { ...controls.size, source: 'tilt', min: 10 } } })
    check(draw(30, 100, 0.8, 180, 20).size >= 3, 'tilt')
    await verify()
    await open('shading')
    applyPen('shading')
    draw(100, 120, 0.2)
    const first = alpha(100, 120)
    draw(100, 120, 0.95)
    check(alpha(100, 120) > first, 'flow')
    await verify()
    await open('calligraphy')
    applyPen('calligraphy')
    const nib = draw(40, 120, 0.75, 240, 50)
    check(nib.roundness === 23 && nib.angle !== 35, 'rotation')
    await verify()
    await open('character')
    applyPen('inking')
    draw(90, 95, 0.65, 135, 50)
    applyPen('hair')
    for (let i = 0; i < 6; i++) draw(100 + i * 5, 50 + i * 3, 0.6, 85, 12)
    applyPen('precision')
    draw(85, 180, 1, 150)
    await verify()
    await open('architecture')
    applyPen('precision')
    configure({ mode: 'lazy', radius: 24 })
    for (const y of [18, 97, 174, 181, 208]) draw(60, y, 0.9, 200)
    await verify()
    await open('eraser')
    applyPen('basicPen')
    draw(40, 90, 1, 240)
    applyPen('pressureEraser')
    draw(75, 90, 0.3)
    check(alpha(75, 90) > 0 && alpha(75, 90) < 255, 'soft erase')
    draw(170, 90, 1)
    check(alpha(170, 90) === 0, 'strong erase')
    a.history('undo')
    check(alpha(170, 90) === 255, 'undo')
    pressureChange({ curve: 'veryFirm' })
    a.history('redo')
    check(alpha(170, 90) === 0, 'redo')
    modify({ target: 'drCreate' })
    draw(230, 90, 0.5)
    check(alpha(230, 90) === 191, 'mask pressure')
    await verify()
    await open('mouse')
    applyPen('mouseDrawing')
    const slow = draw(30, 65, 0.5, 200, 0, true, 60),
      fast = draw(30, 140, 0.5, 200, 0, true, 2)
    check(fast.size < slow.size, 'mouse velocity')
    await verify()
    return results
  })
  expect(scenes).toHaveLength(7)
})
