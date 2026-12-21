import { expect, test } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Settings, Profile } from '../src/engines/local/model'
test('Filter brush subjects · skin, eye, background, window, hair, paint, flame and metal', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  const report = await page.evaluate(async () => {
    const load = (path: string) => import('/src/' + path + '.ts')
    const w = (await load('stores/workspace')).useWorkspace.getState(),
      { getTab, apply } = await load('services/selection'),
      tab = (): Tab => getTab()
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources')
    const { render, output } = await load('engines/file/output'),
      reg = await load('engines/file/registry')
    const { begin } = await load('services/brush'),
      { prepareFB } = await load('services/local'),
      { defaults } = await load('engines/local/model')
    const { activateFB, presets } = await load('stores/local'),
      { point } = await load('engines/brush/input')
    const { shape } = await load('engines/selection/shapes'),
      { invert } = await load('engines/selection/mask')
    const { surface } = await load('engines/blend/renderer')
    const width = 260,
      height = 140,
      g = surface(width, height)
    const pixels = (): Uint8ClampedArray => render(tab().doc).getImageData(0, 0, width, height).data
    const rows = []
    for (const [i, name] of [
      'portrait',
      'eye',
      'scenery',
      'window',
      'hair',
      'paint',
      'fire',
      'polished',
    ].entries()) {
      const check = (v: unknown, c: string) => {
        if (!v) throw Error(name + ' / ' + c)
      }
      g.clearRect(0, 0, width, height)
      g.fillStyle = [
        '#c09372',
        '#745330',
        '#478998',
        '#97c8f1',
        '#352340',
        '#be4a27',
        '#151925',
        '#7992a3',
      ][i]
      if (i === 4 || i === 6) g.fillRect(16, 12, 220, 110)
      else g.fillRect(0, 0, width, height)
      const brush = (
        s: Partial<Settings>,
        x = 130,
        y = 70,
        move = 0,
        output: Profile['output'] = 'fbDirect',
        size = 76,
      ) => {
        const p = s.tool === 'fbSmudge' && i === 4 ? presets.fbHair : defaults(s.tool ?? 'fbBlur')
        activateFB({
          ...p,
          tip: { ...p.tip, size, hardness: 70, smoothing: 0 },
          output,
          settings: { ...p.settings, strength: 90, threshold: 0, ...s },
        })
        const t = tab(),
          a = point({ x, y }),
          op = begin(t, false, a, undefined, undefined, prepareFB(t))
        op.engine.path.add(a)
        if (move) op.engine.path.add(point({ x: x + move, y: y - 9 }))
        op.engine.path.finish()
        op.flush()
        check(op.commit(), 'stroke ' + s.tool + '/' + output)
        check(tab().past.length === t.past.length + 1, 'history')
      }
      if (i === 0 || i === 2 || i === 7) {
        for (let j = 0; j < 4600; j++) {
          g.fillStyle = j % 2 ? '#fff2' : '#0002'
          g.fillRect((j * 139) % 260, (j * 31) % 137, 2, 2)
        }
        g.fillStyle = i === 0 ? '#321e12' : i === 2 ? '#671924' : '#dde9ee'
        g.fillRect(119, 46, 22, 48)
      }
      if (i === 1) {
        g.fillStyle = '#29261f'
        g.beginPath()
        g.arc(130, 70, 16, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = '#aec3b4'
        g.fillRect(128, 63, 5, 5)
      }
      if (i === 3 || i === 5) {
        g.fillStyle = i === 3 ? '#434c61' : '#1243bb'
        g.fillRect(130, 0, 130, 140)
      }
      if (i === 4 || i === 6) {
        g.fillStyle = i === 4 ? '#ca8967' : '#ff923b'
        for (let j = 0; j < 12; j++) g.fillRect((i === 4 ? 210 : 100) + j * 2, 32 + j, 1, 60)
      }
      const id = resources.add(await createImageBitmap(g.canvas))
      w.add(createDocument({ name, width, height, background: 'transparent' }, id))
      const original = pixels()
      if (i === 0) {
        brush({ blur: 'fbSurface', threshold: 60, strength: 45, edge: 100 }, 115, 70, 0, 'fbCopy')
        check(
          tab().doc.layers.some((l) => l.resourceId === id && !l.visible),
          'duplicate',
        )
        check(original[(70 * width + 122) * 4] === pixels()[(70 * width + 122) * 4], 'brow')
      }
      if (i === 1)
        brush({ tool: 'fbSharpen', amount: 210, details: true }, 130, 70, 0, 'fbDirect', 27)
      if (i === 2) {
        const selection = shape({ width, height }, { x: 119, y: 46, width: 22, height: 48 })
        apply(tab(), invert(selection))
        brush({ radius: 11 }, 130, 70, 0, 'fbDirect', 180)
      }
      if (i === 3) brush({ tool: 'fbSharpen', noise: true, halo: true, scope: 'clBelow' })
      if (i === 4) {
        w.perform({ kind: 'lock', key: 'alphaLock', value: true })
        brush({ tool: 'fbSmudge', scope: 'clAll', preserve: false }, 218, 72, 35, 'fbDirect', 23)
      }
      if (i === 5) {
        brush({ tool: 'fbSmudge', smudge: 'fbMix', mixing: 60 }, 105, 70, 60)
        brush({ tool: 'fbSmudge', finger: true }, 112, 50, 25)
      }
      if (i === 6) {
        brush({ tool: 'fbSmudge', smudge: 'fbDrag' }, 112, 72, 60)
        brush({ radius: 4 }, 115)
      }
      if (i === 7) {
        brush({ tool: 'fbSharpen', sharpen: 'fbPass', amount: 200, luminosity: true })
        brush({ strength: 30, radius: 4, scope: 'clAll' }, 154, 70, 0, 'fbRetouch')
      }
      const result = pixels()
      let changed = 0,
        outside = 0,
        alpha = 0
      for (let j = 0; j < result.length; j++) {
        if (result[j] === original[j]) continue
        if (j % 4 === 3) alpha++
        const x = (j >> 2) % width,
          y = Math.floor((j >> 2) / width)
        if (i === 2 && x >= 119 && x < 141 && y >= 46 && y < 94) outside++
        changed++
      }
      check(
        changed && !outside && !alpha,
        'changed ' + changed + ' outside ' + outside + ' alpha ' + alpha,
      )
      if ([2, 4, 6].includes(i)) {
        const png = await output(tab().doc, reg.defaults('png', 72), new AbortController().signal)
        const bmp = await createImageBitmap(png.blob),
          dest = surface(width, height)
        dest.drawImage(bmp, 0, 0)
        bmp.close()
        check(
          dest
            .getImageData(0, 0, width, height)
            .data.every((v: number, j: number) => v === result[j]),
          'PNG',
        )
      }
      w.history('undo')
      w.history('redo')
      check(
        pixels().every((v, j) => v === result[j]),
        'redo',
      )
      rows.push({ name, changed, outside, alpha })
      w.selectTool('hand')
      w.close(tab().doc.id)
    }
    const width2 = 512,
      height2 = 512,
      a = performance.now()
    const worker = new Worker('/src/engines/local/analysis.worker.ts', { type: 'module' })
    const done = new Promise<number>((resolve, reject) => {
      worker.onmessage = (e) =>
        e.data.pixels[0] === 128 ? resolve(performance.now() - a) : reject(Error('detail'))
      worker.onerror = reject
    })
    worker.postMessage({
      ticket: {
        id: 1,
        document: 'chart',
        layer: 'l',
        revision: 0,
        width: width2,
        height: height2,
        radius: 5,
        view: 'fbDetailMap',
      },
      pixels: new Uint8ClampedArray(width2 * height2 * 4).fill(128),
    })
    const workerMs = await done
    worker.terminate()
    return {
      rows,
      workerMs,
      webgl2: !!document.createElement('canvas').getContext('webgl2'),
      webgpu: 'gpu' in navigator,
    }
  })
  console.log('filter-subjects', JSON.stringify(report))
  expect(report.rows).toHaveLength(8)
})
