import { test, expect } from '@playwright/test'
import { writeFileSync, mkdirSync } from 'node:fs'
test('Visual references · organic texture, stone, wood, wire, cracked print and local sample constraints', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  const { url, scenes } = await page.evaluate(async () => {
    const load = (s: string) => import('/src/' + s + '.ts')
    const { Snapshot } = await load('engines/clone/sampler'),
      { prepare } = await load('engines/patch/geometry'),
      { defaults } = await load('engines/patch/model')
    const { pixels } = await load('engines/selection/mask'),
      { execute } = await load('engines/patch/engine'),
      { index } = await load('engines/healing/model')
    const board = document.createElement('canvas'),
      g = board.getContext('2d')!
    const width = 128,
      height = 128,
      box = { width, height, x: 0, y: 0 },
      size = 168
    const scenes = ['grass', 'noise', 'stone', 'wood', 'wire', 'crack'] as const
    board.width = 5 * size + 94
    board.height = 6 * size + 48
    g.fillStyle = '#15191e'
    g.fillRect(0, 0, board.width, board.height)
    g.fillStyle = '#dce1e7'
    g.font = '14px Arial'
    ;['Original', 'Damaged', 'Clone', 'Mean', 'Patch'].forEach((s, i) =>
      g.fillText(s, 96 + i * size, 26),
    )
    const tile = document.createElement('canvas')
    tile.width = width
    tile.height = height
    const ctx = tile.getContext('2d')!
    const noise = (x: number, y: number) => {
      const a = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
      return a - Math.floor(a) - 0.5
    }
    for (const [row, scene] of scenes.entries()) {
      const data = new Uint8ClampedArray(width * height * 4),
        points = new Set<number>()
      g.fillText(scene, 16, 48 + row * size + 80)
      const mask = pixels(box, box, (x: number, y: number) => {
        const a = x - 64,
          b = y - 64,
          n = noise(x, y),
          j = y * width + x
        const rgb =
          scene === 'grass'
            ? [55, 108, 37].map(
                (v) => v + n * 35 + noise(x >> 1, y >> 2) * 31 + Math.sin(y * 0.35) * 12,
              )
            : scene === 'noise'
              ? [160, 122, 120].map((v) => v + n * 23)
              : scene === 'stone'
                ? [121, 120, 105].map(
                    (v) =>
                      v + n * 38 + noise(x >> 3, y >> 3) * 16 + Math.sin(x * 0.11 + y * 0.24) * 21,
                  )
                : scene === 'wood'
                  ? [155, 105, 60].map(
                      (v) => v + 24 * Math.sin(0.64 * x + 0.9 * Math.sin(y * 0.08)) + n * 16,
                    )
                  : scene === 'wire'
                    ? x > 68 && y > 37
                      ? [184, 143, 92]
                      : [99, 163, 191]
                    : [152, 140, 121].map((v) => v + 0.46 * x + n * 10)
        data.set([...rgb, 255], 4 * j)
        const hole =
          scene === 'wire'
            ? Math.abs(y - 50 - x * 0.25) < 2 && Math.abs(a) < 50
            : scene === 'crack'
              ? Math.abs(a - 8 * Math.sin(b * 0.23)) < 5 && Math.abs(b) < 48
              : scene === 'grass'
                ? Math.hypot(a, b) < 18 + 6 * Math.cos(Math.atan2(a, b) * 5)
                : Math.abs(a) <= 10 && Math.abs(b) <= 10
        if (hole) points.add(j)
        return hole ? 255 : 0
      })
      const original = data.slice()
      for (const i of points) data.set([0, 0, 0], i * 4)
      const snap = new Snapshot(box, () => ({ ...box, data })),
        o = {
          ...defaults(),
          auto: true,
          grow: 0,
          quality: 'hlHigh',
          intent: scene === 'wood' || scene === 'stone' ? 'ptTexture' : 'ptInpaint',
        }
      const source =
        scene === 'wood' ? pixels(box, box, (x: number) => (x > 88 ? 255 : 0)) : undefined
      const draft = {
        o: { ...o, area: source ? 'hlCustom' : 'hlAuto' },
        selection: mask,
        include: source,
      }
      const result = await execute(prepare(snap, draft), () => {})
      if (result.missing) throw Error(scene + ' unresolved')
      const out = data.slice(),
        mean = data.slice(),
        clone = data.slice()
      const avg = [0, 1, 2].map(
        (c) =>
          data.reduce((s, v, i) => s + (i % 4 === c ? v : 0), 0) / (width * height - points.size),
      )
      for (const i of points) {
        const x = i % width,
          y = Math.floor(i / width),
          k = index(result.box, x, y)
        if (!result.coverage[k]) throw Error('missing ' + scene)
        if (source && (result.offsets[k] % result.field.width) + result.field.x <= 88)
          throw Error('excluded')
        for (let c = 0; c < 3; c++) {
          out[4 * i + c] = result.rgb[3 * k + c]
          mean[4 * i + c] = avg[c]!
          const step = scene === 'grass' ? 48 : 32,
            source = i + (x < 64 ? step : -step)
          if (points.has(source)) throw Error('Damaged clone reference')
          clone[4 * i + c] = data[4 * source + c]!
        }
      }
      if (!out.every((v, i) => points.has(i >> 2) || v === original[i])) throw Error('outside')
      ;[original, data, clone, mean, out].forEach((a, col) => {
        ctx.putImageData(new ImageData(a, width, height), 0, 0)
        g.drawImage(tile, 94 + col * size, 44 + row * size, 160, 160)
      })
    }
    return { scenes, url: board.toDataURL().split(',')[1]! }
  })
  mkdirSync('.tmp', { recursive: true })
  writeFileSync('.tmp/patch-materials.png', Buffer.from(url, 'base64'))
  expect(scenes).toHaveLength(6)
})
