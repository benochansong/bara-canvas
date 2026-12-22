import { test, expect } from '@playwright/test'

test('G · native RGBA filter pipeline including strip boundaries and worker progress', async ({
  page,
}) => {
  test.setTimeout(540000)
  await page.goto('/')
  for (const width of [1920, 3840, 7680]) {
    const result = await page.evaluate(async (width) => {
      const load = (s: string) => import('/src/' + s + '.ts')
      const { empty, create } = await load('engines/filters/model'),
        { compute } = await load('engines/filters/jobs')
      const height = (width * 9) / 16
      const image = new ImageData(width, height)
      for (let i = 0; i < image.data.length; i += 4) {
        image.data[i] = (i / 4) % 256
        image.data[i + 1] = (i / (width * 4)) & 255
        image.data[i + 2] = 99
        image.data[i + 3] = 255
      }
      const filters = Array.from({ length: 50 }, (_, i) => {
        const f = create(
          i === 0
            ? 'gaussianBlur'
            : i === 1
              ? 'boxBlur'
              : ['pixelate', 'mosaic', 'addNoise'][i % 3],
        )
        if (f.parameters.type === 'addNoise') f.parameters.seed += i
        if ('size' in f.parameters) f.parameters.size = 3 + (i % 8)
        return f
      })
      const start = performance.now(),
        times: number[] = []
      const data = await compute(
        'native',
        'raster',
        'session',
        { ...empty(), filters },
        image,
        1,
        new AbortController().signal,
        (p: number) => {
          if ([1, 5, 10, 20, 50].includes(Math.round(p * 50)))
            times.push(Math.round(performance.now() - start))
        },
      )
      let varied = 0
      if (data.length !== width * height * 4) throw Error('dimensions')
      for (let y = 0; y < height; y++) {
        const i = y * width * 4
        if (data[i + 3] !== 255 || data[i + 4 * width - 1] !== 255) throw Error('alpha')
        if (data[i + 2] !== 99) varied++
      }
      return { width, times, varied, mib: data.byteLength / 1048576 }
    }, width)
    console.log('SMART_NATIVE', JSON.stringify(result))
    expect(result.varied).toBeGreaterThan(0)
    expect(result.times).toHaveLength(5)
  }
})
