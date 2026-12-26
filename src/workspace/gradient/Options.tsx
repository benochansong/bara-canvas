import { useT, Options as Select } from '../chroma/controls'
import { useState } from 'react'
import { Check } from '../extract/Controls'
import {
  create,
  spaces,
  curves,
  types,
  anchors,
  routes,
  spreads,
  dithers,
  falloffs,
  modes,
  criteria,
  identity,
  kind,
  type Definition,
} from '../../core/chroma/gradient/model'
import { grid, resize } from '../../core/chroma/gradient/mesh'
import { hex, fromHex } from '../../core/chroma/text'
import { clamp } from '../../core/chroma/math'
import { modes as blends } from '../../core/layer/blend'
import { targets, allowed, axes, active, type Setup } from '../../services/gradients'
import type { Tab } from '../../stores/workspace'
import type { Edit } from './edit'
export function Num({
  label,
  value,
  on,
  min = 0,
  max,
  step = 1,
}: {
  label: string
  value: number
  on: (n: number) => void
  min?: number
  max: number
  step?: number
}) {
  const [draft, set] = useState<string>()
  return (
    <label className="ea-row">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft ?? value}
        onChange={(e) => {
          const v = e.target.value
          set(v)
          if (v !== '' && +v >= min && +v <= max && (step !== 1 || Number.isInteger(+v))) on(+v)
        }}
        onBlur={() => set(undefined)}
      />
    </label>
  )
}
export type Props = {
  e: Edit
  tab: Tab
  setup: Setup
  set: (p: Partial<Setup>) => void
  guard: (f: () => unknown) => void
}
export const targetNames = [
  '그라디언트 채우기',
  '채우기 편집',
  '래스터',
  '그라디언트 맵',
  '그라디언트 오버레이',
  '그라디언트 선',
  '레이어 마스크',
  '선택 영역',
  '필터 마스크',
  '래스터화',
]
export function Settings({ e, setup: o, tab, set }: Props) {
  const t = useT(),
    { g, edit } = e
  const dx = (g.end.x - g.start.x) * tab.doc.width,
    dy = (g.end.y - g.start.y) * tab.doc.height
  const transform = (p: Partial<Definition['transform']>) =>
    edit({ transform: { ...g.transform, ...p } })
  const labels = [
    '선형',
    '방사형',
    '각도형',
    '원뿔형',
    '반사형',
    '다이아몬드형',
    '사각형',
    '타원형',
    '다각형',
    '나선형',
    '별',
    '파형',
    '노이즈',
    '자유형',
    '메시',
  ]

  const mask = ['Layer mask', 'Selection', 'Filter mask'].includes(o.target)
  const field = g.type === 'Mesh' || g.type === 'Freeform'
  return (
    <>
      <strong>
        {t('Apply to', '적용 대상')} · {active(tab).name}
      </strong>
      <Select
        label="Apply to"
        value={o.target}
        items={targets.filter((v) => allowed(tab, v))}
        display={(v) => t(v, targetNames[targets.indexOf(v)]!)}
        on={(target) => set({ target })}
      />
      <Select
        label="Gradient Type"
        items={types}
        value={g.type}
        display={(v) => t(v, labels[types.indexOf(v)]!)}
        on={(type) => {
          const next = kind(g, type)
          edit(next)
          e.select(
            type === 'Mesh'
              ? [g.mesh.nodes[0]!.id]
              : type === 'Freeform'
                ? [next.free[0]!.id]
                : [g.colorStops[0]!.id],
          )
        }}
      />
      {!mask && o.target !== 'Rasterize' && (
        <div className="gd-row">
          <Select
            label="Blend Mode"
            value={o.blend}
            items={blends}
            on={(blend) => set({ blend })}
          />
          <Num
            label="%"
            value={Math.round(o.opacity * 100)}
            max={100}
            on={(v) => set({ opacity: clamp(v / 100) })}
          />
        </div>
      )}
      {o.target === 'Raster' && (
        <Check
          label={t('Preserve alpha', '투명 영역 유지')}
          value={o.protect}
          on={(protect) => set({ protect })}
        />
      )}
      {mask && (
        <>
          <Num
            label={t('Mask strength', '마스크 강도')}
            value={o.strength}
            max={1}
            step={0.01}
            on={(strength) => set({ strength })}
          />
          <div className="gd-actions">
            {[
              ['#000', '#fff'],
              ['#fff', '#000'],
              ['#000', '#0000'],
              ['#fff', '#fff0'],
            ].map(([a, b], i) => (
              <button
                key={i}
                title={a + ' → ' + b}
                onClick={() => {
                  const mask = create('Mask', [fromHex(a!), fromHex(b!)])
                  e.load({ ...mask, space: 'rgb' })
                }}
              >
                {['0 → 100', '100 → 0', '0 → α', '100 → α'][i]}
              </button>
            ))}
          </div>
        </>
      )}
      {o.target === 'Stroke' && (
        <>
          <Select label="Stroke mode" value={o.axis} items={axes} on={(axis) => set({ axis })} />
          <Num label="Width" value={o.width} min={1} max={1000} on={(width) => set({ width })} />
        </>
      )}
      {o.target === 'Map' && (
        <>
          <Select
            label="Map basis"
            items={criteria}
            value={g.map.basis}
            on={(basis) => edit({ map: { ...g.map, basis } })}
          />
          {(['black', 'white', 'midtone', 'strength'] as const).map((k) => (
            <Num
              key={k}
              label={k}
              min={k === 'white' ? g.map.black + 0.01 : k === 'midtone' ? 0.01 : 0}
              value={g.map[k]}
              max={k === 'black' ? g.map.white - 0.01 : k === 'midtone' ? 0.99 : 1}
              step={0.01}
              on={(v) => edit({ map: { ...g.map, [k]: v } })}
            />
          ))}
          <small>
            {t(
              'Maps the 1D stop ramp and preserves image alpha.',
              '포인트의 1차원 색상을 적용하며 이미지 알파를 유지합니다.',
            )}
          </small>
        </>
      )}
      <strong>{t('Interpolation', '보간 방식')}</strong>
      {field ? (
        <small>{t('Spatial mix · OKLab', '공간 혼합 · OKLab')}</small>
      ) : (
        <>
          <div className="gd-row">
            <Select
              label="Interpolation"
              items={spaces}
              display={(v) =>
                ({
                  rgb: 'sRGB',
                  linear: 'Linear RGB',
                  'display-p3': 'Display P3',
                  oklab: 'OKLab',
                  oklch: 'OKLCH',
                  hsv: 'HSV',
                  hsl: 'HSL',
                  lab: 'Lab',
                  lch: 'LCH',
                })[v]
              }
              value={g.space}
              on={(space) => edit({ space })}
            />
            <Select label="Hue" value={g.hue} items={routes} on={(hue) => edit({ hue })} />
          </div>
          <Select
            label="Alpha"
            items={['Premultiplied', 'Straight']}
            value={g.alpha}
            on={(alpha) => edit({ alpha })}
          />
          <Select
            label="Spread Mode"
            items={spreads}
            value={g.spread}
            on={(spread) => edit({ spread })}
          />
          {g.spread === 'Custom Repeat' &&
            (['count', 'gap', 'phase', 'start'] as const).map((k) => (
              <Num
                key={k}
                label={k}
                min={k === 'count' ? 1 : k === 'gap' ? 0 : -16}
                max={k === 'count' ? 512 : k === 'gap' ? 1 : 16}
                step={k === 'count' ? 1 : 0.01}
                value={g.repeat[k]}
                on={(v) => edit({ repeat: { ...g.repeat, [k]: v } })}
              />
            ))}
          <Num
            label={t('Smoothness', '부드러움')}
            value={g.smoothness}
            max={1}
            step={0.01}
            on={(smoothness) => edit({ smoothness })}
          />
          <Check
            label={t('Reverse', '반전')}
            value={g.reverse}
            on={(reverse) => edit({ reverse })}
          />
        </>
      )}
      <Check
        label={t('Transparency', '투명도')}
        value={g.transparency}
        on={(transparency) => edit({ transparency })}
      />
      {!field && (
        <Num
          label={t('Angle', '각도')}
          min={-360}
          max={360}
          step={1}
          value={+((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(2)}
          on={(v) => {
            const len = Math.hypot(dx, dy),
              a = (v * Math.PI) / 180
            edit({
              end: {
                x: g.start.x + (len * Math.cos(a)) / tab.doc.width,
                y: g.start.y + (len * Math.sin(a)) / tab.doc.height,
              },
            })
          }}
        />
      )}
      <Num
        label={t('Scale', '크기')}
        value={g.transform.x}
        min={0.001}
        max={100}
        step={0.05}
        on={(x) => transform({ x, y: x })}
      />
      <Select
        label="Coordinate space"
        value={g.anchor}
        items={anchors}
        on={(anchor) => edit({ anchor })}
      />
      <details>
        <summary>{t('Geometry & transform', '기하 및 변형')}</summary>
        {(['start', 'end', 'focal'] as const).map((k) => (
          <div key={k}>
            <small>{k}</small>
            <div className="gd-row">
              {(['x', 'y'] as const).map((d) => (
                <Num
                  key={d}
                  label={d}
                  value={+g[k][d].toFixed(4)}
                  step={0.01}
                  min={-16}
                  max={16}
                  on={(v) => edit({ [k]: { ...g[k], [d]: v } })}
                />
              ))}
            </div>
          </div>
        ))}
        {(
          [
            ['aspect', 0.001, 100],
            ['inner', 0, 0.99],
            ['sweep', 1, 360],
            ['sides', 3, 64],
            ['star', 0.01, 1],
            ['frequency', 0.001, 100],
            ['amplitude', -16, 16],
            ['phase', -360, 360],
          ] as const
        ).map(([k, min, max]) => (
          <Num
            key={k}
            label={k}
            value={g[k]}
            min={min}
            max={max}
            step={k === 'sides' ? 1 : 0.01}
            on={(v) => edit({ [k]: v })}
          />
        ))}
        <Check label="Clockwise" value={g.clockwise} on={(clockwise) => edit({ clockwise })} />
        <Check label="Connect seam" value={g.seam} on={(seam) => edit({ seam })} />
        {(['x', 'y', 'rotation', 'skew'] as const).map((k) => (
          <Num
            key={k}
            label={'Transform ' + k}
            value={g.transform[k]}
            min={k === 'rotation' ? -360 : k === 'skew' ? -16 : 0.001}
            max={k === 'rotation' ? 360 : k === 'skew' ? 16 : 100}
            step={0.05}
            on={(v) => transform({ [k]: v })}
          />
        ))}
        {(['x', 'y'] as const).map((k) => (
          <Num
            key={k}
            label={'Move ' + k}
            value={g.transform.offset[k]}
            min={-16}
            max={16}
            step={0.01}
            on={(v) => transform({ offset: { ...g.transform.offset, [k]: v } })}
          />
        ))}
        <div className="gd-row">
          <button onClick={() => transform({ flipX: !g.transform.flipX })}>Flip X</button>
          <button onClick={() => transform({ flipY: !g.transform.flipY })}>Flip Y</button>
          <button onClick={() => edit({ transform: identity })}>Reset</button>
        </div>
      </details>
      <strong>{t('Dithering', '디더링')}</strong>
      <Select
        label="Dithering"
        value={g.dither.method}
        items={dithers}
        on={(method) => edit({ dither: { ...g.dither, method } })}
      />
      {g.dither.method !== 'None' && (
        <>
          {(['strength', 'size', 'seed'] as const).map((k) => (
            <Num
              key={k}
              label={k}
              value={g.dither[k]}
              min={k === 'size' ? 1 : 0}
              max={k === 'seed' ? 4294967295 : k === 'size' ? 64 : 16}
              step={k === 'strength' ? 0.1 : 1}
              on={(v) => edit({ dither: { ...g.dither, [k]: v } })}
            />
          ))}
          <Check
            label="Color"
            value={g.dither.color}
            on={(color) => edit({ dither: { ...g.dither, color } })}
          />
        </>
      )}
    </>
  )
}
export function Inspector({
  e,
  guard,
  open,
}: {
  e: Edit
  guard: Props['guard']
  open: () => void
}) {
  const t = useT(),
    { g, edit, update, stop: s, node, point, ids } = e
  const item = s ?? point ?? node,
    color = item && 'color' in item ? item.color : undefined,
    m = g.mesh
  const idx = node ? m.nodes.indexOf(node) : 0
  const list: typeof e.colors | typeof e.opacity = s && 'color' in s ? e.colors : e.opacity
  const neighbor = list[list.findIndex((p) => p === s) + 1]
  const next = s && neighbor && neighbor.position > s.position
  return (
    <>
      {g.type === 'Mesh' && (
        <>
          <strong>
            {t('Mesh nodes', '메시 노드')} · {m.rows} × {m.cols}
          </strong>
          <div className="gd-row">
            {[2, 3, 4, 5, 8, 10].map((n) => (
              <button
                key={n}
                onClick={() => {
                  const mesh = grid(
                    n,
                    n,
                    g.colorStops.map((s) => s.color),
                  )
                  edit({ mesh })
                  e.select([mesh.nodes[0]!.id])
                }}
              >
                {n}²
              </button>
            ))}
          </div>
          {[true, false].map((v) => {
            const size = v ? m.rows : m.cols,
              i = v ? Math.floor(idx / m.cols) : idx % m.cols
            const key = v ? 'Row' : 'Column'
            return (
              <div className="gd-row" key={key}>
                <span>
                  {t(key, v ? '행' : '열')} {i + 1}
                </span>
                {[false, true].map((remove) => (
                  <button
                    key={String(remove)}
                    aria-label={(remove ? 'Delete ' : 'Add ') + key}
                    disabled={remove ? size <= 2 : size >= 16}
                    onClick={() =>
                      guard(() => {
                        const mesh = resize(m, v, Math.min(i, size - (remove ? 1 : 2)), remove)
                        edit({ mesh })
                        e.select([mesh.nodes[0]!.id])
                      })
                    }
                  >
                    {remove ? '−' : '+'}
                  </button>
                ))}
              </div>
            )
          })}
          {node && (
            <>
              <Select
                label="Handles"
                items={modes}
                value={node.mode}
                on={(mode) =>
                  edit({
                    mesh: {
                      ...m,
                      nodes: m.nodes.map((p) => (p === node && !p.locked ? { ...p, mode } : p)),
                    },
                  })
                }
              />
              <button
                disabled={node.locked}
                onClick={() => {
                  const n = grid(m.rows, m.cols, [node.color, node.color]).nodes[idx]!
                  edit({
                    mesh: {
                      ...m,
                      nodes: m.nodes.map((p) =>
                        p === node ? { ...n, ...{ x: p.x, y: p.y, id: p.id } } : p,
                      ),
                    },
                  })
                }}
              >
                Reset handles
              </button>
            </>
          )}
        </>
      )}
      {g.type === 'Freeform' && (
        <>
          <Select
            label="Weight"
            items={falloffs}
            value={g.weight}
            on={(weight) => edit({ weight })}
          />
          <div className="gd-row">
            <button onClick={() => e.addField({ x: 0.4, y: 0.4 })}>
              {t('Add point', '점 추가')}
            </button>
            <button onClick={() => e.addField({ x: 0.3, y: 0.5 }, true)}>
              {t('Add path', '경로 추가')}
            </button>
          </div>
          {point && (
            <>
              {(['radius', 'strength'] as const).map((k) => (
                <Num
                  key={k}
                  label={k}
                  value={+point[k].toFixed(4)}
                  min={k === 'radius' ? 0.001 : 0}
                  max={k === 'radius' ? 8 : 100}
                  step={0.01}
                  on={(v) =>
                    edit({
                      free: g.free.map((p) => (e.selected(p) && !p.locked ? { ...p, [k]: v } : p)),
                    })
                  }
                />
              ))}
              {point.path && (
                <>
                  {(['straight', 'closed'] as const).map((k) => (
                    <Check
                      label={k}
                      key={k}
                      value={point.path![k]}
                      on={(v) =>
                        edit({
                          free: g.free.map((p) =>
                            p === point && !p.locked ? { ...p, path: { ...p.path!, [k]: v } } : p,
                          ),
                        })
                      }
                    />
                  ))}
                  <input
                    aria-label="Path end"
                    type="color"
                    value={hex(point.path.endColor)}
                    onChange={(v) =>
                      edit({
                        free: g.free.map((p) =>
                          p === point && !p.locked
                            ? { ...p, path: { ...p.path!, endColor: fromHex(v.target.value) } }
                            : p,
                        ),
                      })
                    }
                  />
                </>
              )}
            </>
          )}
        </>
      )}
      {g.type === 'Noise' && (
        <>
          <Select
            label="Noise"
            items={['Value', 'Perlin', 'Fractal']}
            value={g.noise.method}
            on={(method) => edit({ noise: { ...g.noise, method } })}
          />
          {(['roughness', 'scale', 'seed'] as const).map((k) => (
            <Num
              key={k}
              label={k}
              value={g.noise[k]}
              min={k === 'scale' ? 0.001 : 0}
              max={k === 'seed' ? 4294967295 : k === 'roughness' ? 1 : 100}
              step={k === 'seed' ? 1 : 0.05}
              on={(v) => edit({ noise: { ...g.noise, [k]: v } })}
            />
          ))}
          <button
            onClick={() =>
              edit({ noise: { ...g.noise, seed: crypto.getRandomValues(new Uint32Array(1))[0]! } })
            }
          >
            Randomize
          </button>
          {(['color', 'brightness', 'saturation', 'opacity'] as const).map((k) => (
            <div key={k}>
              <small>{k}</small>
              <div className="gd-row">
                {g.noise[k].map((v, i) => (
                  <Num
                    key={i}
                    label={i ? 'Max' : 'Min'}
                    value={v}
                    max={1}
                    step={0.01}
                    on={(n) =>
                      edit({
                        noise: { ...g.noise, [k]: g.noise[k].map((x, j) => (j === i ? n : x)) },
                      })
                    }
                  />
                ))}
              </div>
            </div>
          ))}
        </>
      )}
      <strong>
        {t('Selection', '선택')} · {ids.length}
      </strong>
      <Select
        label="Selected stop"
        value={s?.id ?? ''}
        items={['', ...e.colors.map((p) => p.id), ...e.opacity.map((p) => p.id)]}
        display={(id) => {
          const p = [...e.colors, ...e.opacity].find((v) => v.id === id)
          return p
            ? ('color' in p ? t('Color Stop', '색상 포인트') : t('Opacity Stop', '투명도 포인트')) +
                ' ' +
                (p.order + 1) +
                ' · ' +
                (p.position * 100).toFixed(2) +
                '%'
            : t('Choose stop', '포인트 선택')
        }}
        on={(id) => id && e.pick(id)}
      />
      {color && (
        <>
          <button className="gd-color" style={{ background: hex(color) }} onClick={open}>
            {hex(color, true)}
          </button>
          <Num
            label="Alpha %"
            value={+(100 * color.a).toFixed(3)}
            max={100}
            on={(v) => e.alpha(clamp(v / 100))}
          />
        </>
      )}
      {item && (
        <Check
          label={t('Locked', '잠금')}
          value={item.locked}
          on={(locked) => update({ locked })}
        />
      )}
      {s && (
        <>
          <Num
            label={t('Position %', '위치 %')}
            value={+(s.position * 100).toFixed(4)}
            max={100}
            step={0.1}
            on={(v) => update({ position: clamp(v / 100) })}
          />
          {'opacity' in s && (
            <Num
              label="Opacity %"
              value={s.opacity * 100}
              max={100}
              on={(v) => update({ opacity: clamp(v / 100) })}
            />
          )}
          {next && (
            <>
              <Num
                label={t('Midpoint %', '중간점 %')}
                value={+(100 * s.midpoint).toFixed(3)}
                min={1}
                max={99}
                step={0.1}
                on={(v) => update({ midpoint: clamp(v / 100, 0.99, 0.01) })}
              />
              <Select
                label="Easing"
                items={curves}
                value={s.easing}
                on={(easing) => update({ easing })}
              />
              {['Cubic Bezier', 'Custom Curve'].includes(s.easing) && (
                <>
                  <svg className="gd-curve" viewBox="0 0 100 100">
                    <path
                      fill="none"
                      stroke="cyan"
                      d={
                        'M0 100 C' +
                        s.curve.map((v, i) => (i % 2 ? 1 - v : v) * 100).join(' ') +
                        ' 100 0'
                      }
                    />
                    {[0, 2].map((i) => (
                      <circle
                        key={i}
                        r="4"
                        fill="white"
                        cx={s.curve[i]! * 100}
                        cy={100 - s.curve[i + 1]! * 100}
                        onPointerDown={(ev) => {
                          e.begin()
                          ev.currentTarget.setPointerCapture(ev.pointerId)
                        }}
                        onPointerMove={(ev) => {
                          if (!ev.currentTarget.hasPointerCapture(ev.pointerId)) return
                          const b = ev.currentTarget.ownerSVGElement!.getBoundingClientRect()
                          const curve = s.curve.slice() as typeof s.curve
                          curve[i] = clamp((ev.clientX - b.left) / b.width)
                          curve[i + 1] = clamp(1 - (ev.clientY - b.top) / b.height)
                          update({ curve })
                        }}
                        onPointerUp={() => e.end()}
                      />
                    ))}
                  </svg>
                </>
              )}
            </>
          )}
        </>
      )}
      <div className="gd-actions">
        <button onClick={() => e.add(0.5)}>{t('Color Stop +', '색상 포인트 +')}</button>
        <button onClick={() => e.add(0.5, true)}>{t('Opacity Stop +', '투명도 포인트 +')}</button>
        <button disabled={!item || !!node || item.locked} onClick={() => e.duplicate()}>
          {t('Duplicate', '복제')}
        </button>
        <button disabled={!item || !!node || item.locked} onClick={e.remove}>
          {t('Delete', '삭제')}
        </button>
        <button disabled={!s} onClick={() => e.distribute()}>
          {t('Distribute', '균등 분배')}
        </button>
        <button disabled={!s || ids.length < 2} onClick={() => e.distribute(true)}>
          {t('Align', '정렬')}
        </button>
      </div>
      <small>
        {t(
          'Ctrl selects several points. Alt-drag duplicates. Shift snaps the axis or adds a freeform path.',
          'Ctrl 다중 선택 · Alt 드래그 복제 · Shift 각도 고정 또는 자유형 경로 추가',
        )}
      </small>
    </>
  )
}
