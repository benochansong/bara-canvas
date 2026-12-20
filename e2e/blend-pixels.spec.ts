import { test, expect } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
test('A, I, N · all mode renders, native probes, lossless projects, backdrop, clipping and export', async ({
  page: p,
}) => {
  test.setTimeout(120000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  const result = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model'),
      { modes } = await load('core/layer/blend')
    const { resources } = await load('services/resources'),
      { releaseDoc } = await load('engines/file/importer')
    const { output, render, isolate, scopeDefaults } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { centered } = await load('engines/render/coordinates')
    const { nativeError, blendStats } = await load('engines/blend/renderer'),
      settings = (await load('engines/blend/settings')).defaults
    const { captureComp, materialize } = await load('core/layer/comps'),
      { makeEffect } = await load('core/layer/effects')
    const { composite } = await load('engines/render/compositor'),
      { decodePsd } = await load('engines/file/psd')
    const { editLinks } = await load('core/layer/links')
    const { signal } = new AbortController()
    const c = document.createElement('canvas'),
      w = 120,
      h = 80
    c.width = w
    c.height = h
    const g = c.getContext('2d', { willReadFrequently: true })!
    async function draw(upper: boolean) {
      const fill = g.createLinearGradient(0, 0, upper ? 0 : w, upper ? h : 0)
      fill.addColorStop(0, upper ? '#d52657' : '#233598')
      fill.addColorStop(0.45, upper ? '#e3aa62' : '#4ea19c')
      fill.addColorStop(1, upper ? '#394ca1' : '#f2c967')
      g.fillStyle = fill
      g.fillRect(0, 0, w, h)
      if (upper) {
        g.fillStyle = '#60d481'
        g.beginPath()
        g.arc(60, 40, 26, 0, Math.PI * 2)
        g.fill()
      }
      return {
        ...layerDefaults(upper ? 'Light' : 'Surface', w, h),
        type: 'image',
        resourceId: resources.add(await createImageBitmap(c)),
      }
    }
    const base = await draw(false),
      top = await draw(true)
    const d = createDocument({
      width: w,
      height: h,
      name: 'Compositions',
      background: 'transparent',
    })
    const frame = (...layers: (typeof base)[]) => ({
      ...d,
      layers,
      activeLayerId: layers.at(-1).id,
    })
    function bytes(doc: typeof d) {
      const ctx = render(doc),
        v = ctx.getImageData(0, 0, w, h)
      ctx.canvas.width = 0
      return v
    }
    function same(x: ImageData, y: ImageData, tol = 0) {
      let max = 0
      for (let i = 0; i < x.data.length; i++) max = Math.max(max, Math.abs(x.data[i]! - y.data[i]!))
      if (max > tol) throw Error('pixel error ' + max + ' > ' + tol)
      return max
    }
    async function checkPNG(doc: typeof d) {
      const { blob } = await output(doc, defaults('png'), signal),
        image = await createImageBitmap(blob)
      g.clearRect(0, 0, w, h)
      g.drawImage(image, 0, 0)
      image.close()
      same(g.getImageData(0, 0, w, h), bytes(doc), 1)
    }
    const montage = document.createElement('canvas')
    montage.width = 6 * 144
    montage.height = 5 * 119
    const q = montage.getContext('2d')!
    q.fillStyle = '#121620'
    q.fillRect(0, 0, montage.width, montage.height)
    q.fillStyle = 'white'
    q.font = '12px sans-serif'
    const swatches: ImageData[] = [],
      probe: Record<string, number> = {},
      diff: Record<string, number> = {}
    const comps = [],
      setting = settings(top.id)
    setting.enabled = true
    setting.thisLayer.green.blackInner = 142
    setting.underlying.gray.whiteInner = 160
    const initial = frame(base, top)
    for (const [i, mode] of modes.entries()) {
      const doc = frame(base, { ...top, blendMode: mode, opacity: 0.72 })
      const shown = bytes(doc)
      probe[mode] = nativeError(mode)
      blendStats.forced = true
      const ref = bytes(doc)
      blendStats.forced = false
      diff[mode] = same(shown, ref, 4)
      const x = (i % 6) * 144 + 12,
        y = Math.floor(i / 6) * 119 + 12
      q.putImageData(shown, x, y)
      q.fillText(
        mode
          .replace(/[A-Z]/g, (v: string) => ' ' + v.toLowerCase())
          .replace(/^./, (s: string) => s.toUpperCase()),
        x,
        y + 97,
      )
      const modified = frame(base, { ...top, blendMode: mode, opacity: 0.72, blending: setting })
      swatches.push(bytes(modified))
      comps.push(captureComp(modified, mode))
      await checkPNG(modified)
    }
    const variants = { ...initial, comps }
    const restored = (
      await deserialize((await serialize(variants, centered(1), signal)).file, signal)
    ).doc
    for (const [i, comp] of restored.comps.entries()) {
      const variant = materialize(restored, comp)
      if (variant.layers[1].blendMode !== modes[i] || !variant.layers[1].blending.enabled)
        throw Error('mode restore')
      same(bytes(variant), swatches[i]!)
    }
    releaseDoc(restored)
    const dissolve = frame({
        ...top,
        blendMode: 'dissolve',
        blending: settings(top.id),
        opacity: 0.43,
      }),
      dots = bytes(dissolve)
    const loaded = (
      await deserialize((await serialize(dissolve, centered(1), signal)).file, signal)
    ).doc
    same(dots, bytes(loaded))
    releaseDoc(loaded)
    await checkPNG(dissolve)
    for (const scale of [1, 2, 4]) {
      const stage = document.createElement('canvas')
      stage.width = w * scale + 12
      stage.height = h * scale + 16
      const ctx = stage.getContext('2d')!
      ctx.setTransform(scale, 0, 0, scale, 7, 9)
      composite(ctx, dissolve)
      const zoomed = ctx.getImageData(7, 9, w * scale, h * scale)
      for (let i = 0; i < w * h; i++)
        if (
          dots.data[i * 4 + 3] !==
          zoomed.data[(Math.floor(i / w) * w * scale * scale + (i % w) * scale) * 4 + 3]
        )
          throw Error('dissolve drift')
    }
    const gate = settings(top.id)
    gate.enabled = true
    gate.underlying.gray.blackOuter = gate.underlying.gray.blackInner = 250
    const gated = { ...top, blending: gate }
    same(bytes(frame(base, gated)), bytes(frame(base)))
    const outputs = await Promise.all(
      ['selectedResult', 'withBackdrop', 'visibleComposite', 'layerContent'].map((backdrop) =>
        isolate(frame(base, gated), [top.id], { ...scopeDefaults, backdrop }, signal),
      ),
    )
    same(bytes(outputs[0]), bytes(frame(top)))
    same(bytes(outputs[1]), bytes(frame(base)))
    same(bytes(outputs[2]), bytes(frame(base)))
    same(bytes(outputs[3]), bytes(frame(top)))
    const group = { ...layerDefaults('Interior', w, h), type: 'group', resourceId: null }
    same(
      bytes(
        frame(base, { ...gated, parentId: group.id }, { ...group, composition: 'passThrough' }),
      ),
      bytes(frame(base)),
    )
    same(bytes(frame(base, { ...gated, parentId: group.id }, group)), bytes(frame(top)))
    same(
      bytes(frame(base, { ...top, parentId: group.id }, { ...group, blending: gate })),
      bytes(frame(base)),
    )
    const clip = { base: base.id, revision: 1, version: 1 }
    const chain = frame(
      { ...base, opacity: 0.5 },
      { ...gated, clip },
      {
        ...top,
        clip,
        id: crypto.randomUUID(),
        blending: setting,
        blendMode: 'softLight',
        effects: [makeEffect('invert')],
      },
    )
    for (const mode of [
      'multiply',
      'screen',
      'overlay',
      'colorDodge',
      'softLight',
      'linearDodge',
    ]) {
      const v = bytes(
        frame(
          { ...base, opacity: 0.5 },
          { ...gated, clip },
          { ...chain.layers[2], blendMode: mode },
        ),
      ).data
      for (let i = 3; i < v.length; i += 4)
        if (Math.abs(v[i]! - 128) > 1) throw Error('chain alpha')
    }
    const linked = editLinks(chain, [base.id, top.id], { op: 'linkLayers' })
    const save = await serialize(linked, centered(1), signal),
      copy = (await deserialize(save.file, signal)).doc
    same(bytes(copy), bytes(linked))
    releaseDoc(copy)
    const psd = decodePsd(
      new Uint8Array(await (await output(linked, defaults('psd'), signal)).blob.arrayBuffer()),
    )
    if (psd.layers.length !== 1) throw Error('PSD fallback')
    same(psd.buffers[psd.layers[0].id], bytes(linked), 1)
    const mapped = decodePsd(
      new Uint8Array(
        await (
          await output(frame(base, { ...top, blendMode: 'linearDodge' }), defaults('psd'), signal)
        ).blob.arrayBuffer(),
      ),
    )
    if (mapped.layers[1].blendMode !== 'linearDodge') throw Error('PSD mode')
    const source = settings(top.id)
    source.enabled = true
    source.thisLayer.red.blackOuter = source.thisLayer.red.blackInner = 250
    const light = frame({ ...top, blending: source, blendView: 'sourceCoverage' })
    const before = bytes(light)
    if (before.data[0] !== 0 || before.data[3] !== 255) throw Error('preview')
    same(bytes(frame({ ...top, blending: source })), new ImageData(w, h))
    const fx = frame({
      ...top,
      effects: [makeEffect('invert')],
      blending: {
        ...source,
        thisLayer: {
          ...source.thisLayer,
          red: { ...source.thisLayer.red, blackInner: 145, blackOuter: 145 },
        },
      },
    })
    if (!bytes(fx).data.some((n: number, i: number) => i % 4 === 3 && n))
      throw Error('effect order')
    const hits = blendStats.hits
    const reuse = bytes(linked)
    same(reuse, bytes(linked))
    if (blendStats.hits <= hits) throw Error('cache')
    blendStats.cache = false
    same(bytes(linked), reuse)
    blendStats.cache = true
    const big = {
      ...d,
      width: 1056,
      layers: [{ ...top, width: 1056, opacity: 0.6, blendMode: 'dissolve' }],
    }
    const whole = render(big),
      strip = document.createElement('canvas')
    strip.width = 540
    strip.height = h
    const pen = strip.getContext('2d')!
    pen.translate(-487, 0)
    composite(pen, big)
    same(pen.getImageData(0, 0, 540, h), whole.getImageData(487, 0, 540, h), 2)
    releaseDoc(initial)
    return {
      probe,
      diff,
      count: swatches.length,
      remaining: resources.count,
      bytes: blendStats.bytes,
      montage: montage.toDataURL().split(',')[1]!,
    }
  })
  const { montage, ...details } = result
  console.log('BLEND PROBES', JSON.stringify(details))
  await writeFile('.tmp/blend-modes.png', Buffer.from(montage, 'base64'))
  expect(details.count).toBe(27)
  expect(details.bytes).toBe(0)
  expect(details.remaining).toBe(0)
  expect(errors).toEqual([])
})
