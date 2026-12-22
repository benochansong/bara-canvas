import { active, base, type Draft, type View } from './model'
import type { Image } from '../channels/png'
import { canvas, estimate, projector, resample, trim, crop, type Surface } from './geometry'
import { maps, focusMap, ghostMap } from './weights'
import { match, edges } from './matching'
import { place, clone, atmosphere, depthField } from './effects'
import { multiband } from './pyramid'
import { check } from '../file/project/limits'
import { clamp } from '../luma/math'
export type Preview = { mode: View; selected: string; opacity: number }
type Maps = ReturnType<typeof maps>
function display(
  view: Preview,
  image: Image,
  ref: Image,
  a: Surface,
  k: number,
  m: Maps | undefined,
  depth: Uint8Array | undefined,
  d: Draft,
) {
  const { mode, opacity } = view
  const b = a.image
  if (mode === 'composite') return image
  if (mode === 'source' || mode === 'flicker') return b
  if (mode === 'reference') return ref
  const data = new Uint8Array(image.data.length),
    w = image.width
  const focus = mode === 'focus' ? focusMap(b, d.options) : undefined
  const ghost = mode === 'ghost' ? ghostMap(b, ref, d.options) : undefined
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    const x = j % w,
      y = Math.floor(j / w),
      index = m?.index[j] ?? 0
    const line =
      mode === 'seam' &&
      m &&
      ((x > 0 && index !== m.index[j - 1]) || (y > 0 && index !== m.index[j - w]))
    for (let c = 0; c < 4; c++) {
      const p = i + c,
        src = b.data[p]!,
        prev = ref.data[p]!,
        result = image.data[p]!
      let t = 255
      if (mode === 'split') t = x < w / 2 ? prev : result
      else if (mode === 'checker') t = (Math.floor(x / 40) + Math.floor(y / 40)) % 2 ? src : prev
      else if (mode === 'seam') t = line ? (c ? 255 : 0) : result
      else if (c !== 3)
        switch (mode) {
          case 'difference':
            t = Math.abs(src - prev)
            break
          case 'overlay':
            t = prev + ((src - prev) * opacity * b.data[i + 3]!) / 255
            break
          case 'focus':
            t = 255 * clamp(focus![j]! * 2)
            break
          case 'ghost':
            t = 255 * ghost![j]!
            break
          case 'depth':
            t = depth![j]!
            break
          case 'weights':
            t = 255 * (m?.scores[k]?.[j] ?? b.data[i + 3]! / 255)
            break
          case 'index':
            t = m?.total[j] ? Math.round(127 + 120 * Math.cos(index * 2.4 + c * 2.094)) : 0
            break
          case 'confidence':
            t = (m?.confidence[j] ?? 0) * 255
            break
          case 'mask': {
            const v = (a.manual?.[j] ?? 128) - 128
            t =
              src * (1 - Math.abs(v) / 128) +
              ((v > 0 && c === 1) || (v < 0 && c === 0) ? 2 * Math.abs(v) : 0)
            break
          }
          case 'black':
          case 'white':
            t =
              (result * image.data[i + 3]!) / 255 +
              (mode === 'white' ? 255 - image.data[i + 3]! : 0)
            break
        }
      data[p] = Math.round(t)
    }
  }
  return { ...image, data }
}
export function compose(
  d: Draft,
  max = Infinity,
  preview?: Preview,
  progress?: (n: number) => void,
) {
  const box = canvas(d),
    budget = estimate(d, box, max)
  check(budget.ok, 'tooLarge')
  const v = d.options,
    items = active(d),
    ref = items.indexOf(base(d)!),
    pj = projector(items[ref]!.s, v)
  const { width, height, scale } = budget
  const list = items.map((a, i) => {
    progress?.((0.3 * i) / items.length)
    return resample(a, pj, box, { width, height })
  })
  const original = list[ref]!.image
  const direct = v.mode === 'manual' || v.mode === 'seamlessClone'
  const k = Math.max(
    0,
    items.findIndex((a) => a.s.id === preview?.selected),
  )
  const z =
    v.haze || v.depthBlur || v.reduction || preview?.mode === 'depth'
      ? depthField(width, height, v, d.depth)
      : undefined
  for (const [j, a] of list.entries()) {
    if (j === ref) continue
    a.image = match({ ...a, image: edges(a.image, v, scale) }, original, v, scale)
    if (direct && a.manual) {
      const data = a.image.data
      for (let i = 0; i < a.manual.length; i++)
        data[4 * i + 3] = Math.round(data[4 * i + 3]! * Math.min(1, a.manual[i]! / 128))
    }
    progress?.(0.3 + (0.2 * (j + 1)) / items.length)
  }
  let output = original,
    m: Maps | undefined,
    residual = 0,
    iterations = 0
  if (direct) {
    for (const [j, a] of list.entries()) {
      if (j === ref) continue
      if (v.mode === 'seamlessClone') {
        const r = clone(output, a.image, v)
        residual = Math.max(r.residual, residual)
        iterations = Math.max(r.iterations, iterations)
        output = r.image
      } else output = place(output, a.image, v, scale)
      progress?.(0.5 + (0.4 * (j + 1)) / items.length)
    }
  } else {
    m = maps(list, ref, v, scale)
    progress?.(0.7)
    output = multiband(
      list.map((a) => a.image),
      m.scores,
      v.levels,
      v.detail,
    )
    // Restore explicitly painted pixels after low-frequency blending.
    for (let i = 0; i < width * height; i++) {
      const index = m.index[i]!,
        a = list[index]!,
        force = Math.max(
          0,
          ((a.manual?.[i] ?? 128) - 128) / 127,
          index === ref ? m.ghost[i]! * v.ghost : 0,
        )
      if (force && a.image.data[4 * i + 3])
        for (let c = i * 4; c < i * 4 + 3; c++)
          output.data[c] = Math.round(output.data[c]! * (1 - force) + a.image.data[c]! * force)
    }
  }
  if (z) output = atmosphere(output, z, v, scale)
  const cut = v.crop ? trim(output) : { x: 0, y: 0, width, height }
  const image = preview ? display(preview, output, original, list[k]!, k, m, z, d) : output
  progress?.(1)
  return {
    image: v.crop ? crop(image, cut) : image,
    reference: preview?.mode === 'flicker' ? (v.crop ? crop(original, cut) : original) : undefined,
    box,
    cut,
    width,
    height,
    residual,
    iterations,
    bytes: budget.bytes,
  }
}
export type Result = ReturnType<typeof compose>
