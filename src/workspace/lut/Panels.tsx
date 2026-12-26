import { zipSync, strToU8 } from 'fflate'
import { useState, useMemo, useEffect, useRef } from 'react'
import { type V, spaces } from '../../core/chroma/math'
import {
  type Table,
  type Stack,
  type Dimension,
  modes,
  generate,
  three,
  one,
  boundaries,
  stack,
  pixels,
  point,
  requireValue,
  meta,
  count,
} from '../../core/chroma/lut/model'
import { resample, transform, convert, shaper, sampler } from '../../core/chroma/lut/sample'
import {
  type Edit,
  edit,
  change,
  prepare,
  bake,
  reference,
  selection,
  estimate,
  combineStacks,
} from '../../core/chroma/lut/bake'
import { hald, fromHald } from '../../core/chroma/lut/hald'
import { errors, inspect, sampleImage } from '../../core/chroma/lut/validation'
import { portable, type External, type Portable, write, pack } from '../../core/chroma/lut/file'
import { mapPixel } from '../../core/chroma/gradient/curve'
import { serialize } from '../../core/chroma/grade/files'
import { equation } from '../../core/chroma/grade/curves'
import { line, matching } from '../../core/chroma/grade/model'
import { colorTransform } from '../../core/chroma/grade/pipeline'
import { looks } from '../../core/chroma/grade/looks'
import { useT } from '../chroma/controls'
import { Num, Flag } from '../grade/ui'
import { type X, Select, Triple, rgb, saveAs, Rate } from './ui'
import { fromHex, hex } from '../../core/chroma/text'
import { external } from '../../core/chroma/extract/source'
import { thumbnail } from '../../services/grading'
export function Inspector({ x }: { x: X }) {
  const { t, update } = x,
    tr = useT()
  const patch = (p: Partial<Table>) => update({ table: { ...t, ...p } })
  const [n, size] = useState(33),
    [kind, select] = useState('Log'),
    [range, domain] = useState<V>([0, 1, 8]),
    [target, setTarget] = useState<V>([0, 1, 1024])
  return (
    <>
      <input
        aria-label={tr('LUT name', 'LUT 이름')}
        maxLength={128}
        value={t.name}
        onChange={(e) => patch({ name: e.target.value })}
      />
      <small>
        {t.source} · {t.type} · {t.size}
        {t.type === '3D' ? '³' : ''} · RGB Float32 · {(t.data.byteLength / 1048576).toFixed(3)} MiB
      </small>
      <Rate x={x} />
      <div className="cg-row">
        <Select
          label={tr('Interpolation', '보간 방식')}
          v={t.method}
          list={t.type === '1D' ? one : three}
          on={(method) => patch({ method })}
        />
        <Select
          label={tr('Boundary', '경계')}
          v={t.boundary}
          list={boundaries}
          on={(boundary) => patch({ boundary })}
        />
      </div>
      {t.method === 'Nearest' && (
        <small>
          {tr(
            'Nearest may introduce visible steps.',
            '최근접 보간에서 색 단계가 생길 수 있습니다.',
          )}
        </small>
      )}
      <Select
        label={tr('Blend mode', '혼합 모드')}
        v={x.step.mode}
        list={modes}
        on={(mode) => update({ mode })}
      />
      <strong>{tr('Input → Output', '입력 → 출력')}</strong>
      <div className="cg-row">
        <Select
          label={tr('Input color space', '입력 색상 공간')}
          list={spaces}
          v={t.input}
          on={(input) => patch({ input })}
        />
        →
        <Select
          label={tr('Output color space', '출력 색상 공간')}
          list={spaces}
          v={t.output}
          on={(output) => patch({ output })}
        />
      </div>
      <small>
        {tr(
          'D65 · full range. Confirm external LUT spaces.',
          'D65 · 전체 범위. 외부 LUT의 색공간을 확인하세요.',
        )}
      </small>
      <strong>{tr('Input domain', '입력 범위')}</strong>
      <Triple name="Min" v={t.min} on={(min) => patch({ min })} />
      <Triple name="Max" v={t.max} on={(max) => patch({ max })} />
      <details>
        <summary>{tr('Description, category and tags', '설명, 분류 및 태그')}</summary>
        {(['category', 'tags', 'description', 'notes'] as const).map((k, i) => (
          <input
            key={k}
            value={t[k]}
            maxLength={[128, 512, 2048, 2048][i]}
            aria-label={k}
            placeholder={tr(k, ['분류', '태그', '설명', '메모'][i]!)}
            onChange={(e) => patch({ [k]: e.target.value })}
          />
        ))}
      </details>
      <strong>{tr('Resample LUT', 'LUT 재샘플링')}</strong>
      <Size n={n} size={size} type={t.type} />
      <button
        onClick={() =>
          x.guard(() => {
            const next = resample(meta.parse(t), n),
              report = errors(sampleImage(x.image, 'Input').colors, sampler(t), sampler(next))
            x.replace(next)
            x.msg('MAE ' + report.MAE.toFixed(6) + ' · max ' + report.max.toFixed(6))
          })
        }
      >
        {tr('Resample', '재샘플링')}
      </button>
      <details>
        <summary>1D Shaper · {x.step.shaper?.name ?? '—'}</summary>
        <Select label="Shaper" v={kind} list={['Linear', 'Log', 'Curve', '1D']} on={select} />
        <small>
          {tr(
            'Input min / max / power · Output min / max / samples',
            '입력 최소 / 최대 / 지수 · 출력 최소 / 최대 / 표본 수',
          )}
        </small>
        <Triple name="In" v={range} min={-100} max={100} on={domain} />
        <Triple name="Out" v={target} min={-100} max={65536} on={setTarget} />
        <div className="cg-row">
          <button
            onClick={() =>
              x.guard(() => {
                const f =
                  kind === '1D'
                    ? x.checks[0]?.value().stack[0]?.table
                    : shaper(kind as 'Log', target[2], ...range, target[0], target[1])
                requireValue(f?.type === '1D')
                update({ shaper: f })
              })
            }
          >
            {tr('Set shaper', '셰이퍼 적용')}
          </button>
          <button onClick={() => update({ shaper: undefined })}>
            {tr('Remove shaper', '셰이퍼 제거')}
          </button>
        </div>
      </details>
    </>
  )
}
function Size({
  n,
  size,
  type = '3D',
}: {
  n: number
  size: (v: number) => void
  type?: Dimension
}) {
  const tr = useT()
  return (
    <>
      <div className="cg-row">
        {(type === '3D' ? [8, 16, 17, 32, 33, 64, 65, 129] : [16, 256, 1024, 4096, 16384]).map(
          (k) => (
            <button key={k} aria-pressed={k === n} onClick={() => size(k)}>
              {k}
            </button>
          ),
        )}
      </div>
      <Num
        name={tr('Size', '크기')}
        v={n}
        min={2}
        max={type === '3D' ? 144 : 65536}
        step={1}
        reset={33}
        on={size}
      />
    </>
  )
}
export function FilePicker({ name, on }: { name: string; on: (file: File) => unknown }) {
  return (
    <label>
      {name}
      <input
        aria-label={name}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) on(f)
        }}
      />
    </label>
  )
}
const image = async (f: File) => {
  const input = await external(f, new AbortController().signal)
  const { width, height } = input.source
  return Object.assign(thumbnail(input), { sourceSize: width + 'x' + height })
}
export function Creator({ x }: { x: X }) {
  const tr = useT(),
    [n, size] = useState(33),
    [type, dimension] = useState<Dimension>('3D'),
    [power, gamma] = useState(1),
    [method, select] = useState<(typeof matching)[number]>('Lab')
  const [input, a] = useState<Table['input']>('srgb'),
    [output, b] = useState<Table['input']>('linear-srgb'),
    [before, original] = useState<ImageData & { sourceSize: string }>(),
    [after, processed] = useState<ImageData & { sourceSize: string }>()
  const { grade: g, guard, tab } = x,
    excluded = g ? prepare(g).excluded : []
  const [pending, wait] = useState(false),
    job = useRef<Worker | undefined>(undefined)
  function cancel() {
    job.current?.terminate()
    job.current = undefined
    wait(false)
  }
  useEffect(() => () => job.current?.terminate(), [g, n, type, x.value])
  useEffect(() => wait(false), [g, n, type, x.value])
  function run(bundle: boolean) {
    if (!g) return
    const grade = g
    function finish(t: Table) {
      const report = errors(
        sampleImage(x.image, 'Input').colors,
        colorTransform(prepare(grade).clean),
        sampler(t),
      )
      if (bundle) {
        const data = zipSync(
          {
            'Color.blut': pack('blut', [stack(t)]),
            'Original.bgrade': strToU8(serialize('bgrade', [grade])),
            'Excluded.json': strToU8(
              JSON.stringify({ excluded, original: 'Original.bgrade', table: 'Color.blut' }),
            ),
          },
          { level: 0 },
        )
        saveAs(grade.name + '.zip', data)
      } else x.load(stack(t))
      x.msg('MAE ' + report.MAE.toFixed(6) + ' · max ' + report.max.toFixed(6))
    }
    guard(() => {
      if (n <= 33 || typeof Worker === 'undefined') return finish(bake(grade, n, true))
      const w = (job.current = new Worker(
        new URL('../../core/chroma/lut/baker.worker.ts', import.meta.url),
        { type: 'module' },
      ))
      wait(true)
      w.onmessage = (e) => {
        cancel()
        guard(() => finish(meta.parse(e.data)))
      }
      w.onerror = () => {
        cancel()
        x.msg(tr('LUT generation failed', 'LUT 생성 실패'))
      }
      w.postMessage({ grade, n })
    })
  }
  const all = [...x.grades, ...looks]
  const create = (f: () => Table) => guard(() => x.load(stack(f())))
  const colors = tab.doc.palettes?.[0]?.swatches.filter((v) => !v.deleted).map((s) => s.color.v)
  const gradient = tab.doc.gradients?.[0]
  return (
    <>
      <div className="cg-row">
        <Select
          label={tr('LUT type', 'LUT 유형')}
          v={type}
          list={['1D', '3D']}
          on={(v) => {
            dimension(v)
            size(v === '1D' ? 1024 : 33)
          }}
        />
        <b>Float32</b>
      </div>
      <Size n={n} size={size} type={type} />
      <Num name="Gamma" v={power} on={gamma} min={0.1} max={5} reset={1} />
      <div className="cg-row">
        <button onClick={() => create(() => generate('Identity', n, undefined, type))}>
          {tr('Identity LUT', '기본 변환 LUT')}
        </button>
        <button
          onClick={() =>
            create(() => generate('Gamma', n, (v) => v.map((a) => a ** power) as V, type))
          }
        >
          {tr('Gamma LUT', '감마 LUT')}
        </button>
      </div>
      <strong>{tr('Technical LUT', '기술 변환 LUT')}</strong>
      <div className="cg-row">
        <Select label="In" v={input} list={spaces} on={a} />→
        <Select label="Out" v={output} list={spaces} on={b} />
        <button
          onClick={() => create(() => convert(input + ' → ' + output, n, input, output, type))}
        >
          {tr('Convert', '변환')}
        </button>
      </div>
      {type === '3D' && (
        <>
          <strong>{tr('Color Grade to LUT', '색보정 설정을 LUT로 변환')}</strong>
          <select
            aria-label={tr('Color grade', '색보정')}
            value={all.findIndex((v) => v.id === g?.id)}
            onChange={(e) => x.setGrade(all[+e.target.value]!)}
          >
            {all.map((v, i) => (
              <option key={i} value={i}>
                {i < x.grades.length ? '◆ ' : ''}
                {v.name}
              </option>
            ))}
          </select>
          {excluded.length > 0 && (
            <small className="lt-warning">
              {tr('Excluded effects', '제외할 효과')} · {excluded.join(', ')}
            </small>
          )}
          <small>
            {tr(
              'Only the grade settings are baked. Layer masks, blending and opacity stay in the document.',
              '보정값만 변환합니다. 레이어 마스크, 혼합과 불투명도는 문서에 남습니다.',
            )}
          </small>
          <div className="cg-row">
            <button className="cg-primary" disabled={!g || pending} onClick={() => run(false)}>
              {excluded.length
                ? tr('Bake supported only', '지원 효과만 변환')
                : tr('Generate LUT', 'LUT 생성')}
            </button>
            <button
              disabled={!g}
              onClick={() => g && guard(() => saveAs(g.name + '.bgrade', serialize('bgrade', [g])))}
            >
              ↓ .bgrade
            </button>
            <button disabled={!g || pending} onClick={() => run(true)}>
              {tr('LUT + full grade', 'LUT + 전체 보정')} ↓ ZIP
            </button>
            {pending && <button onClick={cancel}>{tr('Stop', '중지')} …</button>}
          </div>
          <button onClick={() => create(() => generate('LUT Stack', n, transform(x.value)))}>
            {tr('Bake stack', '스택을 LUT로 변환')}
          </button>
          <button
            disabled={!gradient}
            onClick={() => gradient && create(() => generate(gradient.name, n, mapPixel(gradient)))}
          >
            {tr('First gradient map', '첫 그라디언트 맵')}
          </button>
          <button
            disabled={!colors?.length}
            onClick={() =>
              colors &&
              create(() =>
                generate(
                  'Palette',
                  n,
                  ([r, g, b]) =>
                    colors[
                      Math.round((0.2126 * r + 0.7152 * g + 0.0722 * b) * (colors.length - 1))
                    ]!,
                ),
              )
            }
          >
            {tr('First palette · tone map', '첫 팔레트 · 명도 매핑')}
          </button>
          <strong>{tr('Reference look · approximate', '참고 이미지 · 근사')}</strong>
          <FilePicker
            name={tr('Reference image', '참고 이미지')}
            on={(f) => guard(async () => x.reference(await image(f)))}
          />
          <Select label={tr('Method', '방식')} list={matching} v={method} on={select} />
          <button
            disabled={!x.refImage}
            onClick={() => create(() => reference(x.image.data, x.refImage!.data, method, n))}
          >
            {tr('Transfer look', '색감 전송')}
          </button>
          <details>
            <summary>{tr('Estimate · aligned image pair', '추정 · 정렬된 전후 이미지')}</summary>
            <small>
              {tr(
                'Use identical geometry and color space. Unseen colors tend to identity. Local effects cannot be recovered.',
                '동일한 구도와 색공간을 사용하세요. 관측하지 못한 색은 원래 색에 가깝게 유지하며 국소 효과는 복원할 수 없습니다.',
              )}
            </small>
            <FilePicker
              name={tr('Before', '보정 전')}
              on={(f) => guard(async () => original(await image(f)))}
            />
            <FilePicker
              name={tr('After', '보정 후')}
              on={(f) => guard(async () => processed(await image(f)))}
            />
            <button
              disabled={!before || !after || n > 65}
              onClick={() =>
                create(() => {
                  requireValue(before?.sourceSize === after?.sourceSize)
                  const r = estimate(before!, after!, n),
                    a = sampleImage(before!, 'Input', before!.width * before!.height)
                  const bytes = after!.data,
                    fn = sampler(r.lut)
                  let sum = 0,
                    total = 0
                  for (let i = 0; i < bytes.length; i += 4)
                    if (bytes[i + 3] && before!.data[i + 3]) {
                      const v = fn([
                        before!.data[i]! / 255,
                        before!.data[i + 1]! / 255,
                        before!.data[i + 2]! / 255,
                      ])
                      for (let j = 0; j < 3; j++) sum += Math.abs(v[j]! - bytes[i + j]! / 255)
                      total += 3
                    }
                  x.msg(
                    a.colors.length +
                      ' · σ ' +
                      r.uncertainty.toFixed(4) +
                      ' · MAE ' +
                      (sum / total).toFixed(5),
                  )
                  return r.lut
                })
              }
            >
              {tr('Estimate LUT', 'LUT 추정')}
            </button>
          </details>
        </>
      )}
    </>
  )
}
function Curve({ x }: { x: X }) {
  const tr = useT(),
    [channel, select] = useState('RGB'),
    [nodes, set] = useState<V>([0.25, 0.5, 0.75])
  const curve = line()
  curve.points.splice(1, 0, ...nodes.map((y, i) => ({ x: (i + 1) / 4, y, locked: false })))
  const value = equation(curve)
  return (
    <details>
      <summary>{tr('RGB curves', 'RGB 곡선')}</summary>
      <Select
        label={tr('Curve channel', '곡선 채널')}
        list={['RGB', 'Red', 'Green', 'Blue']}
        v={channel}
        on={select}
      />
      <svg viewBox="0 0 256 108" style={{ display: 'block', width: '100%', background: '#181b21' }}>
        <path d="M0 104 L256 4 M64 4 V104 M128 4 V104 M192 4 V104" stroke="#51616e" />
        <polyline
          fill="none"
          stroke="#53cfff"
          strokeWidth="2"
          points={Array.from(
            { length: 129 },
            (_, i) => 2 * i + ',' + (104 - 100 * value(i / 128)),
          ).join(' ')}
        />
      </svg>
      {nodes.map((v, i) => (
        <Num
          name={(i + 1) * 25 + '%'}
          key={i}
          min={0}
          v={v}
          reset={(i + 1) / 4}
          on={(u) => {
            const next: V = [...nodes]
            next[i] = u
            set(next)
          }}
        />
      ))}
      <button
        onClick={() =>
          x.guard(() => {
            const data = pixels(x.t).slice(),
              k = ['Red', 'Green', 'Blue'].indexOf(channel)
            for (let i = 0; i < data.length; i++)
              if ((k === -1 || i % 3 === k) && data[i]! > 0 && data[i]! < 1)
                data[i] = value(data[i]!)
            x.replace({ ...x.t, data: data.buffer })
            set([0.25, 0.5, 0.75])
          })
        }
      >
        {tr('Apply curve', '곡선 반영')}
      </button>
    </details>
  )
}
export function Editor({ x }: { x: X }) {
  const { point: i, t } = x,
    tr = useT(),
    p = point(i, t.size, t.type, t.min, t.max),
    v = [...pixels(t).subarray(3 * i, 3 * i + 3)] as V
  const [o, set] = useState<Edit>({
    from: x.sample,
    to: [1, 0.4, 0],
    radius: 24,
    feather: 0.75,
    neutral: true,
    strength: 1,
    method: 'OKLab',
    target: true,
    hue: 0,
    sat: 0,
    light: 0,
  })
  const update = (q: Partial<Edit>) => set({ ...o, ...q })
  return (
    <>
      <Num
        name={tr('Point', '격자점')}
        min={0}
        max={count(t.type, t.size) - 1}
        step={1}
        v={i}
        on={x.select}
      />
      <small>RGB · {rgb(p)}</small>
      <Triple
        name={tr('Output', '출력')}
        v={v}
        on={(a) => x.guard(() => x.update({ table: change(t, i, a) }))}
      />
      <button onClick={() => x.update({ table: change(t, i, p) })}>
        {tr('Reset point', '격자점 초기화')}
      </button>
      <Curve x={x} />
      {t.type === '3D' && (
        <>
          <strong>{tr('Selective color', '선택 색상 수정')}</strong>
          <Select
            label={tr('Distance', '거리')}
            list={selection}
            v={o.method}
            on={(method) => update({ method })}
          />
          <div className="cg-row">
            {(['from', 'to'] as const).map((k) => (
              <input
                key={k}
                aria-label={k}
                type="color"
                value={hex({ v: o[k], a: 1 })}
                onChange={(e) => update({ [k]: fromHex(e.target.value).v })}
              />
            ))}
            <button onClick={() => update({ from: x.sample })}>{tr('Sample', '표본')}</button>
          </div>
          <Num
            name={tr('Radius', '반경')}
            v={o.radius}
            min={0.1}
            max={180}
            on={(radius) => update({ radius })}
          />
          {(['strength', 'feather'] as const).map((k, i) => (
            <Num
              key={k}
              name={tr(k, ['강도', '페더'][i]!)}
              v={o[k]}
              min={0}
              on={(v) => update({ [k]: v })}
            />
          ))}
          <Flag
            name={tr('Protect neutrals', '무채색 보호')}
            v={o.neutral}
            on={(neutral) => update({ neutral })}
          />
          <Flag
            name={tr('Use target color', '목표 색상 사용')}
            v={o.target}
            on={(target) => update({ target })}
          />
          {!o.target &&
            (['hue', 'sat', 'light'] as const).map((k, i) => (
              <Num
                key={k}
                name={tr(k, ['색상각', '채도', '명도'][i]!)}
                min={i ? -1 : -180}
                max={i ? 1 : 180}
                v={o[k]}
                on={(v) => update({ [k]: v })}
              />
            ))}
          <button onClick={() => x.guard(() => x.replace(edit(t, o)))}>
            {tr('Edit range', '범위 편집')}
          </button>
        </>
      )}
    </>
  )
}
export function Mixer({ x }: { x: X }) {
  const tr = useT(),
    [w, weight] = useState(0.4),
    [mode, blend] = useState<(typeof modes)[number]>('Normal'),
    [n, size] = useState(33)
  return (
    <>
      <small>
        {tr(
          'Mix the active stack with the first checked LUT, both using the same input.',
          '현재 스택과 첫 번째 체크한 LUT에 같은 입력을 적용해 혼합합니다.',
        )}
      </small>
      <strong>A · {x.t.name}</strong>
      <strong>B · {x.checks[0]?.name ?? '—'}</strong>
      <Select label={tr('Mix mode', '혼합 방식')} list={modes} v={mode} on={blend} />
      <Num name="B" v={w} on={weight} min={0} reset={0.4} />
      <Size n={n} size={size} />
      <button
        disabled={!x.checks.length}
        onClick={() =>
          x.guard(() => x.load(stack(combineStacks(x.value, x.checks[0]!.value(), n, w, mode))))
        }
      >
        {tr('Blend LUTs', 'LUT 혼합')}
      </button>
    </>
  )
}
export function Stats({ x }: { x: X }) {
  const tr = useT(),
    result = useMemo(
      () => ({
        ...inspect(x.t),
        ...errors(sampleImage(x.image, 'Input').colors, (v) => v, transform(x.value)),
      }),
      [x.t, x.image, x.value],
    )
  return (
    <>
      <strong>{tr('Input vs stack', '입력과 스택 비교')}</strong>
      <small>
        {tr(
          'RGB and D50 Lab · changes are diagnostic. Creative shifts can be intentional.',
          'RGB와 D50 Lab · 변화량은 참고용입니다. 창작 효과에 따라 큰 차이가 날 수 있습니다.',
        )}
      </small>
      <div className="lt-stats">
        {Object.entries(result).map(([k, v]) => (
          <div key={k}>
            {k}
            <b>{+v.toFixed(6)}</b>
          </div>
        ))}
      </div>
    </>
  )
}
export function Files({ x, depth, bits }: { x: X; depth: number; bits: (n: number) => void }) {
  const tr = useT(),
    [fmt, choose] = useState<External | Portable>('cube'),
    [p, precision] = useState(9),
    [l, level] = useState(8),
    [uniform, equal] = useState(false)
  const { t, guard } = x
  return (
    <>
      <small>
        {tr(
          'Drop files here or use Import LUT above. Select the 3DL bit depth before opening.',
          '파일을 놓거나 상단 LUT 가져오기를 사용하세요. 3DL은 열기 전에 비트 수를 고르세요.',
        )}
      </small>
      <Select
        label="3DL bits"
        list={['8', '10', '12', '16']}
        v={String(depth)}
        on={(v) => bits(+v)}
      />
      <Select
        label={tr('Format', '형식')}
        v={fmt}
        list={['cube', 'spi1d', 'spi3d', '3dl', ...portable]}
        on={choose}
      />
      {fmt === '3dl' && (
        <Flag name={tr('Equally spaced integer grid', '정수 등간격 격자')} v={uniform} on={equal} />
      )}
      <Num
        name={tr('Precision', '정밀도')}
        v={p}
        min={8}
        max={12}
        step={1}
        reset={9}
        on={precision}
      />
      <small>
        {tr(
          'External text files store the selected table only. Save a .blutstack for all stages and shapers.',
          '외부 텍스트 파일에는 선택한 표만 담깁니다. 전체 순서와 셰이퍼는 .blutstack에 저장하세요.',
        )}
      </small>
      <button
        onClick={() =>
          guard(() => {
            const selected: Stack = { ...x.value, stack: [x.step] }
            const file =
              fmt === 'blutstack'
                ? pack(fmt, [x.value])
                : fmt === 'blut'
                  ? pack(fmt, [selected])
                  : fmt === 'blutpack'
                    ? pack(fmt, x.checks.length ? x.checks.map((c) => c.value()) : [x.value])
                    : write(t, fmt, p, depth, uniform)
            saveAs(t.name + '.' + fmt, file)
          })
        }
      >
        {tr('Export LUT', 'LUT 내보내기')} .{fmt}
      </button>
      <strong>HALD CLUT · PNG 8</strong>
      <Num name={tr('Level', '레벨')} v={l} min={2} max={12} step={1} reset={8} on={level} />
      <FilePicker
        name={tr('Import HALD', 'HALD 가져오기')}
        on={(f) =>
          guard(async () => {
            requireValue(f.size < 67108864)
            x.load(stack(fromHald(new Uint8Array(await f.arrayBuffer()))))
          })
        }
      />
      <div className="cg-row">
        <button
          onClick={() =>
            guard(() => saveAs('Identity-' + l + '.png', hald(stack(generate('Identity', 2)), l)))
          }
        >
          ↓ Identity
        </button>
        <button onClick={() => guard(() => saveAs(t.name + '.png', hald(x.value, l)))}>
          ↓ HALD
        </button>
      </div>
    </>
  )
}
