import { test, expect } from '@playwright/test'
import { unzipSync, zipSync } from 'fflate'
import { button, fixture } from './helpers'
test('Layer Mask · damaged and missing resources and mask size budget fail before publication', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(await fixture(page))
  await expect(page.locator('.layer')).toHaveCount(2)
  await button(page, 'Add Layer Mask').click()
  const saved = await page.evaluate(async () => {
    const load = (k: string) => import('/src/' + k + '.ts')
    const { getTab } = await load('services/selection'),
      t = getTab()
    const { serialize } = await load('engines/file/project/io')
    const file = await serialize(t.doc, t.view, new AbortController().signal)
    return { id: t.stateId, data: Array.from(new Uint8Array(await file.file.arrayBuffer())) }
  })
  const files = unzipSync(Uint8Array.from(saved.data))
  const key = Object.keys(files).find((k) => k.startsWith('assets/selection/'))!
  expect(files[key]?.length).toBe(8)
  const truncated = zipSync({ ...files, [key]: files[key]!.slice(0, 6) })
  const damaged = files[key]!.slice()
  damaged[7] = 128
  const mismatched = zipSync({ ...files, [key]: damaged })
  delete files[key]
  const missing = zipSync(files)
  const result = await page.evaluate(
    async (cases) => {
      const load = (k: string) => import('/src/' + k + '.ts')
      const { getTab } = await load('services/selection'),
        t = getTab()
      const { deserialize } = await load('engines/file/project/io')
      const { resources } = await load('services/resources')
      const n = resources.count
      const errors = []
      for (const a of cases) {
        try {
          await deserialize(new Blob([new Uint8Array(a)]), new AbortController().signal)
          errors.push('unexpected success')
        } catch (e) {
          errors.push((e as Error).message)
        }
      }
      const { build } = await load('engines/selection/mask')
      const { maskBytes } = await load('engines/masks/raster')
      const { fillMask } = await load('services/masks')
      const { layer } = await load('services/layerMask')
      // Repeat an immutable, nonuniform tile to exercise the logical 192 MiB budget without exhausting the host.
      const tile = new Uint8Array(65536)
      tile[5] = 255
      const dense = () => build({ width: 8192, height: 8192 }, 0, () => tile)
      const { useWorkspace } = await load('stores/workspace')
      const w = useWorkspace.getState(),
        { createDocument } = await load('core/document/model')
      const archived = Array.from({ length: 3 }, () => ({ mask: dense() }))
      const size = maskBytes(t.doc.layers, { saved: archived })
      const doc = createDocument({
        name: 'Budget',
        width: 512,
        height: 512,
        background: 'transparent',
      })
      w.add(doc)
      w.perform({ kind: 'newLayer' })
      const { addMask, changeMask } = await load('services/masks')
      addMask(getTab(), 'lmReveal')
      const testTab = getTab(),
        before = layer(testTab).pasteMask
      const { publish } = await load('services/smart')
      const layers = testTab.doc.layers.map((l: { id: string }) =>
        l.id === testTab.doc.activeLayerId
          ? { ...l, pasteMask: { ...before, width: 8192, height: 8192, pixels: dense() } }
          : l,
      )
      publish(testTab, 'lmFill', { ...testTab.doc, layers })
      for (let i = 0; i < 3; i++) {
        w.perform({ kind: 'duplicateLayer' })
        const now = getTab(),
          copy = layer(now)
        publish(now, 'lmFill', {
          ...now.doc,
          layers: now.doc.layers.map((v: { id: string }) =>
            v.id === copy.id ? { ...v, pasteMask: { ...copy.pasteMask, pixels: dense() } } : v,
          ),
        })
      }
      const limit = getTab()
      let refused = false
      try {
        changeMask(limit, 'invert')
      } catch (e) {
        refused = (e as Error).message === 'tooLarge'
      }
      const unchanged = limit === getTab()
      await fillMask(limit, 255, true)
      const recovered = layer(getTab()).pasteMask.pixels.bytes === 0
      w.close(limit.doc.id)
      return {
        errors,
        refused,
        unchanged,
        recovered,
        size,
        state: getTab().stateId,
        leaks: resources.count - n,
      }
    },
    [truncated, mismatched, missing].map((v) => Array.from(v)),
  )
  expect(result).toMatchObject({
    refused: true,
    unchanged: true,
    recovered: true,
    size: 192 * 1024 ** 2,
    state: saved.id,
    leaks: 0,
  })
  expect(result.errors).toEqual(['invalidProject', 'integrityError', 'invalidProject'])
})
