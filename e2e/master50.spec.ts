import { test, expect } from '@playwright/test'
test('live luminosity follows descendants of a source group through history', async ({
  page: p,
}) => {
  await p.goto('/')
  const samples = await p.evaluate(async () => {
    const load = (name: string) => import('/src/' + name + '.ts')
    const { createDocument } = await load('core/document/model'),
      { layerDefaults } = await load('core/layer/model'),
      { current, useWorkspace } = await load('stores/workspace'),
      { recipe, assign, input } = await load('services/luma'),
      { defaults } = await load('engines/luma/model'),
      { generate } = await load('engines/luma/engine'),
      { publish } = await load('services/smart'),
      { at } = await load('engines/selection/mask')
    const w = useWorkspace.getState(),
      t = () => current(useWorkspace.getState()),
      d = () => t().doc
    const doc = createDocument({ name: 'Source group', width: 16, height: 16, background: 'white' })
    const layer = (type: string) => ({ ...layerDefaults(type, 16, 16), type, resourceId: null })
    const group = layer('group'),
      owner = layer('raster')
    w.add({
      ...doc,
      layers: [{ ...doc.layers[0], parentId: group.id }, group, owner],
      activeLayerId: owner.id,
      selectedLayerIds: [owner.id],
    })
    const ref = 'layer:' + group.id,
      v = defaults(),
      sample = () => at(d().layers[2].pasteMask.pixels, 0, 0)
    assign(
      t(),
      generate(input(d(), ref), v),
      recipe(t(), v, ref, true),
      'layer',
      -1,
      'surfaceBlur',
      'replace',
    )
    const values = [sample()]
    publish(t(), 'luMask', {
      ...d(),
      layers: [{ ...d().layers[0], visible: false }, d().layers[1], d().layers[2]],
    })
    values.push(sample())
    w.history('undo')
    values.push(sample())
    w.history('redo')
    return [...values, sample()]
  })
  expect(samples).toEqual([255, 0, 255, 0])
})
test('A4 landscape preserves print resolution', async ({ page: p }) => {
  await p.goto('/')
  await p.locator('.presets button').filter({ hasText: 'A4' }).click()
  await p.locator('dialog .fields button').first().click()
  await p.locator('dialog .primary').click()
  await expect(p.locator('.layer').first()).toBeVisible()
  const data = await p.evaluate(async () => {
    const path = '/src/stores/workspace.ts'
    const { current, useWorkspace } = await import(path)
    const { width, height, resolution } = current(useWorkspace.getState()).doc
    return [width, height, resolution]
  })
  expect(data).toEqual([3508, 2480, 300])
})

test('print units, raster inserts, Korean input, partial selection, empty selection and native restore', async ({
  page: p,
}) => {
  await p.goto('/')
  await p.locator('.start .primary').first().click()
  const dialog = p.locator('dialog')
  await dialog.locator('select').first().selectOption('texture4K')
  await expect(dialog.locator('.new-summary')).toContainText('4096 × 4096')
  await dialog.locator('select').nth(1).selectOption('inches')
  await dialog.locator('input[type=number]').nth(0).fill('4')
  await dialog.locator('input[type=number]').nth(1).fill('3')
  await dialog.locator('input[type=number]').nth(2).fill('100')
  await expect(dialog.locator('.new-summary')).toContainText('400 × 300')
  await dialog.locator('.primary').click()
  const activate = async (name: string) =>
    p.locator('.toolbar').getByRole('button', { name, exact: true }).click()
  const apply = async () => {
    await dialog.locator('.primary').click()
    await expect(dialog).toHaveCount(0)
  }
  await activate('Gradient Tool')
  await apply()
  await activate('Shape Tool')
  await dialog.locator('[type=checkbox]').check()
  await apply()
  await activate('Type Tool')
  const input = dialog.locator('input[type=text]')
  await input.fill('한글 A')
  await input.dispatchEvent('keydown', { key: 'b', code: 'KeyB', isComposing: true })
  await apply()
  await expect(p.locator('.layer')).toHaveCount(4)
  await p.keyboard.press('Control+z')
  await expect(p.locator('.layer')).toHaveCount(3)
  await p.keyboard.press('Control+Shift+z')
  await expect(p.locator('.layer')).toHaveCount(4)
  const mask = async (value: number) =>
    p.evaluate(async (value) => {
      const load = (name: string) => import('/src/' + name + '.ts')
      const { current, useWorkspace } = await load('stores/workspace'),
        { select } = await load('services/luma'),
        { solid } = await load('engines/channels/model')
      const t = current(useWorkspace.getState())
      select(t, solid(t.doc, value), 'replace', 'none')
    }, value)
  await mask(128)
  await activate('Shape Tool')
  await apply()
  const restored = await p.evaluate(async () => {
    const load = (name: string) => import('/src/' + name + '.ts')
    const { current, useWorkspace } = await load('stores/workspace'),
      { serialize, deserialize } = await load('engines/file/project/io'),
      { raw, rendered } = await load('services/channels'),
      { releaseDoc } = await load('engines/file/importer')
    const t = current(useWorkspace.getState()),
      s = new AbortController().signal
    const f = await serialize(t.doc, t.view, s),
      { doc } = await deserialize(f.file, s)
    try {
      const id = 4 * (150 * 400 + 200) + 3
      const a = rendered(t.doc),
        b = rendered(doc)
      return [
        doc.layers[3].name,
        raw(doc, doc.layers[4]).data[id],
        a.data.every((n: number, i: number) => n === b.data[i]),
      ]
    } finally {
      releaseDoc(doc)
    }
  })
  expect(restored).toEqual(['한글 A', 128, true])
  await mask(0)
  await activate('Shape Tool')
  await expect(dialog.locator('.primary')).toBeDisabled()
  await p.keyboard.press('Escape')
  await expect(p.locator('.layer')).toHaveCount(5)
})

test('registered shortcuts are unique, stale luminosity dialogs do not revive on tab switch', async ({
  page: p,
}) => {
  await p.goto('/')
  await p.locator('.start .primary').first().click()
  await p.locator('dialog .primary').click()
  const menu = async (m: string, i: string) => {
    await p.locator('.menu').getByRole('button', { name: m, exact: true }).first().click()
    await p.getByRole('menuitem').filter({ hasText: i }).first().click()
  }
  await menu('Edit', 'Keyboard Shortcuts')
  await p.locator('.key-list button').first().waitFor()
  const defs = await p
    .locator('.key-list button')
    .evaluateAll((rows) =>
      rows
        .map((b) => [b.querySelector('span')!.textContent!, b.querySelector('kbd')!.textContent!])
        .filter((a) => a[1]),
    )
  console.log('BINDINGS50 ' + JSON.stringify(defs))
  expect(new Set(defs.map((a) => a[1])).size).toBe(defs.length)
  await p.keyboard.press('Escape')
  await p.locator('[data-tab=luPanel]').click()
  await p.locator('.lu-panel .ch-primary').click()
  await expect(p.locator('dialog')).toBeVisible()
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace } = await load('stores/workspace'),
      w = useWorkspace.getState(),
      t = current(w)
    const { createDocument } = await load('core/document/model')
    w.add(createDocument({ name: 'Next', width: 48, height: 48, background: 'white' }))
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    w.activate(t.doc.id)
  })
  await expect(p.locator('dialog')).toHaveCount(0)
  await expect(p.locator('.tabs')).toContainText('Next')
})
