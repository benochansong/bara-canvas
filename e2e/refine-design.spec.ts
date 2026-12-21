import { test, expect } from '@playwright/test'
import type { Tab } from '../src/stores/workspace'
test('Refine · eight synthetic cutout workflows', async ({ page: p }) => {
  test.setTimeout(120000)
  await p.goto('/')
  const results = await p.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { current, useWorkspace: w } = await load('stores/workspace'),
      a = w.getState(),
      tab = (): Tab => current(w.getState())
    const { createDocument } = await load('core/document/model'),
      { resources } = await load('services/resources'),
      { surface } = await load('engines/blend/renderer')
    const { reader } = await load('engines/color/source')
    const mask = () => tab().doc.marquee!.active!
    async function create(name: string, draw: (g: CanvasRenderingContext2D) => void) {
      const c = surface(320, 320)
      draw(c)
      const doc = createDocument(
        { width: 320, height: 320, name, background: 'transparent' },
        resources.add(await createImageBitmap(c.canvas)),
      )
      c.canvas.width = 0
      a.add(doc)
      a.selectTool('hand')
      await new Promise((r) => setTimeout(r, 120))
    }

    const { apply } = await load('services/selection'),
      {
        open,
        draw,
        settings,
        display,
        output,
        apply: commit,
        close,
      } = await load('services/refine')
    const { get } = await load('stores/refine'),
      { mark, brushDefaults } = await load('engines/refine/model')
    const { at, pixels } = await load('engines/selection/mask')
    const ensure = (ok: unknown, msg: string) => {
      if (!ok) throw Error(msg + ' ' + (get()?.error ?? ''))
    }
    const wait = async () => {
      const deadline = performance.now() + 30000
      while (get()?.busy && performance.now() < deadline)
        await new Promise((r) => setTimeout(r, 10))
      ensure(get() && !get().error && !get().busy, 'ready')
      return get().preview
    }
    const box = (x: number, y: number, width: number, height: number) =>
      pixels(tab().doc, { x, y, width, height }, (u: number, v: number) =>
        u >= x && v >= y && u < x + width && v < y + height ? 255 : 0,
      )
    const edit = async (t: string, points: number[][], opts = {}) => {
      draw({
        tool: t,
        points: points.map(([x, y]) => mark({ x, y })),
        brush: { ...brushDefaults, ...opts },
      })
      return wait()
    }
    const read = async (t: Tab, x: number, y: number) =>
      (await reader(t.doc, { source: 'mgRendered', effects: true })({ x, y, width: 1, height: 1 }))
        .data[3]
    const finish = async (target: string, opts = {}) => {
      output({ target, ...opts })
      await wait()
      await commit()
      ensure(!get(), 'commit ' + target)
    }

    const png = async () => {
      const { deliver } = await load('engines/refine/output')
      const v = get()
      let url = ''
      const click = HTMLAnchorElement.prototype.click
      HTMLAnchorElement.prototype.click = function () {
        url = this.href
      }
      try {
        await deliver({ ...v, output: { ...v.output, target: 'smPNG' } }, () => true)
      } finally {
        HTMLAnchorElement.prototype.click = click
      }
      const blob = await (await fetch(url)).blob()
      const im = await createImageBitmap(blob),
        c = surface(im.width, im.height)
      c.drawImage(im, 0, 0)
      im.close()
      const alpha = (x: number, y: number) => c.getImageData(x, y, 1, 1).data[3]
      ensure(!alpha(0, 0) && alpha(160, 160), 'png')
      close()
      return alpha
    }
    const { transparency } = await load('services/selectedPixels')
    const waitPaint = () => new Promise((r) => setTimeout(r, 80))
    await create('Portrait', (g) => {
      g.fillStyle = '#dfddee'
      g.fillRect(0, 0, 320, 320)
      g.fillStyle = '#202035'
      g.fillRect(95, 58, 126, 225)
      g.fillStyle = '#d3a585'
      g.fillRect(112, 89, 96, 103)
      g.fillStyle = '#202035'
      for (let x = 99; x < 220; x += 4) g.fillRect(x, 50 + (x % 9), 2, 15)
    })
    apply(tab(), box(95, 58, 126, 225))
    open(tab())
    await wait()
    const portrait = await edit(
      'smRefine',
      [
        [100, 58],
        [220, 58],
      ],
      { size: 32, radius: 11 },
    )
    ensure(portrait.mask.count !== mask().count, 'edge brush')
    display({ mode: 'moBlackBg' })
    await waitPaint()
    display({ mode: 'moWhiteBg' })
    await waitPaint()
    await finish('smNew')
    ensure((await read(tab(), 160, 160)) && !(await read(tab(), 0, 0)), 'portrait')
    a.close(tab().doc.id)
    await create('Product', (g) => {
      g.fillStyle = 'white'
      g.fillRect(0, 0, 320, 320)
      g.fillStyle = '#3b56a0'
      g.fillRect(81, 52, 158, 216)
    })
    apply(tab(), box(81, 52, 158, 216))
    open(tab())
    settings({ smooth: 12, feather: 0.8, shift: -8 })
    await wait()
    const product = await png()
    ensure(product(81, 100)! < 255, 'product edge')
    a.close(tab().doc.id)
    await create('Pet', (g) => {
      g.fillStyle = '#72c3cf'
      g.fillRect(0, 0, 320, 320)
      g.fillStyle = '#6a3523'
      g.fillRect(90, 90, 140, 160)
      for (let y = 93; y < 246; y += 3) g.fillRect(82 + (y % 7), y, 158, 1)
    })
    open(tab())
    await wait()
    await edit(
      'smQuick',
      [
        [148, 160],
        [160, 162],
      ],
      { mode: 'smReplace', size: 12 },
    )
    settings({ smart: true, radius: 6, thin: true })
    display({ diagnostic: 'smHair' })
    const pet = await wait()
    ensure(at(pet.mask, 160, 160) && pet.guide.count && !at(pet.mask, 1, 1), 'pet')
    close()
    a.close(tab().doc.id)
    await create('Leaves', (g) => {
      g.fillStyle = '#379362'
      g.fillRect(159, 80, 3, 210)
      for (let i = 0; i < 12; i++) g.fillRect(145 + (i % 2) * 14, 90 + 10 * i, 16, 7)
      g.clearRect(159, 121, 1, 1)
      g.clearRect(160, 132, 1, 1)
    })
    transparency(tab())
    open(tab())
    settings({ holes: 5, thin: true })
    await wait()
    await finish('smSelection')
    ensure(!at(mask(), 159, 121) && at(mask(), 160, 132) && at(mask(), 160, 255), 'leaf and branch')
    a.close(tab().doc.id)
    await create('Key', (g) => {
      g.fillStyle = '#00f000'
      g.fillRect(0, 0, 320, 320)
      g.fillStyle = '#788214'
      g.fillRect(70, 45, 180, 240)
      g.fillStyle = '#f01428'
      g.fillRect(73, 48, 174, 234)
    })
    const cr = await load('services/range')
    cr.openRange(tab())
    cr.change({ ...(await load('engines/range/settings')).defaults, fuzz: 4 })
    await cr.samplePoint({ x: 10, y: 10 }, 'crPick')
    const { range } = await load('stores/range')
    while (range().progress !== undefined) await waitPaint()
    await cr.commit()
    ;(await load('services/selection')).command(tab(), 'selInvert')
    open(tab())
    settings({ decontaminate: true, amount: 100, luma: false, reach: 5 })
    const patches = (await wait()).patches.length
    ensure(patches > 0, 'spill patches')
    await finish('smNew')
    const changed = await reader(tab().doc, { source: 'mgRendered', effects: true })({
      x: 71,
      y: 140,
      width: 1,
      height: 1,
    })
    ensure(changed.data[1] < 130, 'green reduced')
    a.close(tab().doc.id)
    await create('Character', (g) => {
      g.fillStyle = '#e63751'
      g.fillRect(100, 95, 112, 150)
      g.fillStyle = 'rgba(50,140,250,.5)'
      g.fillRect(213, 130, 65, 7)
    })
    transparency(tab())
    open(tab())
    await wait()
    await edit(
      'smBrush',
      [
        [215, 132],
        [272, 132],
      ],
      { size: 4, mode: 'smFG' },
    )
    const game = await png()
    ensure(game(242, 132) === 128, 'weapon glow')
    a.close(tab().doc.id)
    await create('Architecture', (g) => {
      g.fillStyle = '#374252'
      g.fillRect(64, 45, 192, 240)
      g.clearRect(120, 86, 40, 60)
    })
    transparency(tab())
    open(tab())
    settings({ holes: 80, thin: true })
    await wait()
    await finish('smNewMask')
    ensure(
      (await read(tab(), 64, 50)) && !(await read(tab(), 130, 90)) && !(await read(tab(), 63, 50)),
      'straight',
    )
    a.close(tab().doc.id)
    await create('Chain', (g) => {
      g.fillStyle = '#fcd38a'
      g.fillRect(40, 159, 240, 2)
      g.fillRect(155, 154, 11, 11)
      g.fillStyle = '#fff'
      g.fillRect(158, 155, 2, 3)
    })
    transparency(tab())
    open(tab())
    settings({ noise: 1, thin: true })
    await wait()
    const chain = await png()
    ensure(chain(50, 160), 'links')
    return { patches, green: changed.data[1], wire: chain(50, 160), weapon: game(242, 132) }
  })
  console.log('DESIGN28', results)
  expect(results.patches).toBeGreaterThan(0)
})
