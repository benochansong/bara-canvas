import { useState, useRef } from 'react'
import { useText } from '../../i18n'
import { useLang, Num, Select, Toggle, Picture, download } from '../channels/ui'
import {
  colors,
  ops,
  roman,
  presets,
  copyShape,
  parse,
  encode,
  families,
  type Preset,
  type Settings,
} from '../../engines/luma/model'
import type { preview } from '../../engines/luma/engine'
import type { Edit } from './Graph'
type Preview = ReturnType<typeof preview>
const ko = [
  '밝은 하늘',
  '구름 세부',
  '숲의 그늘',
  '산 대비',
  '일몰 하이라이트',
  '야경 조명',
  '부드러운 피부 중간톤',
  '얼굴 하이라이트',
  '부드러운 그림자',
  '머리카락 세부',
  '금속 반사광',
  '보석 반사광',
  '제품 중간톤',
  '깊은 검정 보호',
  '극적 대비',
  '부드러운 하이라이트 전환',
  '자정 그림자',
  'BARA 시네마틱 광도',
]
const storage = 'bara.luma.presets.1'
export function Library({ v, on }: { v: Settings; on: (v: Settings) => void }) {
  const l = useLang(),
    tr = useText()
  const [user, update] = useState<Preset[]>(() => {
    try {
      return parse(localStorage.getItem(storage) ?? '')
    } catch {
      return []
    }
  })
  const [name, rename] = useState(''),
    [index, select] = useState(-1),
    [error, warn] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const save = (a: Preset[]) => {
    try {
      if (!a.length) localStorage.removeItem(storage)
      else localStorage.setItem(storage, encode(a))
      select(-1)
      update(a)
      warn(false)
    } catch {
      warn(true)
    }
  }
  const i = index - presets.length
  const title = (item: Preset, k: number) =>
    k >= 36
      ? item.name
      : k < 18
        ? l(item.value.type) + ' ' + item.value.level
        : l(item.name, ko[k - 18])
  return (
    <details className="lu-library" open={undefined}>
      <summary>
        {l('Presets', '프리셋')} · 36 + {user.length}
      </summary>
      <select
        value={index}
        aria-label={l('Presets', '프리셋')}
        onChange={(e) => {
          const k = +e.target.value,
            item = [...presets, ...user][k]
          if (item) {
            on(item.value)
            select(k)
            rename(title(item, k))
          }
        }}
      >
        <option value={-1} disabled>
          {l('Choose preset', '프리셋 선택')}
        </option>
        {[...presets, ...user].map((item, k) => (
          <option key={k} value={k}>
            {title(item, k)}
          </option>
        ))}
      </select>
      <p>
        {l(
          'Starting values based on brightness. Check the mask for your subject.',
          '명도에 따른 시작값입니다. 피사체에 맞게 마스크를 확인하세요.',
        )}
      </p>
      <input
        aria-label={tr.ajName}
        placeholder={tr.ajName}
        maxLength={88}
        value={name}
        onChange={(e) => rename(e.target.value)}
      />
      <div className="ch-grid">
        <button disabled={!name.trim()} onClick={() => save([...user, { name, value: v }])}>
          {tr.ajSave}
        </button>
        <button
          disabled={!name.trim() || i < 0}
          onClick={() => save(user.map((x, j) => (i === j ? { ...x, name } : x)))}
        >
          {tr.ajRename}
        </button>
        <button
          disabled={index < 0}
          onClick={() => save([...user, { name: name + ' 2', value: v }])}
        >
          {tr.ajDuplicate}
        </button>
        <button disabled={i < 0} onClick={() => save(user.filter((_, j) => i !== j))}>
          {l('Delete', '삭제')}
        </button>
        <button onClick={() => file.current?.click()}>{tr.ajImport}</button>
        <button
          onClick={() =>
            download(
              new TextEncoder().encode(encode([{ name: name || 'Mask', value: v }])),
              'Mask.bluma',
            )
          }
        >
          {l('Export', '내보내기')}
        </button>
        <button
          disabled={!user.length}
          onClick={() => download(new TextEncoder().encode(encode(user)), 'Luminosity.blumapack')}
        >
          .blumapack
        </button>
        <button
          onClick={() => {
            select(-1)
            on(presets[0]!.value)
          }}
        >
          {l('Defaults', '기본값')}
        </button>
      </div>
      <input
        hidden
        type="file"
        accept=".bluma,.blumapack"
        ref={file}
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            if (f.size > 1048576) throw Error()
            save([...user, ...parse(await f.text())])
          } catch {
            warn(true)
          }
        }}
      />
      {error && <p role="alert">{tr.ajInvalid}</p>}
    </details>
  )
}
export function Series({ v, set, result }: { result?: Preview } & Edit) {
  const l = useLang(),
    anchor = useRef(5),
    [focus, inspect] = useState(-1)
  const names = [
    'Pure Black',
    'Deep Shadows',
    'Dark Shadows',
    'Shadows with Detail',
    'Dark Midtones',
    'Middle Gray',
    'Bright Midtones',
    'Highlights with Detail',
    'Bright Highlights',
    'Extreme Highlights',
    'Pure White',
  ]
  const korean = [
    '검정',
    '깊은 그림자',
    '어두운 그림자',
    '디테일 있는 그림자',
    '어두운 중간톤',
    '중간 회색',
    '밝은 중간톤',
    '디테일 있는 하이라이트',
    '밝은 하이라이트',
    '극단적 하이라이트',
    '흰색',
  ]
  return (
    <>
      {families.map((type, i) => (
        <section key={type}>
          <h4>{l(type)}</h4>
          <div className="lu-six">
            {Array.from({ length: 6 }, (_, k) => {
              const label = type[0]!.toUpperCase() + (k + 1)
              return (
                <button
                  key={k}
                  aria-label={label}
                  aria-pressed={v.type === type && v.level === k + 1}
                  onClick={() => set({ type, level: k + 1 })}
                >
                  <Picture image={result?.thumbs[6 * i + k]} />
                  {label}
                </button>
              )
            })}
          </div>
        </section>
      ))}
      {v.type === 'midtones' && (
        <Num
          label={l('Midtone center', '중간톤 중심')}
          n={v.center}
          min={0.01}
          max={0.99}
          range
          step={0.01}
          on={(center) => set({ center })}
        />
      )}
      <h4>{l('Zone System', '명도 구간 시스템')}</h4>
      <div className="lu-zones">
        {roman.map((name, i) => {
          const selected = v.type === 'zone' && v.zones.includes(i)
          const percent = (
            (100 * (result?.analysis.zones[i] ?? 0)) /
            (result?.analysis.total || 1)
          ).toFixed(1)
          return (
            <button
              key={name}
              aria-label={'Zone ' + name}
              aria-pressed={selected}
              title={l(names[i]!, korean[i]) + ' · ' + percent + '%'}
              onDoubleClick={() => {
                set({ type: 'zone', zones: [i] })
                inspect(focus === i ? -1 : i)
              }}
              onClick={(e) => {
                let zones = [i]
                if (e.shiftKey)
                  zones = roman
                    .map((_, k) => k)
                    .filter(
                      (k) => k >= Math.min(i, anchor.current) && k <= Math.max(i, anchor.current),
                    )
                else {
                  if ((e.ctrlKey || e.metaKey) && v.type === 'zone')
                    zones = selected ? v.zones.filter((k) => k !== i) : [...v.zones, i]
                  anchor.current = i
                }
                set({ type: 'zone', zones })
                inspect(-1)
              }}
            >
              <i style={{ background: 'hsl(0 0% ' + i * 10 + '%)' }} />
              <Picture image={result?.thumbs[18 + i]} />
              {name}
              <small>{percent}%</small>
            </button>
          )
        })}
        <button onClick={() => set({ type: 'zone', zones: roman.map((_, i) => i) })}>
          {l('All', '전체')}
        </button>
      </div>
      {focus >= 0 && (
        <div className="lu-focus">
          {l(names[focus]!, korean[focus])}
          <Picture image={result?.thumbs[18 + focus]} />
        </div>
      )}
      {v.type === 'zone' && (
        <Num
          label={l('Zone width', '구간 너비')}
          n={v.zoneWidth}
          min={0.5}
          max={3}
          step={0.05}
          range
          on={(zoneWidth) => set({ zoneWidth })}
        />
      )}
      <div className="ch-grid">
        <button aria-pressed={v.type === 'range'} onClick={() => set({ type: 'range' })}>
          {l('Luminosity Range', '광도 범위')}
        </button>
        <button aria-pressed={v.type === 'curve'} onClick={() => set({ type: 'curve' })}>
          {l('Curve', '커브')}
        </button>
      </div>
    </>
  )
}
export function Refine({ v, set }: Edit) {
  const l = useLang()
  const number = (
    key: keyof Settings,
    label: string,
    min = 0,
    max = 255,
    step = 1,
    range = true,
  ) => (
    <Num
      label={label}
      n={v[key] as number}
      min={min}
      max={max}
      step={step}
      range={range}
      on={(x) => set({ [key]: x })}
    />
  )
  return (
    <>
      <details>
        <summary>
          {l('Combine masks', '마스크 결합')}
          {v.extra ? ' · ' + l(v.extra.type) : ''}
        </summary>
        <p>
          {l(
            'Pin a second condition B, then edit A.',
            '두 번째 조건 B를 고정한 뒤 A를 편집하세요.',
          )}
        </p>
        <div className="ch-grid">
          <button onClick={() => set({ extra: copyShape(v) })}>{l('Pin as B', 'B로 고정')}</button>
          <button disabled={!v.extra} onClick={() => set({ extra: undefined })}>
            {l('Clear B', 'B 지우기')}
          </button>
        </div>
        {v.extra && (
          <>
            <Select
              title={l('Operation', '연산')}
              items={ops}
              value={v.op}
              on={(op) => set({ op })}
            />
            <Toggle
              title={l('Invert B', 'B 반전')}
              value={v.negative}
              on={(negative) => set({ negative })}
            />
          </>
        )}
      </details>
      <details>
        <summary>{l('Color Range', '색상 범위')}</summary>
        <Select
          title={l('Color condition', '색상 조건')}
          items={colors}
          value={v.color}
          on={(color) => set({ color })}
        />
        {v.color !== 'none' && (
          <>
            <Select
              title={l('Combine', '결합')}
              items={['multiply', 'intersect', 'add'] as const}
              value={v.colorOp}
              on={(colorOp) => set({ colorOp })}
            />
            {v.color === 'hue' && number('hue', l('Hue', '색상 각도'), 0, 360)}
            {v.color === 'similarity' && (
              <input
                aria-label={l('Sample color', '샘플 색상')}
                type="color"
                value={v.tint}
                onChange={(e) => set({ tint: e.target.value })}
              />
            )}
            {v.color === 'saturation' && (
              <>
                {number('sat', l('Minimum', '최소'), 0, v.satEnd)}
                {number('satEnd', l('Maximum', '최대'), v.sat, 100)}
              </>
            )}
            {v.color === 'rgb' && (
              <div className="ch-grid">
                {[0, 1, 2].flatMap((k) =>
                  (['rgb', 'rgbEnd'] as const).map((key, i) => (
                    <Num
                      key={key + k}
                      label={'RGB'[k] + (i ? ' max' : ' min')}
                      n={v[key][k]!}
                      min={i ? v.rgb[k] : 0}
                      max={i ? 255 : v.rgbEnd[k]}
                      on={(x) => {
                        const a = [...v[key]]
                        a[k] = x
                        set({ [key]: a })
                      }}
                    />
                  )),
                )}
              </div>
            )}
            {['hue', 'similarity'].includes(v.color) &&
              number('tolerance', l('Tolerance', '허용량'))}
            {number('soft', l('Color feather', '색상 경계 부드럽게'))}
          </>
        )}
      </details>
      <details>
        <summary>{l('Mask Refinement', '마스크 정밀 보정')}</summary>
        {number('density', l('Density', '농도'), 0, 1, 0.01)}
        {number('gamma', l('Gamma', '감마'), 0.05, 10, 0.05)}
        {number('contrast', l('Contrast', '대비'), 0, 4, 0.01)}
        {number('black', l('Black point', '검은점'), 0, v.white - 1)}
        {number('white', l('White point', '흰점'), v.black + 1)}
        {number('feather', l('Spatial feather', '공간 페더'), 0, 100, 0.5)}
        {number('smooth', l('Smooth', '부드럽게'), 0, 100)}
        {number('expand', l('Expand', '확장'), 0, 100)}
        {number('contract', l('Contract', '축소'), 0, 100)}
        {number('shift', l('Shift Edge', '가장자리 이동'), -100, 100)}
      </details>
      <details>
        <summary>{l('Highlight & Shadow Protection', '밝은 영역·어두운 영역 보호')}</summary>
        {number('protectHigh', l('Highlight Protection', '밝은 영역 보호'), 0, 1, 0.01)}
        {number('highCut', l('Highlight threshold', '밝은 영역 임계값'))}
        <Toggle
          title={l('Protect clipped channels', '잘린 색상 성분 보호')}
          value={v.clip}
          on={(clip) => set({ clip })}
        />
        {number('protectLow', l('Shadow Protection', '어두운 영역 보호'), 0, 1, 0.01)}
        {number('lowCut', l('Shadow threshold', '어두운 영역 임계값'))}
        <Toggle
          title={l('Protect noisy shadows', '저조도 성분 보호')}
          value={v.noise}
          on={(noise) => set({ noise })}
        />
        {number('transition', l('Transition width', '전환 폭'))}
      </details>
    </>
  )
}
