import { useMemo, useRef, useEffect, useState } from 'react'
import { Live } from '../scopes/Live'
import { type X, type Choice, Select } from './ui'
import { Num } from '../grade/ui'
import { useT } from '../chroma/controls'
import { render } from '../../core/chroma/lut/sample'
import { type Stack, lutSchema } from '../../core/chroma/lut/model'
import { resize } from '../../core/chroma/grade/worker'
import { type Preview } from '../../core/chroma/lut/preview'
import { hex } from '../../core/chroma/text'
type Frame = ReturnType<Preview['run']>
function Canvas({
  image,
  name,
  on,
}: {
  image: ImageData
  name: string
  on?: (a: number, b: number) => void
}) {
  const c = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    c.current!.getContext('2d')!.putImageData(image, 0, 0)
  }, [image])
  return (
    <figure>
      <canvas
        ref={c}
        width={image.width}
        height={image.height}
        onClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          on?.((e.clientX - b.x) / b.width, (e.clientY - b.y) / b.height)
        }}
      />
      <figcaption>{name}</figcaption>
    </figure>
  )
}
function Mini({ image, s, title }: { image: ImageData; s: Stack; title: string }) {
  const data = useMemo(
    () => new ImageData(render(image.data, s), image.width, image.height),
    [s, image],
  )
  return <Canvas image={data} name={title} />
}
export const views = [
  'Preview',
  'Original',
  'Side by side',
  'Vertical',
  'Horizontal',
  'Wipe',
  'Difference',
  'Reference',
  'Strength',
  '2 × 2',
  '3 × 3',
]
export function Monitor({
  x,
  hover,
  mask,
  opacity,
  on,
}: {
  x: X
  hover?: Choice
  mask?: Uint8ClampedArray
  opacity: number
  on: (a: number, b: number) => void
}) {
  const tr = useT(),
    { image, value, mode, backend, cut } = x,
    w = image.width,
    h = image.height
  const worker = useRef<Worker | undefined>(undefined),
    cached = useRef<{ wk: Worker; data: ArrayBuffer } | undefined>(undefined)
  const [frame, show] = useState<Frame>(),
    [busy, wait] = useState(true),
    [error, fail] = useState(false)
  const s = useMemo(() => (hover ? hover.value() : value), [value, hover])
  useEffect(() => () => worker.current?.terminate(), [])
  useEffect(() => {
    let active = true,
      started = false
    wait(true)
    fail(false)
    const success = (f: Frame) => {
      if (active) {
        show(f)
        wait(false)
        started = false
      }
    }
    const fallback = () => {
      worker.current?.terminate()
      worker.current = undefined
      try {
        success({ data: render(image.data, s), warn: false, engine: 'CPU' })
      } catch {
        fail(true)
        wait(false)
      }
    }
    const job = setTimeout(() => {
      if (!lutSchema.safeParse(s).success) {
        fail(true)
        wait(false)
        return
      }
      try {
        const wk = (worker.current ??= new Worker(
          new URL('../../core/chroma/lut/thread.ts', import.meta.url),
          { type: 'module' },
        ))
        started = true
        wk.onmessage = (e) => success(e.data)
        wk.onerror = fallback
        const first = s.stack[0]!
        const reuse = cached.current?.wk === wk && cached.current.data === first.table.data
        const payload = reuse
          ? {
              ...s,
              stack: [
                { ...first, table: { ...first.table, data: new ArrayBuffer(0) } },
                ...s.stack.slice(1),
              ],
            }
          : s
        wk.postMessage({ image, s: payload, cpu: backend === 'CPU', webgpu: backend === 'WebGPU' })
        cached.current = { wk, data: first.table.data }
      } catch {
        fallback()
      }
    }, 40)
    return () => {
      active = false
      clearTimeout(job)
      if (started) {
        worker.current?.terminate()
        worker.current = undefined
      }
    }
  }, [s, image, backend])
  const out = useMemo(() => {
    if (!frame || frame.data.length !== image.data.length) return image
    const pixels = new Uint8ClampedArray(frame.data)
    if (mask)
      for (let i = 0; i < pixels.length; i += 4) {
        const v = (opacity * mask[i / 4]!) / 255
        if (v < 1)
          for (let j = i; j < i + 3; j++) pixels[j] = pixels[j]! * v + image.data[j]! * (1 - v)
      }
    return new ImageData(pixels, w, h)
  }, [frame, image, mask, opacity, w, h])
  const displayed = useMemo(() => {
    if (mode === 'Original') return image
    if (!['Wipe', 'Vertical', 'Horizontal', 'Difference'].includes(mode)) return out
    const data = new Uint8ClampedArray(out.data)
    for (let i = 0; i < data.length; i += 4) {
      const k = mode === 'Horizontal' ? Math.floor(i / 4 / w) / h : ((i / 4) % w) / w
      for (let j = i; j < i + 3; j++)
        if (mode === 'Difference') data[j] = Math.abs(data[j]! - image.data[j]!) * 4
        else if (k < cut) data[j] = image.data[j]!
        else if (k - cut < 1 / (mode === 'Horizontal' ? h : w)) data[j] = 255
    }
    return new ImageData(data, w, h)
  }, [image, mode, cut, out, w, h])
  const mini = useMemo(
    () => resize(image, Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))),
    [image, w, h],
  )
  const count = mode === '3 × 3' ? 9 : mode === '2 × 2' ? 4 : mode === 'Strength' ? 3 : 0
  const options = useMemo(
    () =>
      count
        ? [
            ...x.checks,
            ...x.list.filter((k) => k.id.startsWith('preset/') && !x.checks.includes(k)),
          ]
            .slice(0, count)
            .map((k) => ({ title: k.name, s: k.value() }))
        : [],
    [x.checks, x.list, count],
  )
  const duo = mode === 'Side by side' || mode === 'Reference'
  return (
    <>
      <div className="cg-row">
        <Select label={tr('View', '보기')} list={views} v={mode} on={x.view} />
        {['Wipe', 'Vertical', 'Horizontal'].includes(mode) && (
          <Num name={tr('Split', '분할')} min={0} reset={0.5} v={cut} on={x.split} />
        )}
        <small>
          {w} × {h} · {error ? tr('Invalid LUT', '잘못된 LUT') : busy ? '…' : frame?.engine}{' '}
          {frame?.warn && tr('Outside domain', '범위 초과')}
        </small>
      </div>
      <div
        className="lt-screen"
        aria-busy={busy}
        style={{
          gridTemplateColumns:
            'repeat(' +
            (count === 9 || count === 3 ? 3 : count === 4 || duo ? 2 : 1) +
            ', minmax(0,1fr))',
          gridTemplateRows: 'repeat(' + (count === 9 ? 3 : count === 4 ? 2 : 1) + ',minmax(0,1fr))',
        }}
      >
        {count ? (
          mode === 'Strength' ? (
            [0, 0.5, 1].map((k) => (
              <Mini
                key={k}
                title={k * 100 + '%'}
                image={mini}
                s={{
                  ...s,
                  stack: s.stack.map((step, j) => (j === x.idx ? { ...step, intensity: k } : step)),
                }}
              />
            ))
          ) : (
            options.map((v, i) => <Mini image={mini} key={i} s={v.s} title={v.title} />)
          )
        ) : (
          <>
            {duo && (
              <Canvas
                image={mode === 'Reference' && x.refImage ? x.refImage : image}
                name={
                  mode === 'Reference' && x.refImage
                    ? tr('Reference', '참고 이미지')
                    : tr('Original', '원본')
                }
              />
            )}
            <Canvas
              image={displayed}
              name={
                mode === 'Original'
                  ? tr('Original', '원본')
                  : mode === 'Difference'
                    ? '|ΔRGB| × 4'
                    : (hover?.name ?? x.t.name)
              }
              on={on}
            />
          </>
        )}
      </div>
      <small>
        {hex({ v: x.sample, a: 1 })} · {tr('Click to sample', '클릭하여 표본 추출')} ·{' '}
        {tr('sRGB preview', 'sRGB 미리보기')}
      </small>
      <Live image={image} out={out} stage="LUT" />
    </>
  )
}
