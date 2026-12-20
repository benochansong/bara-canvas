import { test, expect } from '@playwright/test'

import type { Tab } from '../src/stores/workspace'
test('Smart documents · shared logos, rings, perspective, relink, nested recovery and real archives', async ({
  page,
}) => {
  test.setTimeout(140000)
  await page.goto('/')
  const issues: string[] = []
  page.on('pageerror', (e) => issues.push(e.message))
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace: w, current } = await load('stores/workspace'),
      { resources } = await load('services/resources'),
      { createDocument } = await load('core/document/model')
    const {
      convert,
      openContents,
      saveContents,
      independentCopy,
      change,
      publish,
      metadata,
      replacement,
    } = await load('services/smart')
    const { prepare } = await load('engines/smart/resources'),
      { newFilter } = await load('engines/smart/model')
    const { serialize, deserialize } = await load('engines/file/project/io'),
      { pack, unpack } = await load('engines/file/project/compression')
    const { effect } = await load('services/advanced'),
      { releaseDoc } = await load('engines/file/importer')
    const { professional } = await load('engines/styles/professional'),
      presets = professional()
    const { scale, translate, mul, rotate, transformed, corners } = await load(
      'engines/transform/matrix',
    )
    const { surface } = await load('engines/blend/renderer'),
      { output, render } = await load('engines/file/output'),
      { defaults } = await load('engines/file/registry')
    const { saveRecoveryCopies } = await load('services/autosave'),
      { storage } = await load('services/storage/database')
    const { signal } = new AbortController(),
      state = w.getState,
      tab = (): Tab => current(state()),
      top = () => tab().doc.layers.at(-1)!,
      asset = () => top().smart!.asset
    const ensure = (cond: unknown, label: string) => {
      if (!cond) throw Error(label)
    }
    const close = () => {
      for (const t of state().tabs.slice().reverse()) state().close(t.doc.id)
    }
    function image(ring: boolean) {
      const g = surface(128, 128)
      g.fillStyle = '#ef4715'
      if (ring) {
        g.beginPath()
        g.arc(64, 64, 55, 0, Math.PI * 2)
        g.arc(64, 64, 32, 0, Math.PI * 2, true)
        g.fill('evenodd')
      } else {
        g.fillRect(15, 20, 34, 70)
        g.fillRect(38, 66, 67, 24)
      }
      return g
    }
    async function create(ring = false) {
      const id = resources.add(await createImageBitmap(image(ring).canvas))
      state().add(
        createDocument(
          { width: 128, height: 128, background: 'transparent', name: ring ? 'Ring' : 'Logo' },
          id,
        ),
      )
      await convert(tab(), signal)
    }
    const hash = (g: CanvasRenderingContext2D) => g.canvas.toDataURL()
    for (const count of [10, 5]) {
      await create(count === 5)
      const first = asset()
      for (let i = 1; i < count; i++) state().perform({ kind: 'duplicateLayer' })
      const layers = tab().doc.layers.map((l, i) =>
        !i
          ? l
          : {
              ...transformed(
                l,
                mul(translate(i * 3, i * 2), mul(rotate(i * 4), scale(0.55 + i / 60))),
              ),
              style: presets[i - 1].value,
            },
      )
      publish(tab(), 'smartFilters', { ...tab().doc, layers })
      independentCopy(tab())
      const parent = tab(),
        sibling = asset()
      await openContents(parent, first, signal)
      await openContents(parent, first, signal)
      ensure(state().tabs.length === 2, 'duplicate tab')
      const original = hash(render(tab().doc))
      if (count === 5) state().perform({ kind: 'duplicateLayer' })
      if (count === 5) state().edit(top().id, { opacity: 0.75 })
      if (count === 5)
        publish(tab(), 'smartReset', {
          ...tab().doc,
          layers: tab().doc.layers.map((v, i) => (i === 2 ? { ...v, x: 6 } : v)),
        })
      else effect(tab(), { op: 'addEffect', type: 'invert' })
      const expected = hash(render(tab().doc))
      ensure(expected !== original, 'child change')
      await saveContents(tab(), signal)
      state().activate(parent.doc.id)
      const shared = tab().doc.layers.slice(1, -1)
      ensure(
        shared.length === count &&
          shared.every(
            (l, i) =>
              l.smart!.asset.revision === 2 &&
              l.style === layers[i + 1].style &&
              JSON.stringify(corners(l)) === JSON.stringify(corners(layers[i + 1])),
          ),
        'shared ' + count,
      )
      ensure(asset() === sibling && asset().id !== first.id, 'independent')
      ensure(tab().past.length === parent.past.length + 1, 'one step')
      const decoded = await deserialize(shared[0]!.smart!.asset.content, signal)
      ensure(hash(render(decoded.doc)) === expected, 'child rendered')
      releaseDoc(decoded.doc)
      state().history('undo')
      ensure(tab().doc.layers[1]?.smart?.asset === first, 'undo')
      state().history('redo')
      ensure(tab().doc.layers[1]?.smart?.asset.revision === 2, 'redo')
      const { file } = await serialize(tab().doc, tab().view, signal)
      const entries = await unpack(await file.arrayBuffer())
      const paths = Object.keys(entries).filter((k) => k.endsWith('.bcanvas'))
      ensure(paths.length === 2, 'dedup')
      const reload = await deserialize(file, signal)
      ensure(reload.doc.layers[1].smart.asset === reload.doc.layers[2].smart.asset, 'rehydrate')
      releaseDoc(reload.doc)
      entries[paths[0]!][5] ^= 1
      let invalid = false
      try {
        await deserialize(new Blob([pack(entries)]), signal)
      } catch {
        invalid = true
      }
      ensure(invalid, 'corruption')
      close()
    }
    await create()
    const beforeView = hash(render(tab().doc))
    state().perform({ kind: 'duplicateLayer' })
    state().selectLayers(
      tab()
        .doc.layers.slice(1)
        .map((l) => l.id),
    )
    await convert(tab(), signal)
    ensure(hash(render(tab().doc)) === beforeView, 'multi')
    state().history('undo')
    state().perform({ kind: 'groupLayers' })
    await convert(tab(), signal)
    ensure(hash(render(tab().doc)) === beforeView, 'group')
    close()
    await create()
    const { makeFx, makeStyle } = await load('engines/styles/model')
    change(
      tab(),
      top(),
      {
        ...top(),
        projection: [0.001, 0.0007],
        transformVersion: 1,
        style: makeStyle(makeFx('dropShadow')),
        smart: { ...top().smart, filters: [newFilter('gaussianBlur'), newFilter('invert')] },
      },
      'smartFilters',
    )
    const src = top(),
      inside = createDocument(
        { width: 128, height: 128, background: 'transparent', name: 'Box' },
        resources.add(await createImageBitmap(image(true).canvas)),
      )
    const file = async (time: number) =>
      new File(
        [await new Promise<Blob>((resolve) => image(true).canvas.toBlob((b: Blob) => resolve(b)))],
        'ring.png',
        { type: 'image/png', lastModified: time },
      )
    const f = await file(2)
    const a = await prepare(inside, signal, [], { previous: asset(), file: f, linked: true })
    const next = await replacement(tab(), src, a, inside, [], 'fit')
    publish(tab(), 'smartReplace', next)
    ensure(
      top().style === src.style && JSON.stringify(corners(top())) === JSON.stringify(corners(src)),
      'perspective',
    )
    const { attach, inspectLink, statusOf } = await load('engines/smart/links')
    let mode = 'AVAILABLE'
    const handle = {
      queryPermission: async () => (mode === 'PERMISSION_REQUIRED' ? 'prompt' : 'granted'),
      getFile: async () => {
        if (mode === 'MISSING') throw new DOMException('gone', 'NotFoundError')
        return mode === 'MODIFIED' ? file(4) : f
      },
    }
    await attach(a, handle)
    for (mode of ['AVAILABLE', 'MODIFIED', 'MISSING', 'PERMISSION_REQUIRED']) {
      await inspectLink(a)
      ensure(statusOf(a) === mode, mode)
    }
    const updated = await prepare(inside, signal, [], {
      previous: a,
      file: await file(4),
      linked: true,
    })
    publish(tab(), 'smartUpdate', await replacement(tab(), top(), updated, inside, []))
    const relink = await prepare(inside, signal, [], {
      previous: updated,
      file: await file(5),
      linked: true,
    })
    publish(tab(), 'smartRelink', await replacement(tab(), top(), relink, inside, []))
    metadata(tab(), relink, { ...relink, kind: 'embedded' }, 'smartEmbed')
    const project = await serialize(tab().doc, tab().view, signal),
      reopen = await deserialize(project.file, signal)
    ensure(reopen.doc.layers.at(-1).smart.asset.source.size === f.size, 'origin')
    const { blob } = await output(reopen.doc, defaults('png'), signal)
    const png = await createImageBitmap(blob)
    ensure(png.width === 128, 'PNG')
    png.close()
    releaseDoc(inside)
    releaseDoc(reopen.doc)
    close()
    await create()
    const root = tab()
    for (let i = 0; i < 3; i++) {
      if (i) await convert(tab(), signal)
      await openContents(tab(), asset(), signal)
    }
    let cycle = false
    try {
      await prepare(root.doc, signal, tab().owner!.path)
    } catch (e) {
      cycle = (e as Error).message === 'smartCycle'
    }
    ensure(cycle, 'cycle')
    effect(tab(), { op: 'addEffect', type: 'invert' })
    ensure(await saveRecoveryCopies(), 'backup')
    const draft = (await storage.list('recovery')).find(
      (r: { id: string }) => r.id === tab().session,
    )
    ensure(draft.owner.path.length === 3, 'owner')
    const saved = await deserialize(draft.file, signal)
    ensure(saved.doc.layers.at(-1).effects.length === 1, 'draft')
    releaseDoc(saved.doc)
    await saveContents(tab(), signal)
    const final = state().tabs[0].doc.layers[1].smart.asset
    ensure(final.depth === 3 && final.revision === 2, 'nested')
    const inner = tab()
    state().activate(root.doc.id)
    state().history('undo')
    let conflict = false
    try {
      await saveContents(inner, signal)
    } catch (e) {
      conflict = (e as Error).message === 'smartStale'
    }
    ensure(conflict, 'conflict')
    close()
    return { count: resources.count, depth: final.depth, conflict }
  })
  expect(result).toEqual({ count: 0, depth: 3, conflict: true })
  expect(issues).toEqual([])
})
