import { useT, Options } from '../chroma/controls'
import { accept } from '../../engines/file/registry'
import {
  sources,
  qualities,
  methods,
  presets,
  samplers,
  alphas,
  defaults,
  generation,
  emptyFilters,
} from '../../core/chroma/extract/settings'
import type { Jobs } from './jobs'
export type Filters = typeof emptyFilters
export type FilterProps = { filters: Filters; filter: (o: Partial<Filters>) => void }
export function Num({
  label,
  value,
  min = 0,
  max,
  step = 1,
  on,
}: {
  label: string
  value: number
  min?: number
  max: number
  step?: number
  on: (v: number) => void
}) {
  return (
    <label className="ea-row">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => on(+e.target.value)}
        onBlur={() => on(Math.min(max, Math.max(min, value)))}
      />
    </label>
  )
}
export function Check({
  label,
  on,
  value,
}: {
  label: string
  on: (v: boolean) => void
  value: boolean
}) {
  return (
    <label className="ea-check">
      <input type="checkbox" checked={value} onChange={(e) => on(e.target.checked)} />
      {label}
    </label>
  )
}
const subjects = {
  General: [],
  Cinematic: ['Shadow', 'Midtone', 'Highlight', 'Atmosphere', 'Accent', 'Background'],
  Game: [
    'Game Screenshot',
    'Character',
    'Environment',
    'Game UI',
    'HUD',
    'Weapon',
    'Item',
    'Effect',
    'Texture',
  ],
  Architecture: [
    'Exterior',
    'Wall',
    'Floor',
    'Ceiling',
    'Furniture',
    'Wood',
    'Concrete',
    'Stone',
    'Metal',
    'Lighting',
    'Decor',
  ],
  Jewelry: [
    'Gold',
    'Silver',
    'Rose Gold',
    'Platinum',
    'Emerald',
    'Sapphire',
    'Ruby',
    'Diamond',
    'Watch',
    'Cosmetic Product',
    'Product Packaging',
  ],
  Brand: ['Logo', 'Primary', 'Secondary', 'Accent', 'Background', 'Text', 'Border'],
}
export function Controls({ j, filters: f, filter }: { j: Jobs } & FilterProps) {
  const t = useT(),
    { tab, o, type, source, edit, box, files } = j
  const layer = ['Layer', 'Layers', 'Mask'].includes(type)
  const names = [
    '합성 이미지 전체',
    '현재 레이어',
    '선택 레이어 합성',
    '선택 영역',
    '마스크 영역',
    '직접 지정',
    '외부 이미지',
  ]
  return (
    <>
      <div className="ea-cap">{t('Source', '분석 대상')}</div>
      <Options
        label={t('Source', '분석 대상')}
        items={tab ? sources : ['External']}
        value={type}
        display={(s) => t(s, names[sources.indexOf(s)]!)}
        on={(v) => {
          j.cancel()
          source(v)
        }}
      />
      <label className="ea-file">
        {t('＋ Add images', '＋ 이미지 추가')} · {files.length}
        <input
          aria-label="Add images"
          type="file"
          multiple
          accept={accept}
          onChange={(e) => {
            j.add([...(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
      </label>
      {type === 'External' && files.length > 0 && (
        <>
          <select
            aria-label="Files"
            value={0}
            onChange={(e) => {
              j.cancel()
              const rest = files.slice()
              const [first] = rest.splice(+e.target.value, 1)
              j.queue([first!, ...rest])
              j.frame(0)
            }}
          >
            {files.map((file, i) => (
              <option key={i} value={i}>
                {file.name}
              </option>
            ))}
          </select>
          <div className="ea-row">
            <small>{j.format.label}</small>
            <button
              onClick={() => {
                j.cancel()
                j.queue(files.slice(1))
                j.frame(0)
              }}
            >
              {t('Remove', '제거')}
            </button>
          </div>
          {j.format.pages > 1 && (
            <Num
              label={t('Page / frame', '페이지')}
              value={j.page + 1}
              min={1}
              max={j.format.pages}
              on={(n) => j.frame(n - 1)}
            />
          )}
        </>
      )}
      {type === 'Region' &&
        Object.entries(box).map(([k, v]) => (
          <Num
            key={k}
            label={k}
            value={v}
            max={8192}
            on={(n) => {
              j.cancel()
              j.region({ ...box, [k]: n })
            }}
          />
        ))}
      {layer && (
        <>
          <select
            disabled={type === 'Layers'}
            aria-label="Layer"
            value={j.layer}
            onChange={(e) => {
              j.cancel()
              j.active(e.target.value)
            }}
          >
            {tab?.doc.layers.map((l) => (
              <option disabled={!l.visible} key={l.id} value={l.id}>
                {l.locked ? '◆ ' : ''}
                {l.name}
              </option>
            ))}
          </select>
          {type === 'Layers' && (
            <small>
              {tab?.doc.layers
                .filter((l) => tab.selected.includes(l.id))
                .map((l) => l.name)
                .join(' + ')}
            </small>
          )}
          <details>
            <summary>{t('Layer rendering', '레이어 렌더링')}</summary>
            {(['mask', 'effects', 'adjustments', 'opacity'] as const).map((k, i) => (
              <Check
                key={k}
                label={t(k, ['마스크', '효과', '조정 레이어', '불투명도'][i]!)}
                value={o[k]}
                on={(x) => edit({ [k]: x })}
              />
            ))}
            <button
              onClick={() =>
                edit({ mask: false, effects: false, opacity: false, adjustments: false })
              }
            >
              {t('Base pixels', '원본 픽셀')}
            </button>
          </details>
        </>
      )}
      <div className="ea-cap">{t('Color Analysis', '색상 분석')}</div>
      <Options
        label={t('Preset', '프리셋')}
        items={presets}
        value={o.preset}
        on={(preset) => {
          edit({
            preset,
            count: preset === 'Brand' ? 6 : 8,
            method: preset === 'Brand' ? 'Histogram' : 'Smart',
          })
          filter({
            ...emptyFilters,
            merge: preset === 'Brand' ? 0.035 : 0,
            kind: preset === 'Jewelry' ? 'Dark' : 'Dominant',
          })
        }}
      />
      <input
        list="ea-subjects"
        maxLength={96}
        aria-label="Region name"
        value={j.label}
        placeholder={t('Name this region…', '영역 이름 지정…')}
        onChange={(e) => j.name(e.target.value)}
      />
      <datalist id="ea-subjects">
        {subjects[o.preset].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </datalist>
      <div className="ea-row">
        <Options
          label={t('Method', '분석 방법')}
          value={o.method}
          items={methods}
          on={(method) => edit({ method })}
        />
        <Options
          label={t('Analysis Quality', '분석 품질')}
          value={o.quality}
          items={qualities}
          on={(quality) => edit({ quality })}
        />
      </div>
      <Num
        label={t('Colors', '색상 개수')}
        value={o.count}
        min={1}
        max={64}
        on={(count) => edit({ count })}
      />
      <div className="ea-chips">
        {[3, 5, 8, 10, 12, 16, 24, 32, 64].map((count) => (
          <button key={count} aria-pressed={count === o.count} onClick={() => edit({ count })}>
            {count}
          </button>
        ))}
      </div>
      <Options
        label={t('Alpha', '알파')}
        items={alphas}
        value={o.alpha}
        on={(alpha) => edit({ alpha })}
        display={(v) => (v === 'Weighted' ? t('Alpha weighted', '알파 가중치') : v)}
      />
      {o.alpha === 'Custom' && (
        <input
          type="color"
          aria-label="Matte"
          value={o.background}
          onChange={(e) => edit({ background: e.target.value })}
        />
      )}
      <Check
        label={t('Use actual pixels', '실제 대표 픽셀')}
        value={o.pixel}
        on={(pixel) => edit({ pixel })}
      />
      <details>
        <summary>{t('Sampling & thresholds', '샘플링 및 임곗값')}</summary>
        <Options
          label="Sampling"
          items={samplers}
          value={o.sampling}
          on={(sampling) => edit({ sampling })}
        />
        <Options
          label="Saturation"
          items={['HSV', 'OKLCH']}
          value={o.measure}
          on={(measure) => edit({ measure })}
        />
        {(
          [
            ['seed', 0, 4294967295],
            ['iterations', 1, 100],
            ['epsilon', 0, 0.1, 0.0001],
            ['bins', 4, 256],
            ['grid', 3, 4],
            ['shadows', 0, 1, 0.01],
            ['highlights', 0, 1, 0.01],
          ] as const
        ).map(([k, min, max, step]) => (
          <Num
            key={k}
            label={k}
            value={o[k]}
            min={min}
            max={max}
            step={step}
            on={(v) => edit({ [k]: v })}
          />
        ))}
        <button onClick={() => edit(defaults)}>{t('Reset', '초기화')}</button>
      </details>
      <details>
        <summary>{t('Generate Palette', '팔레트 생성')}</summary>
        <Options
          label="Palette"
          value={f.kind}
          items={generation}
          on={(kind) => filter({ kind })}
        />
        <Num
          label={t('Limit', '최대 개수')}
          min={1}
          max={64}
          value={f.limit}
          on={(limit) => filter({ limit })}
        />
        <Num
          label={t('Minimum %', '최소 비율 %')}
          max={100}
          step={0.1}
          value={f.min}
          on={(min) => filter({ min })}
        />
        <Num
          label={t('Merge ΔOK', '병합 ΔOK')}
          max={1}
          step={0.005}
          value={f.merge}
          on={(merge) => filter({ merge })}
        />
        {(['background', 'white', 'black', 'gray', 'muted', 'transparent'] as const).map((k, i) => (
          <Check
            key={k}
            label={t(
              'Exclude ' + k,
              ['배경 제외', '흰색 제외', '검정 제외', '무채색 제외', '저채도 제외', '반투명 제외'][
                i
              ]!,
            )}
            value={f[k]}
            on={(v) => filter({ [k]: v })}
          />
        ))}
        <button onClick={() => filter(emptyFilters)}>{t('Clear filters', '필터 초기화')}</button>
      </details>
      <small>
        {t(
          'Local only · paste or drop images. Browser / codec → sRGB8. Embedded profiles may be approximated.',
          '로컬 분석 · 붙여넣기 또는 끌어놓기. 디코더 출력은 sRGB8이며 프로파일에 따라 오차가 있습니다.',
        )}
      </small>
    </>
  )
}
