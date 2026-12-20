import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
import type { Recovery } from '../src/services/storage/database'
test('Milestone · retain smart content on failed parent save, ordering and corrupt row isolation', async ({
  page,
}) => {
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace: w, current } = await load('stores/workspace'),
      state = w.getState,
      tab = (): Tab => current(state())
    const { storage } = await load('services/storage/database'),
      { useLibrary, refreshLibrary } = await load('services/storage/library')
    const { autosave, saveRecoveryCopies } = await load('services/autosave'),
      { convert, openContents, saveContents } = await load('services/smart')
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer')
    const { effect } = await load('services/advanced'),
      sig = new AbortController().signal
    const g = surface(32, 32)
    g.fillRect(0, 0, 32, 32)
    state().add(
      createDocument(
        { width: 32, height: 32, name: 'Parent', background: 'white' },
        resources.add(await createImageBitmap(g.canvas)),
      ),
    )
    await convert(tab(), sig)
    const root = tab()
    await openContents(root, root.doc.layers[1]!.smart!.asset, sig)
    effect(tab(), { op: 'addEffect', type: 'invert' })
    const child = tab(),
      rows = (): Promise<Recovery[]> => storage.list('recovery')
    await autosave()
    const count = (await rows()).length
    await saveContents(child, sig)
    state().close(child.doc.id)
    const put = storage.put
    storage.put = async () => {
      throw new DOMException('Out of space', 'QuotaExceededError')
    }
    const failed = !(await saveRecoveryCopies())
    storage.put = put
    const left = (await rows()).some((v) => v.stateId === child.stateId)
    const saved = await saveRecoveryCopies()
    const now = await rows()
    await storage.removeSnapshot(root.session, root.stateId)
    const kept = (await rows()).some((r) => r.stateId === tab().stateId)
    await put('recovery', { id: 'broken', name: 12 })
    await refreshLibrary()
    const clean = useLibrary.getState().recovery.length,
      errors = useLibrary.getState().errors
    const { writeFile } = await load('services/files')
    let aborted = false,
      closed = false
    try {
      await writeFile(
        {
          createWritable: async () => ({
            write: async () => {
              throw new Error('write')
            },
            close() {
              closed = true
            },
            async abort() {
              aborted = true
            },
          }),
        },
        new Blob(),
      )
    } catch {
      if (!aborted) throw Error('no abort')
    }
    return {
      failed,
      left,
      count,
      saved,
      now: now.length,
      kept,
      clean,
      errors,
      aborted,
      closed,
      records: (await rows()).length,
    }
  })
  expect(result).toMatchObject({
    failed: true,
    left: true,
    count: 2,
    saved: true,
    now: 1,
    kept: true,
    clean: 1,
    aborted: true,
    closed: false,
    records: 2,
  })
  expect(result.errors).toEqual(expect.arrayContaining(['quotaError', 'qaDamaged']))
  await page.reload()
  await expect(page.getByRole('dialog').filter({ hasText: 'Parent' })).toBeVisible()
  expect(failures).toEqual([])
})
test('Milestone · ten documents retain independent views, guides, saved data and undo', async ({
  page,
}) => {
  await page.goto('/')
  const data = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { useWorkspace: w, current } = await load('stores/workspace'),
      state = w.getState,
      tab = (): Tab => current(state())
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer')
    const { guide, defaults } = await load('engines/precision/model'),
      { serialize, deserialize } = await load('engines/file/project/io'),
      { releaseDoc } = await load('engines/file/importer')
    const tabs: Tab[] = [],
      sig = new AbortController().signal
    for (let i = 0; i < 10; i++) {
      const g = surface(48, 48)
      g.fillStyle = 'hsl(' + 36 * i + ' 80% 45%)'
      g.fillRect(0, 0, 48, 48)
      const d = createDocument(
        { width: 48, height: 48, name: 'Tab ' + i, background: 'white' },
        resources.add(await createImageBitmap(g.canvas)),
      )
      d.precision = { ...defaults(d), guides: [guide(i, 0, 90)] }
      state().add(d)
      state().zoom(1 + i * 0.1)
      state().edit(d.activeLayerId, 'unique ' + i)
      tabs.push(tab())
    }
    for (let k = 0; k < 3; k++)
      for (const [i, t] of tabs.entries()) {
        state().activate(t.doc.id)
        state().selectTool(i % 2 ? 'move' : 'hand')
        state().history('undo')
        if (tab().doc.layers[1]!.name !== 'Tab ' + i) throw Error('undo')
        state().history('redo')
        if (
          tab().view.zoom !== t.view.zoom ||
          tab().doc.precision!.guides[0]!.point.x !== i ||
          tab().doc.layers[1]!.name !== 'unique ' + i ||
          tab().stateId !== t.stateId
        )
          throw Error('independent')
        if (!k && i % 3 === 0) {
          const o = await deserialize((await serialize(tab().doc, tab().view, sig)).file, sig)
          if (o.doc.layers[1].name !== 'unique ' + i) throw Error('saved')
          releaseDoc(o.doc)
        }
      }
    for (const t of tabs) state().close(t.doc.id)
    return [state().tabs.length, resources.count]
  })
  expect(data).toEqual([0, 0])
})

test('Milestone · 50 shared transforms and independent styles survive source replacement', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      state = w.getState,
      tab = (): Tab => current(state())
    const { surface } = await load('engines/blend/renderer'),
      { resources } = await load('services/resources')
    const { publish, convert, openContents, saveContents } = await load('services/smart'),
      { effect } = await load('services/advanced')
    const { createDocument } = await load('core/document/model'),
      { matrix, transformed, mul, rotate, translate } = await load('engines/transform/matrix')
    const { makeStyle, makeFx } = await load('engines/styles/model'),
      sig = new AbortController().signal
    const g = surface(32, 32)
    g.fillRect(0, 0, 32, 32)
    const d = createDocument(
      { name: 'Shared', background: 'transparent', width: 960, height: 540 },
      resources.add(await createImageBitmap(g.canvas)),
    )
    d.layers[1].width = d.layers[1].height = 32
    state().add(d)
    await convert(tab(), sig)
    const t = tab(),
      source = t.doc.layers[1]!
    const icons = Array.from({ length: 50 }, (_, i) => ({
      ...transformed(
        source,
        mul(translate((i % 10) * 72 + 60, Math.floor(i / 10) * 84 + 60), rotate(i * 7)),
      ),
      id: crypto.randomUUID(),
      style: makeStyle(makeFx('colorOverlay', { opacity: 10 + i })),
    }))
    publish(
      t,
      'duplicateLayer',
      { ...t.doc, layers: [t.doc.layers[0], ...icons], activeLayerId: icons[0]!.id },
      [icons[0]!.id],
    )
    const fingerprint = () =>
      JSON.stringify(
        tab()
          .doc.layers.slice(1)
          .map((l) => [matrix(l), l.style]),
      )
    const before = fingerprint()
    await openContents(tab(), source.smart!.asset, sig)
    effect(tab(), { op: 'addEffect', type: 'invert' })
    await saveContents(tab(), sig)
    state().activate(t.doc.id)
    const applied = tab().doc.layers.slice(1)
    const valid =
      before === fingerprint() &&
      applied.every((l) => l.smart?.asset.revision === 2) &&
      new Set(applied.map((l) => l.resourceId)).size === 1
    state().history('undo')
    const undo = before === fingerprint() && tab().doc.layers[1]!.smart!.asset.revision === 1
    state().history('redo')
    return {
      valid,
      undo,
      redo: before === fingerprint() && tab().doc.layers[1]!.smart!.asset.revision === 2,
    }
  })
  expect(result).toEqual({ valid: true, undo: true, redo: true })
})
