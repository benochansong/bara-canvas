import { test, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import type { Tab } from '../src/stores/workspace'
import type { Layer } from '../src/core/layer/model'
import type { Options, Task, solve as solveLayout } from '../src/engines/alignment/solver'
import type { RasterDocument } from '../src/core/document/model'
for (const kind of ['GAME UI', 'JEWELRY', 'ARCHITECTURE', 'POSTER']) {
  test('Milestone · save, close, reopen, compare and edit ' + kind, async ({ page }) => {
    test.setTimeout(180000)
    const issues: string[] = []
    page.on('pageerror', (e) => issues.push(e.message))
    const store = process.env.BARA_SAMPLES === '1'
    if (store) {
      await mkdir('release/examples', { recursive: true })
      await page.exposeFunction('keepSample', async (name: string, content: string) => {
        if (!/^BARA [A-Z ]+ TEST(-dimensions)?\.(png|jpg|zip|bcanvas)$/.test(name))
          throw Error(name)
        await writeFile('release/examples/' + name, Buffer.from(content, 'base64'))
      })
    }
    await page.goto('/')
    const result = await page.evaluate(
      async ({ kind, store }) => {
        const load = (s: string) => import('/src/' + s + '.ts')
        const { current, useWorkspace: w } = await load('stores/workspace'),
          state = w.getState,
          tab = (): Tab => current(state())
        const { resources, purgeCaches } = await load('services/resources'),
          { surface } = await load('engines/blend/renderer'),
          { createDocument } = await load('core/document/model'),
          { layerDefaults } = await load('core/layer/model')
        const { publish, convert, openContents, saveContents, replacement } =
            await load('services/smart'),
          { effect } = await load('services/advanced'),
          { solve, options } = await load('engines/alignment/solver')
        const { pt, matrix, scale, transformed, translate, mul, around, rotate } = await load(
          'engines/transform/matrix',
        )
        const { guide, defaults, annotation } = await load('engines/precision/model'),
          { physicalToDocument, readings } = await load('engines/precision/math')
        const { applyArray, copy, paste } = await load('services/clipboard'),
          { fragment, assemble } = await load('engines/clipboard/transfer'),
          { defaults: array } = await load('engines/clipboard/arrays')
        const { serialize, deserialize } = await load('engines/file/project/io'),
          { releaseDoc } = await load('engines/file/importer'),
          sig = new AbortController().signal
        const { makeStyle, makeFx } = await load('engines/styles/model'),
          { professional } = await load('engines/styles/professional'),
          styles = professional()
        const { render, output } = await load('engines/file/output'),
          reg = await load('engines/file/registry')
        const ensure = (v: unknown, name: string) => {
          if (!v) throw Error(kind + ' ' + name)
        }
        const close = () => {
          for (const t of state().tabs) state().close(t.doc.id)
        }
        const smart = () => tab().doc.layers.filter((l) => l.smart)
        const run = (task: Task, patch: Partial<Options> = {}) => {
          const t = tab(),
            r: ReturnType<typeof solveLayout> = solve(t, task, { ...options(t.doc), ...patch })
          if (r.changed) publish(t, r.type, r.after.doc, r.after.selected)
          return r
        }
        const name = 'BARA ' + kind + ' TEST'
        const keep = async (ext: string, file: Blob) => {
          if (!store) return
          const src = await new Promise<string>((resolve, reject) => {
            const r = new FileReader()
            r.onload = () => resolve(String(r.result))
            r.onerror = reject
            r.readAsDataURL(file)
          })
          await (window as Window & { keepSample?: (n: string, data: string) => Promise<void> })
            .keepSample!(name + ext, src.split(',')[1]!)
        }
        const game = kind === 'GAME UI',
          jewel = kind === 'JEWELRY',
          plan = kind === 'ARCHITECTURE'
        const width = game ? 1920 : jewel ? 3000 : plan ? Math.round((420 * 300) / 25.4) : 2480,
          height = game ? 1080 : jewel ? 3000 : plan ? Math.round((297 * 300) / 25.4) : 3508
        const d: RasterDocument = createDocument({
          width,
          height,
          name,
          background: plan ? 'white' : 'transparent',
          resolution: 300,
        })
        const p = defaults(d)
        d.precision = p
        const add = async (
          g: CanvasRenderingContext2D,
          label: string,
          x: number,
          y: number,
          style?: Layer['style'],
        ) => {
          const resourceId = resources.add(await createImageBitmap(g.canvas))
          const l: Layer = {
            ...layerDefaults(label, g.canvas.width, g.canvas.height),
            type: 'image',
            resourceId,
            x,
            y,
            style,
          }
          g.canvas.width = 0
          d.layers.push(l)
          d.activeLayerId = l.id
          return l
        }
        const tile = (w: number, h: number, color: string) => {
          const g: CanvasRenderingContext2D = surface(w, h)
          g.fillStyle = color
          g.fillRect(0, 0, w, h)
          return g
        }
        const sequence = (type: string, patch: Record<string, unknown>) => {
          const t = tab(),
            f = fragment(t),
            s = { ...array(type, f.box), ...patch }
          applyArray(t, assemble(t, f, { settings: s }), s)
          state().selectLayers(smart().map((l) => l.id))
        }
        const editSource = async () => {
          const parent = tab(),
            positions = JSON.stringify(smart().map(matrix))
          await openContents(parent, smart()[0]!.smart!.asset, sig)
          effect(tab(), { op: 'addEffect', type: 'invert' })
          await saveContents(tab(), sig)
          state().close(tab().doc.id)
          state().activate(parent.doc.id)
          ensure(
            smart().every((l) => l.smart!.asset.revision === 2) &&
              JSON.stringify(smart().map(matrix)) === positions,
            'instance revision',
          )
        }
        let extra = ''
        if (game) {
          p.grid = { ...p.grid, x: 8, y: 8, divisions: 1 }
          p.print = { ...p.print, enabled: true, unit: 'px', safe: 48 }
          p.guides = [guide(48, 0, 90), guide(1872, 0, 90), guide(0, 48, 0), guide(0, 1032, 0)]
          const back = tile(960, 540, '#0c1227'),
            r = back.createRadialGradient(480, 270, 16, 480, 270, 500)
          r.addColorStop(0, '#40568c')
          r.addColorStop(1, '#0a1125')
          back.fillStyle = r
          back.fillRect(0, 0, 960, 540)
          for (let i = 0; i < 32; i++) {
            back.strokeStyle = '#92bbff25'
            back.strokeRect(100 + i * 10, 50 + i * 5, 760 - 20 * i, 440 - 10 * i)
          }
          const bg = await add(back, 'Backdrop', 0, 0)
          Object.assign(bg, transformed(bg, scale(2)))
          const g: CanvasRenderingContext2D = surface(436, 102)
          g.fillStyle = '#689cdb'
          g.beginPath()
          g.roundRect(6, 6, 424, 90, 18)
          g.fill()
          const button = await add(
            g,
            'Button',
            740,
            180,
            makeStyle(
              makeFx('gradientOverlay'),
              makeFx('stroke', { size: 3, color: '#ebda89' }),
              makeFx('bevel'),
              makeFx('dropShadow'),
            ),
          )
          state().add(d)
          await convert(tab(), sig)
          sequence('linearArray', { count: 6, dx: 0, dy: 125 })
          const items = run('gapY', { gap: 24 }).items.sort((a, b) => a.box.y - b.box.y)
          ensure(
            items.slice(1).every((i, k) => i.box.y - items[k]!.box.y === 126),
            '24px',
          )
          state().perform({ kind: 'groupLayers' })
          run('alignBoth')
          await editSource()
          ensure(
            smart().length === 6 &&
              smart().every((l) => l.style?.effects.length === button.style?.effects.length),
            'style',
          )
          const { recipe, processFile, entries, archive } = await load('engines/file/batch'),
            { Names } = await load('engines/file/names')
          const asset = await processFile(
            { name: 'button', index: 1, layer: smart()[0] },
            tab(),
            { ...recipe(300), asset: 'uiTexture' },
            new Names(),
            1,
            sig,
            () => {},
            () => {},
          )
          const zip = await archive(entries([asset]), sig)
          ensure(asset.asset.alpha && zip.size > 100, 'asset')
          await keep('.zip', zip)
          extra = 'uiTexture ' + zip.size
        } else if (jewel) {
          p.origin = pt(1500, 1500)
          p.grid = { ...p.grid, type: 'polar', rays: 24, origin: p.origin }
          const band: CanvasRenderingContext2D = surface(960, 960)
          band.beginPath()
          band.arc(480, 480, 430, 0, Math.PI * 2)
          band.strokeStyle = '#edd785'
          band.lineWidth = 32
          band.stroke()
          const ring = await add(band, 'Royal Gold', 0, 0, styles[0].value)
          Object.assign(ring, transformed(ring, mul(translate(300, 300), scale(2.5))))
          const gem: CanvasRenderingContext2D = surface(156, 156)
          gem.beginPath()
          for (let i = 0; i < 8; i++)
            gem.lineTo(78 + 70 * Math.cos((i * Math.PI) / 4), 78 + 70 * Math.sin((i * Math.PI) / 4))
          gem.closePath()
          gem.fillStyle = '#bd2431'
          gem.fill()
          await add(gem, 'Ruby', 2497, 1422, styles[17].value)
          state().add(d)
          await convert(tab(), sig)
          sequence('radialArray', { count: 24, centerX: 1500, centerY: 1500, radius: 1075 })
          const o = options(d).orbit
          const ringFit = run('alRadial', { orientation: 'tangent', orbit: { ...o, radius: 1075 } })
          ensure(!ringFit.hits.count && smart().length === 24, 'ring')
          await editSource()
        } else if (plan) {
          p.unit = 'mm'
          p.mode = 'drawing'
          p.denominator = 100
          p.print.enabled = true
          p.grid = { ...p.grid, unit: 'mm', x: 10, y: 10, divisions: 10 }
          const pitch = physicalToDocument(30, 'mm', 300)
          p.guides = [guide(0, 620, 0)]
          const body = tile(1920, 1240, '#e4e9ee')
          body.strokeStyle = '#203952'
          body.lineWidth = 4
          body.strokeRect(2, 2, 1916, 1236)
          for (let i = 0; i < 9; i++) {
            body.fillStyle = '#7a8a9a'
            body.fillRect(5, 40 + 140 * i, 1910, 4)
          }
          const facade = await add(body, 'Elevation', 0, 0)
          Object.assign(facade, transformed(facade, mul(translate(560, 480), scale(2))))
          const windowTile = tile(200, 168, '#22425c')
          windowTile.fillStyle = '#b4d3e0'
          windowTile.fillRect(9, 9, 88, 150)
          windowTile.fillRect(103, 9, 88, 150)
          await add(windowTile, 'Window', 780, 636)
          state().add(d)
          await convert(tab(), sig)
          sequence('gridArray', { columns: 10, rows: 8, gapX: pitch - 200, gapY: 112 })
          state().perform({ kind: 'groupLayers' })
          run('alignTop', { ref: 'guideManager' })
          const m = {
            id: crypto.randomUUID(),
            kind: 'distance',
            direction: 'interior',
            points: [pt(780, 395), pt(780 + pitch, 395)],
            dimension: annotation('horizontal', 'm'),
          }
          const { commit } = await load('services/precision')
          ensure(commit(tab(), 'dimensionCreate', { ...p, marks: [m] }), 'dimension')
          state().zoom(2)
          state().zoom(0.25)
          extra = readings(m, p, tab().doc).value
          ensure(
            extra === '3.00 m' &&
              smart().length === 80 &&
              Math.abs(smart()[1]!.x - smart()[0]!.x - pitch) < 1e-6,
            'scale and pitch',
          )
        } else {
          const image = await createImageBitmap(
            await (await fetch('/src/assets/aurora.webp')).blob(),
          )
          const back = tile(620, 877, '#0e0f17')
          back.drawImage(image, -710, 0, 2631, 877)
          back.fillStyle = '#0c10339c'
          back.fillRect(0, 0, 620, 877)
          const bg = await add(back, 'Aurora', 0, 0)
          Object.assign(bg, transformed(bg, scale(4)))
          const m: CanvasRenderingContext2D = surface(560, 700)
          m.fillStyle = '#fff'
          m.beginPath()
          m.roundRect(15, 20, 530, 660, 108)
          m.fill()
          const base = await add(m, 'Frame', 850, 1200, makeStyle(makeFx('dropShadow')))
          const motif = tile(720, 720, '#4a6289')
          motif.drawImage(image, -650, 0, 2160, 720)
          const art = await add(
            motif,
            'Art',
            770,
            1190,
            makeStyle(
              makeFx('colorOverlay', { opacity: 20, color: '#ffad34' }),
              makeFx('gradientOverlay', { opacity: 35 }),
            ),
          )
          const transform = around(pt(1140, 1550), mul(rotate(-15), scale(2.6)))
          Object.assign(base, transformed(base, transform))
          Object.assign(art, transformed(art, transform), { opacity: 0.82, blendMode: 'multiply' })
          state().add(d)
          await convert(tab(), sig)
          const { clip } = await load('services/relationships')
          clip(tab(), 'createClip')
          state().selectLayers([base.id, art.id])
          state().perform({ kind: 'groupLayers' })
          const g = tile(720, 720, '#aec7ff')
          g.drawImage(image, -100, 0, 2160, 720)
          image.close()
          const inside = createDocument(
            { name: 'Alternate', width: 720, height: 720, background: 'transparent' },
            resources.add(await createImageBitmap(g.canvas)),
          )
          const src = smart()[0]!,
            a = await (
              await load('engines/smart/resources')
            ).prepare(inside, sig, [], { previous: src.smart!.asset })
          publish(tab(), 'smartReplace', await replacement(tab(), src, a, inside, [], 'fit'))
          releaseDoc(inside)
          ensure(smart()[0]!.clip && smart()[0]!.style?.effects.length === 2, 'clip style')
          const entry = await copy(tab(), 'clipMerged', false),
            original = tab()
          state().add(createDocument({ width, height, name: 'Paste', background: 'transparent' }))
          await paste(tab(), { entry }, 'pasteAt')
          for (let i = 0; i < 5; i++) {
            state().history('undo')
            state().history('redo')
          }
          ensure(tab().doc.layers.length === 2, 'merged')
          state().close(tab().doc.id)
          state().activate(original.doc.id)
          ;(await load('services/clipHistory')).updateHistory({ entries: [] })
        }
        const count = smart().length
        const snapshot = (doc: RasterDocument) =>
          JSON.stringify(
            doc.layers.map((l) => [
              l.id,
              l.name,
              l.type,
              l.smart?.asset.id,
              l.smart?.asset.revision,
              matrix(l),
              l.style?.effects.map((e) => e.type),
              l.clip?.base,
              l.opacity,
              l.blendMode,
              l.parentId,
            ]),
          )
        const pixels = (doc: RasterDocument) => {
          const g = render(doc),
            data: Uint8ClampedArray = g.getImageData(0, 0, width, height).data
          g.canvas.width = 0
          return data
        }
        const before = snapshot(tab().doc),
          image = pixels(tab().doc)
        const saved = await serialize(tab().doc, tab().view, sig)
        await keep('.bcanvas', saved.file)
        close()
        purgeCaches()
        ensure(resources.count === 0, 'retained')
        const fresh = await deserialize(saved.file, sig)
        state().add(fresh.doc)
        ensure(snapshot(tab().doc) === before, 'metadata')
        const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
          let changed = 0,
            max = 0
          for (let i = 0; i < a.length; i++) {
            const error = Math.abs(a[i]! - b[i]!)
            if (error) {
              changed++
              if (error > max) max = error
            }
          }
          return { changed, max }
        }
        const compared = diff(image, pixels(tab().doc))
        const png = await output(tab().doc, reg.defaults('png', 300), sig)
        await keep('.png', png.blob)
        const bmp = await createImageBitmap(png.blob)
        ensure(bmp.width === width && bmp.height === height, 'dimension')
        const g = surface(width, height)
        g.drawImage(bmp, 0, 0)
        bmp.close()
        const exported = diff(image, g.getImageData(0, 0, width, height).data)
        if (jewel) ensure(image[3] === 0, 'transparent')
        if (plan) {
          const { drawMark } = await load('engines/precision/draw')
          for (const m of tab().doc.precision!.marks)
            drawMark(g, m, tab().doc.precision, tab().doc, (p: unknown) => p, false, true)
          ensure(diff(image, g.getImageData(0, 0, width, height).data).changed, 'label')
          await keep(
            '-dimensions.png',
            await new Promise<Blob>((resolve) => g.canvas.toBlob(resolve)),
          )
        }
        g.canvas.width = 0
        if (kind === 'POSTER') {
          const jpg = await output(tab().doc, reg.defaults('jpeg', 300), sig)
          await keep('.jpg', jpg.blob)
          extra = 'JPEG ' + jpg.blob.size
        }
        state().edit(smart()[0]!.id, 'Reopened')
        ensure(tab().doc.dirty && smart()[0]!.name === 'Reopened', 'edit')
        close()
        return {
          name,
          width,
          height,
          count,
          compared,
          exported,
          extra,
          bytes: saved.file.size,
          png: png.blob.size,
          left: resources.count,
        }
      },
      { kind, store },
    )
    console.log('DESIGN20 ' + JSON.stringify(result))
    expect(result.left).toBe(0)
    expect(result.compared.changed).toBe(0)
    expect(result.exported.max).toBeLessThanOrEqual(1)
    expect(issues).toEqual([])
  })
}
