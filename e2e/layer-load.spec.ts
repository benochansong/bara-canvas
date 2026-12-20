import { test, expect } from '@playwright/test'
import { button } from './helpers'
test('G · measure shared-image stacks, list scrolling, filtering and cleanup', async ({ page }) => {
  test.setTimeout(120000)
  await page.goto('/')
  for (const count of [10, 50, 100, 300, 500]) {
    const result = await page.evaluate(async (count) => {
      const load = (p: string) => import(p)
      const { current, useWorkspace } = await load('/src/stores/workspace.ts')
      const { createDocument } = await load('/src/core/document/model.ts')
      const { resources } = await load('/src/services/resources.ts')
      const { merge } = await load('/src/services/merge.ts')
      const { serialize, deserialize } = await load('/src/engines/file/project/io.ts')
      const { cache } = await load('/src/engines/render/cache.ts')
      const { composite } = await load('/src/engines/render/compositor.ts')
      const c = document.createElement('canvas')
      c.width = c.height = 64
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#0db9ee'
      ctx.fillRect(0, 0, 40, 40)
      const doc = createDocument(
        { width: 64, height: 64, name: 'Load', background: 'transparent' },
        resources.add(await createImageBitmap(c)),
      )
      const state = useWorkspace.getState(),
        tab = () => current(useWorkspace.getState())
      const frame = () =>
        new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
      const m: Record<string, number> = {}
      const start = performance.now()
      while (doc.layers.length < count)
        doc.layers.push({
          ...doc.layers[1],
          id: crypto.randomUUID(),
          name: 'Test ' + doc.layers.length,
        })
      doc.activeLayerId = doc.layers.at(-1).id
      m.create = performance.now() - start
      async function time(key: string, run: () => unknown, paint = true) {
        const t = performance.now()
        await run()
        if (paint) await frame()
        m[key] = performance.now() - t
      }
      await time('panel', () => state.add(doc))
      await time(
        'thumbnail',
        () => {
          ctx.clearRect(0, 0, 64, 64)
          composite(ctx, doc, doc.layers[1])
          ctx.getImageData(1, 1, 1, 1)
        },
        false,
      )
      await time('add', () => state.perform({ kind: 'newLayer' }))
      state.history('undo')
      await frame()
      await time('duplicate', () => state.perform({ kind: 'duplicateLayer' }))
      await time('select', () =>
        state.selectLayers(
          tab()
            .doc.layers.slice(-5)
            .map((l: { id: string }) => l.id),
        ),
      )
      await time('drop', () =>
        state.perform({ kind: 'drop', target: doc.layers[1].id, where: 'above' }),
      )
      await time('opacity', () => state.perform({ kind: 'attributes', values: { opacity: 0.6 } }))
      await time('blend', () =>
        state.perform({ kind: 'attributes', values: { blendMode: 'multiply' } }),
      )
      await time('group', () => state.perform({ kind: 'groupLayers' }))
      await time('merge', () => merge(tab(), 'mergedCopy'))
      const { signal } = new AbortController()
      let file: Blob
      await time(
        'save',
        async () => {
          file = (await serialize(tab().doc, tab().view, signal)).file
        },
        false,
      )
      const session = tab().session
      m.bytes = resources.bytes(tab().doc) + cache.stats(session).bytes
      state.close(doc.id)
      m.closed = resources.count + cache.stats(session).count
      await time('open', async () => {
        const restored = await deserialize(file, signal)
        state.add(restored.doc)
      })
      const list = document.querySelector('.layer-list')!
      await time('scroll', () => {
        list.scrollTop = list.scrollHeight
      })
      return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, +v.toFixed(2)]))
    }, count)
    console.log('LAYERS', count, JSON.stringify(result))
    expect(result.closed).toBe(0)
    await expect(page.locator('.layer-list')).toBeVisible()
    const find = page.getByRole('searchbox')
    await find.fill('Test')
    await expect(page.locator('.layer')).not.toHaveCount(0)
    await button(page, 'Clear search and filter').click()
    const rows = page.locator('.select-layer')
    await rows.first().click()
    await rows.nth(1).click({ modifiers: ['Control'] })
    await button(page, 'Group Layers').click()
    const accept = page.getByRole('dialog').getByRole('button', { name: 'Group Layers' })
    if (await accept.isVisible()) await accept.click()
    expect(
      await page.evaluate(async () => {
        const load = (p: string) => import(p)
        const { current, useWorkspace } = await load('/src/stores/workspace.ts')
        const { resources } = await load('/src/services/resources.ts')
        const state = useWorkspace.getState(),
          tab = current(state)
        const grouped = tab.doc.layers.filter((l: { type: string }) => l.type === 'group').length
        state.close(tab.doc.id)
        return [resources.count, grouped]
      }),
    ).toEqual([0, 2])
  }
})
