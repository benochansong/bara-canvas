import {
  bases,
  matrices,
  targets,
  qualities,
  units,
  orders,
  densities,
  histModes,
  traces,
  channels,
  schemes,
  bands,
  falseBasis,
  zebraModes,
  type Look,
  type Options,
} from '../../core/chroma/scopes/model'
import { Flag, Select, Num, Color } from './ui'
import { useT } from '../chroma/controls'
import { display } from '../../core/chroma/scopes/signal'
import { fmt } from './chart'
export type Config = {
  o: Options
  v: Look
  set: (p: Partial<Options>) => void
  view: (p: Partial<Look>) => void
}
export function Settings({ o, v, set, view }: Config) {
  const t = useT()
  return (
    <>
      <Select label={t('Basis', '기준')} list={bases} v={o.basis} on={(basis) => set({ basis })} />
      <Select
        label={t('Matrix', '행렬')}
        list={matrices}
        v={o.matrix}
        on={(matrix) => set({ matrix })}
      />
      <Select
        label={t('Signal unit', '신호 단위')}
        list={units}
        v={o.unit}
        on={(unit) => set({ unit })}
      />
      <Flag
        label={t('Limited codes', '제한 범위 코드')}
        v={o.limited}
        on={(limited) => set({ limited })}
      />
      <small>
        {o.limited ? 'Limited' : 'Full'} · {fmt(display(0, o))} – {fmt(display(1, o))} · Cb/Cr{' '}
        {fmt(display(0.5, o, true))}
      </small>
      <Select
        label={t('Quality', '분석 품질')}
        list={qualities}
        v={o.quality}
        on={(quality) => set({ quality })}
      />
      <Select
        label={t('Alpha', '알파')}
        list={['Weighted', 'Visible', 'All']}
        v={o.alpha}
        on={(alpha) => set({ alpha })}
      />
      <Flag
        label={t('WebGPU · RGB waves', 'WebGPU · RGB 파형')}
        v={o.gpu}
        on={(gpu) => set({ gpu })}
      />
      <Select
        label={t('Refresh · FPS', '갱신 · FPS')}
        list={['0', '5', '10', '15', '30', '60']}
        v={String(v.fps)}
        on={(n) => view({ fps: +n })}
      />
      <details open>
        <summary>{t('Histogram', '히스토그램')}</summary>
        <Select
          label={t('Style', '스타일')}
          list={histModes}
          v={v.hist}
          on={(hist) => view({ hist })}
        />
        <Select
          label={t('Channel', '채널')}
          list={channels}
          v={v.channel}
          on={(channel) =>
            view({ channel, hist: ['Stack', 'Overlay'].includes(v.hist) ? 'Fill' : v.hist })
          }
        />
        <Num
          label={t('Bins', '구간 수')}
          min={2}
          max={4096}
          step={1}
          v={o.bins}
          on={(bins) => set({ bins })}
        />
      </details>
      <details>
        <summary>{t('Trace & grid', '표시 및 눈금')}</summary>
        <Num
          label={t('Resolution', '해상도')}
          min={64}
          max={512}
          step={1}
          v={o.resolution}
          on={(resolution) => set({ resolution })}
        />
        <Select
          label={t('Density', '밀도')}
          list={densities}
          v={v.density}
          on={(density) => view({ density })}
        />
        <Select
          label={t('Trace', '표시색')}
          list={traces}
          v={v.trace}
          on={(trace) => view({ trace })}
        />
        <Select
          label={t('Order', '채널 순서')}
          list={orders}
          v={v.order}
          on={(order) => view({ order })}
        />
        <Num
          label={t('Brightness', '밝기')}
          min={0.1}
          max={6}
          v={v.brightness}
          on={(brightness) => view({ brightness })}
        />
        <Num
          label={t('Density floor', '최소 밀도')}
          max={100}
          v={v.floor}
          on={(floor) => view({ floor })}
        />
        <Num label={t('Grid', '눈금')} v={v.grid} on={(grid) => view({ grid })} />
        <Num
          label={t('Reference', '기준선')}
          v={v.reference}
          on={(reference) => view({ reference })}
        />
        <Num label="X ×" min={1} max={8} v={v.xZoom} on={(xZoom) => view({ xZoom })} />
        <Num label="Y ×" min={1} max={8} v={v.yZoom} on={(yZoom) => view({ yZoom })} />
        <Num label="X ↔" v={v.panX} on={(panX) => view({ panX })} />
        <Num label="Y ↕" v={v.panY} on={(panY) => view({ panY })} />
        <Flag label={t('Labels', '레이블')} v={v.labels} on={(labels) => view({ labels })} />
        <Flag label={t('Peaks', '최고·최저')} v={v.peaks} on={(peaks) => view({ peaks })} />
      </details>
      <details open>
        <summary>{t('Vectorscope · CIE', '벡터스코프 · 색도도')}</summary>
        <Num
          label={t('Zoom ×', '확대 ×')}
          min={1}
          max={12}
          v={v.zoom}
          on={(zoom) => view({ zoom })}
        />
        <Num label={t('Bar level', '컬러바 레벨')} v={o.bar} on={(bar) => set({ bar })} />
        <Flag
          label={t('Targets', '타깃')}
          v={v.showTargets}
          on={(showTargets) => view({ showTargets })}
        />
        <Flag
          label={t('Skin tone reference', '피부색 참고선')}
          v={v.showSkin}
          on={(showSkin) => view({ showSkin })}
        />
        <Num
          label={t('Angle °', '각도 °')}
          min={-180}
          max={180}
          v={o.skin}
          on={(skin) => set({ skin })}
        />
        <Num
          label={t('Tolerance °', '허용 각도 °')}
          max={180}
          v={o.tolerance}
          on={(tolerance) => set({ tolerance })}
        />
        <Select
          label={t('Target gamut', '대상 색역')}
          list={targets}
          v={o.target}
          on={(target) => set({ target })}
        />
        {o.target === 'Custom' &&
          o.custom.map((n, i) => (
            <Num
              key={i}
              label={['Rx', 'Ry', 'Gx', 'Gy', 'Bx', 'By'][i]!}
              v={n}
              on={(a) => set({ custom: o.custom.map((x, k) => (i === k ? a : x)) })}
            />
          ))}
        <Num label="ε" max={0.05} step={0.00001} v={o.epsilon} on={(epsilon) => set({ epsilon })} />
        <Flag label="CIE 1976 u′v′" v={o.uv} on={(uv) => set({ uv })} />
      </details>
      <small>
        {t(
          'SDR only · code display does not change source depth. No HDR / nits.',
          'SDR 전용 · 코드 표시는 원본 비트 수를 바꾸지 않습니다. HDR 및 니트 미지원.',
        )}
      </small>
    </>
  )
}
export function Warnings({ o, v, set, view }: Config) {
  const t = useT()
  return (
    <>
      <b>{t('Exposure · normalized', '노출 · 정규화')}</b>
      <Num label={t('Black', '블랙')} v={o.black} max={o.shadow} on={(black) => set({ black })} />
      <Num
        label={t('Shadow', '암부')}
        min={o.black}
        max={o.high}
        v={o.shadow}
        on={(shadow) => set({ shadow })}
      />
      <Num
        label={t('Highlight', '명부')}
        min={o.shadow}
        max={o.white}
        v={o.high}
        on={(high) => set({ high })}
      />
      <Num label={t('White', '화이트')} min={o.high} v={o.white} on={(white) => set({ white })} />
      <Num
        label={t('RGB clip ±', 'RGB 클리핑 ±')}
        max={0.49}
        v={o.clip}
        on={(clip) => set({ clip })}
      />
      <Num
        label={t('Neutral radius', '중립 반경')}
        v={o.neutral}
        on={(neutral) => set({ neutral })}
      />
      <Num label={t('Opacity', '불투명도')} v={v.opacity} on={(opacity) => view({ opacity })} />
      <details open>
        <summary>{t('False Color', '노출 색상 표시')}</summary>
        <Select
          label={t('Scale', '눈금')}
          list={falseBasis}
          v={v.falseBasis}
          on={(falseBasis) => view({ falseBasis })}
        />
        <Select
          label={t('Scheme', '프리셋')}
          list={['Custom', ...Object.keys(schemes)]}
          v="Custom"
          on={(k) => {
            if (k !== 'Custom')
              view({ bands: bands(k as keyof typeof schemes), zone: 0, overlay: 'False' })
          }}
        />
        <Num
          label={t('Zone #', '구간 번호')}
          v={v.zone + 1}
          min={1}
          max={v.bands.length}
          step={1}
          on={(z) => view({ zone: z - 1 })}
        />
        {v.bands.map((b, i) => {
          const patch = (p: Partial<typeof b>) =>
            view({ bands: v.bands.map((a, j) => (i === j ? { ...a, ...p } : a)) })
          const lo = v.bands[i - 1]?.end ?? 0
          return (
            <details key={i}>
              <summary>
                <i style={{ background: b.color }} /> {b.name} · {fmt(lo * 100)}–{fmt(b.end * 100)}%
              </summary>
              <input
                value={b.name}
                aria-label={t('Zone name', '구간 이름')}
                maxLength={60}
                onChange={(e) => patch({ name: e.target.value })}
              />
              <input
                value={b.description}
                aria-label={t('Description', '설명')}
                maxLength={240}
                onChange={(e) => patch({ description: e.target.value })}
              />
              <Color label={t('Color', '색상')} v={b.color} on={(color) => patch({ color })} />
              {i < v.bands.length - 1 && (
                <Num
                  label={t('Upper edge', '상한')}
                  min={lo + 0.0001}
                  max={v.bands[i + 1]!.end - 0.0001}
                  v={b.end}
                  on={(end) => patch({ end })}
                />
              )}
              <button
                disabled={v.bands.length >= 24}
                onClick={() => {
                  const a = v.bands.slice()
                  a.splice(i, 0, { ...b, end: (lo + b.end) / 2, name: '+' + b.name.slice(0, 59) })
                  view({ bands: a })
                }}
              >
                + {t('Split', '나누기')}
              </button>
              {i < v.bands.length - 1 && (
                <button onClick={() => view({ bands: v.bands.filter((_, j) => j !== i), zone: 0 })}>
                  − {t('Delete', '삭제')}
                </button>
              )}
            </details>
          )
        })}
        <Color label="> 100%" v={v.overflow} on={(overflow) => view({ overflow })} />
      </details>
      <details open>
        <summary>{t('Zebra', '제브라')}</summary>
        {(['z1', 'z2'] as const).map((k, i) => {
          const z = v[k],
            edit = (p: Partial<typeof z>) => view({ [k]: { ...z, ...p } })
          return (
            <div key={k}>
              <Select
                label={t('Zebra ', '제브라 ') + (i + 1)}
                list={zebraModes}
                v={z.mode}
                on={(mode) => edit({ mode })}
              />
              <Num label={t('Level', '레벨')} v={z.value} on={(value) => edit({ value })} />
              <Num label={t('End / ±', '상한 / ±')} v={z.end} on={(end) => edit({ end })} />
              <Color label={t('Color', '색상')} v={z.color} on={(color) => edit({ color })} />
            </div>
          )
        })}
        <Num
          label={t('Width', '폭')}
          v={v.stripe}
          min={1}
          max={50}
          step={1}
          on={(stripe) => view({ stripe })}
        />
        <Num
          label={t('Spacing', '간격')}
          v={v.spacing}
          min={1}
          max={80}
          step={1}
          on={(spacing) => view({ spacing })}
        />
        <Num label="°" v={v.angle} min={-180} max={180} step={1} on={(angle) => view({ angle })} />
        <Num label="px/s" v={v.speed} max={100} step={1} on={(speed) => view({ speed })} />
      </details>
    </>
  )
}
