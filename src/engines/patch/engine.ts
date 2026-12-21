import { analyze } from '../healing/context'
import { clamp, defaults, index, type Region, type Repair } from '../healing/model'
import { restore } from '../healing/restore'
import { morph } from '../modify/morph'
import { distances } from '../modify/distance'
import { synthesize } from './synthesis'
import { colors, type FillResult, type Input, type Progress } from './model'
export function* processPatch(j: Input): Generator<Progress, FillResult> {
  const start = performance.now(),
    { box, field, o } = j,
    w = box.width,
    n = j.mask.length
  if (
    !n ||
    n !== w * box.height ||
    field.width * field.height * 4 !== field.data.length ||
    j.protected.length !== n ||
    j.allowed.length * 4 !== field.data.length ||
    (j.manual && j.manual.data.length !== n * 4)
  )
    throw Error('hlFailed')
  yield { stage: 'hlAnalyze' }
  const target = morph(j.mask, w, o.auto ? o.grow : 0, true)
  const requested = target.map((v, i) => (j.protected[i] ? 0 : v))
  if (!requested.some(Boolean)) throw Error('ptEmpty')
  const auto = o.auto ? yield* synthesize(j, target) : undefined
  const manual = auto?.manual ?? j.manual
  if (!manual) throw Error('hlFailed')
  const color = o.auto ? [0, 50, 78, 100][colors.indexOf(o.adapt)]! : o.color * 10
  const strength = o.auto ? o.strength / 100 : (o.structure - 1) / 6
  const mask = Float32Array.from(target, (v) => v / 255)
  const settings = {
    ...defaults(),
    quality: o.quality,
    patch: o.patch,
    color,
    light: (color * o.light) / 100,
    texture: o.texture,
    edge: o.edge ? strength * 100 : 0,
    contrast: color * 0.55,
    transparent: o.protectAlpha,
    strong: o.edge,
  }
  const region: Region = { box, field, manual, mask, settings, search: 0 }
  let repair: Repair | undefined
  let fallback = false,
    smooth = false
  if (color && o.blend && !auto?.exact) {
    try {
      const context = analyze(region)
      smooth = context.stats.detail < 0.0035 && context.stats.energy < 0.025
      const work = restore(
        region,
        context,
        { dx: 0, dy: 0, score: 0, texture: 1, confidence: 1 },
        1,
      )
      let step = work.next()
      while (!step.done) {
        yield { stage: step.value }
        step = work.next()
      }
      repair = step.value
      fallback = repair.fallback
    } catch (e) {
      if (!(e instanceof Error) || e.message !== 'hlNone') throw e
      fallback = true
    }
  }
  yield { stage: 'ptRender' }
  const coverage = new Float32Array(n),
    confidence = auto?.confidence ?? new Uint8Array(n),
    rgb = new Uint8ClampedArray(n * 3),
    usage = auto?.usage ?? new Uint16Array(0),
    offsets = auto?.offsets ?? new Int32Array(0)
  const distance = new Float32Array(n)
  distances(target, w, false, 'moClamp', 1, (i, d) => {
    distance[i] = Math.sqrt(d)
  })
  let total = 0,
    score = 0,
    pairs = 0,
    boundary = 0,
    missing = 0
  for (let i = 0; i < n; i++) {
    if (!requested[i]) continue
    const k = index(field, box.x + (i % w), box.y + Math.floor(i / w)),
      alpha = field.data[k * 4 + 3]!,
      a = manual.data[4 * i + 3]!
    const separate = o.output !== 'hlActive' && o.output !== 'ptDuplicate'
    if (!a || (o.protectAlpha && (!alpha || (separate && alpha < 255)))) {
      missing++
      confidence[i] = 0
      continue
    }
    const f = o.auto || !o.feather ? 1 : clamp(distance[i]! / (o.feather + 1))
    coverage[i] = ((((requested[i]! / 255) * a) / 255) * f * o.opacity) / 100
    const blend = repair?.coverage[i]
      ? (o.blend / 100) * (1 - strength * 0.85 * clamp((distance[i]! - 1) / 4))
      : 0
    for (let c = 0; c < 3; c++)
      rgb[3 * i + c] = manual.data[4 * i + c]! * (1 - blend) + (repair?.rgb[3 * i + c] ?? 0) * blend
    // On a low-detail ramp trust interpolation between known endpoints. On
    // textured images require strong, mutually consistent edge evidence.
    if (auto?.guide && auto.certainty?.[k] && !auto.exact && o.edge && color && o.blend) {
      const weight = smooth
        ? Math.min(0.98, ((color / 50) * o.blend) / 80)
        : clamp(((auto.certainty[k]! - 0.65) * strength * 1.5 * o.blend) / 80)
      for (let c = 0; c < 3; c++)
        rgb[3 * i + c] = (1 - weight) * rgb[3 * i + c]! + weight * auto.guide[4 * k + c]!
    }
    if (!auto) confidence[i] = repair?.confidence[i] ?? 255
    if (distance[i] === 1) {
      let delta = 0,
        count = 0
      for (const j of [-1, 1, -w, w]) {
        if (
          target[i + j] ||
          target[i + j] === undefined ||
          (Math.abs(j) === 1 && Math.floor(i / w) !== Math.floor((i + j) / w))
        )
          continue
        const p = k + (Math.abs(j) === 1 ? j : Math.sign(j) * field.width)
        if (!field.data[4 * p + 3]) continue
        for (let c = 0; c < 3; c++)
          delta += Math.abs(rgb[3 * i + c]! - field.data[4 * p + c]!) / 765
        count++
      }
      if (count) {
        const match = 1 - delta / count
        boundary += match
        pairs++
        confidence[i] = Math.round(confidence[i]! * match)
      }
    }
    total++
    score += confidence[i]! / 255
  }
  if (!total) throw Error(o.auto ? 'ptNoPatch' : 'hlEmpty')
  const bytes = [
    j.mask,
    field.data,
    j.allowed,
    j.protected,
    manual.data,
    coverage,
    confidence,
    requested,
    rgb,
    usage,
    offsets,
  ].reduce((s, a) => s + a.byteLength, 0)
  const { x, y, width, height } = field
  return {
    box,
    field: { x, y, width, height },
    coverage,
    rgb,
    requested,
    confidence,
    usage,
    offsets,
    score: score / (total + missing),
    boundary: pairs ? boundary / pairs : 0,
    missing,
    fallback,
    seed: o.seed,
    quality: o.quality,
    iterations: repair?.iterations ?? 0,
    levels: auto?.levels ?? 1,
    searchMs: auto?.searchMs ?? 0,
    voteMs: auto?.voteMs ?? 0,
    time: performance.now() - start,
    bytes,
  }
}
export async function execute(input: Input, progress: (v: Progress) => void, signal?: AbortSignal) {
  let time = performance.now()
  const work = processPatch(input)
  for (;;) {
    if (signal?.aborted) throw Error('hlCancelled')
    const step = work.next()
    if (step.done) return step.value
    progress(step.value)
    if (signal && performance.now() - time > 12) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      time = performance.now()
    }
  }
}
