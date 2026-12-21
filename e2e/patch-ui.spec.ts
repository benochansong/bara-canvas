import { test, expect, type Page } from '@playwright/test'
import { button, menu } from './helpers'
async function setup(p: Page) {
  await p.goto('/')
  await button(p, 'File').waitFor()
  const bytes = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 300
    const g = c.getContext('2d')!
    g.fillStyle = '#6496c8'
    g.fillRect(0, 0, 512, 300)
    g.fillStyle = '#000'
    g.fillRect(299, 149, 3, 3)
    g.fillRect(249, 149, 3, 3)
    g.fillStyle = '#bedcf5'
    g.fillRect(40, 20, 110, 110)
    return c.toDataURL().split(',')[1]!
  })
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'Texture.png',
      mimeType: 'image/png',
      buffer: Buffer.from(bytes, 'base64'),
    })
  await expect(p.locator('.layer')).toHaveCount(2)
  await p.evaluate(async () => {
    const k = '/src/stores/workspace.ts'
    ;(await import(k)).useWorkspace.getState().zoom(1)
  })
  await p.keyboard.press('j')
  await expect(p.locator('.hl-bar')).toContainText('Healing Settings')
}
async function read(p: Page, x = 300, y = 150) {
  return p.evaluate(
    async ({ x, y }) => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const t = (await load('services/selection')).getTab()
      return {
        n: t.past.length,
        layers: t.doc.layers.length,
        pixel: Array.from(
          (await load('engines/file/output')).render(t.doc).getImageData(x, y, 1, 1).data,
        ),
      }
    },
    { x, y },
  )
}
async function area(p: Page) {
  const box = (await p.locator('.stage').boundingBox())!
  return { x: box.x + box.width / 2 - 256, y: box.y + box.height / 2 - 150 }
}

async function drag(p: Page, x: number, y: number, u: number, v: number) {
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(u, v, { steps: 10 })
  await p.mouse.up()
}
async function select(p: Page) {
  await setup(p)
  await p.keyboard.press('Shift+j')
  await p.keyboard.press('Shift+j')
  const bar = p.locator('.pt-bar')
  await bar.getByLabel('Selection Mode', { exact: true }).selectOption('selRect')
  const { x, y } = await area(p)
  await drag(p, x + 291, y + 141, x + 309, y + 159)
  await expect(bar.getByText('Content-Aware Fill…')).toBeEnabled()
  return { bar, x, y }
}
test('Source patch, move, local cancel, commit, undo and redo', async ({ page: p }) => {
  const { bar, x, y } = await select(p),
    before = await read(p)
  await drag(p, x + 300, y + 150, x + 355, y + 150)
  await expect(bar.getByText('Apply')).toBeEnabled()
  await expect(p.locator('.pt-feedback')).toContainText('Confidence Map')
  expect(await read(p)).toEqual(before)
  await p.keyboard.press('Escape')
  expect(await read(p)).toEqual(before)
  await drag(p, x + 291, y + 141, x + 309, y + 159)
  await drag(p, x + 300, y + 150, x + 355, y + 150)
  await expect(p.locator('.pt-feedback')).toContainText('Confidence Map')
  await p.keyboard.press('Enter')
  await expect.poll(async () => (await read(p)).layers).toBe(3)
  const after = await read(p)
  expect(after.pixel).toEqual([100, 150, 200, 255])
  expect(after.n).toBe(before.n + 1)
  await p.keyboard.press('Control+z')
  await expect.poll(() => read(p)).toEqual(before)
  await p.keyboard.press('Control+Shift+z')
  await expect.poll(() => read(p)).toEqual(after)
})
for (const [width, height] of [
  [1280, 720],
  [1366, 768],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
] as const) {
  test('Content fill · ' + width, async ({ page: p }) => {
    test.setTimeout(120000)
    await p.setViewportSize({ width, height })
    const { bar } = await select(p),
      before = await read(p)
    await expect(bar.getByLabel('Sample All Layers')).toBeVisible()
    await expect(bar.getByLabel('Structure', { exact: true })).toBeVisible()
    await bar.getByText('Content-Aware Fill…').click()
    const dlg = p.locator('.pt-studio'),
      apply = dlg.getByRole('button', { name: 'Apply', exact: true })
    await expect(apply).toBeEnabled({ timeout: 30000 })
    const layout = await dlg.evaluate((el) =>
      [el, ...el.querySelectorAll('header,.sm-bar,footer,.pt-panes,.pt-panel')].map((v) => [
        v.className,
        v.scrollWidth - v.clientWidth,
        v.scrollHeight - v.clientHeight,
      ]),
    )
    console.log('patch-layout', width, JSON.stringify(layout))
    await p.screenshot({ path: '.tmp/patch-' + width + '.png' })
    for (const [name, w, h] of layout) {
      expect(Number(w)).toBeLessThanOrEqual(1)
      if (!String(name).includes('pt-panel')) expect(Number(h)).toBeLessThanOrEqual(1)
    }
    const left = (await dlg.locator('.pt-stage').first().boundingBox())!
    await dlg.getByRole('button', { name: 'Protect Brush' }).click()
    await drag(
      p,
      left.x + left.width * 0.45,
      left.y + left.height * 0.52,
      left.x + left.width * 0.47,
      left.y + left.height * 0.5,
    )
    await expect(dlg.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled()
    await dlg.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(apply).toBeEnabled({ timeout: 30000 })
    await dlg.getByLabel('Preview', { exact: true }).selectOption('ptVertical')
    await expect(dlg.locator('.pt-stage')).toHaveCount(1)
    await dlg.getByLabel('Language').selectOption('ko')
    await expect(dlg.getByText('내용 인식 채우기', { exact: true })).toBeVisible()
    if (width !== 1366) {
      await dlg.getByRole('button', { name: '취소', exact: true }).click()
      await expect(dlg).toHaveCount(0)
      expect(await read(p)).toEqual(before)
      return
    }
    await dlg.getByLabel('언어').selectOption('en')
    await dlg.getByText('Generate Alternatives').click()
    await expect(apply).toBeEnabled({ timeout: 30000 })
    await apply.click()
    await expect(dlg.locator('footer')).toContainText('High Quality', { timeout: 30000 })
    await apply.click()
    await expect(dlg).toHaveCount(0)
    const after = await read(p)
    expect(after.layers).toBe(before.layers + 1)
    expect(after.pixel).toEqual([100, 150, 200, 255])
  })
}
test('Existing marquee · edit menu, failure preserves image and history', async ({ page: p }) => {
  await setup(p)
  await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { getTab, apply } = await load('services/selection')
    apply(
      getTab(),
      (await load('engines/selection/shapes')).shape(getTab().doc, {
        x: 285,
        y: 135,
        width: 30,
        height: 30,
      }),
    )
  })
  const base = await read(p)
  await menu(p, 'Edit', 'Content-Aware Fill…')
  const dlg = p.locator('.pt-studio')
  await dlg.locator('select[aria-label="Sampling Area"]').selectOption('hlCustom')
  await expect(dlg.locator('footer')).toContainText('Insufficient sampling area', {
    timeout: 15000,
  })
  await dlg.getByRole('button', { name: 'Cancel' }).click()
  expect(await read(p)).toEqual(base)
})
test('Switching documents discards a pending fill and settings cancel prior revisions', async ({
  page: p,
}) => {
  await setup(p)
  const clean = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { getTab, apply } = await load('services/selection')
    const w = (await load('stores/workspace')).useWorkspace.getState(),
      { createDocument } = await load('core/document/model')
    const { start, change, patch, calculate } = await load('stores/patch')
    apply(
      getTab(),
      (await load('engines/selection/shapes')).shape(getTab().doc, {
        x: 140,
        y: 48,
        width: 252,
        height: 202,
      }),
    )
    const original = getTab()
    start(original, true)
    const first = calculate('final')
    const limit = performance.now() + 15000
    while (patch().progress?.stage !== 'hlSearch' && performance.now() < limit)
      await new Promise((r) => setTimeout(r, 2))
    if (!patch().progress) throw Error('no running job')
    const revision = patch().revision
    change({ seed: 101 })
    await first
    if (patch().revision <= revision || patch().results.length) throw Error('stale')
    const next = calculate()
    w.add(createDocument({ width: 40, height: 40, background: 'white', name: 'Second' }))
    await next
    const present = (await load('stores/workspace')).useWorkspace
      .getState()
      .tabs.find((v: { session: string }) => v.session === original.session)
    return (
      present.doc === original.doc &&
      present.past.length === original.past.length &&
      !patch().session &&
      !patch().results.length
    )
  })
  expect(clean).toBeTruthy()
})
