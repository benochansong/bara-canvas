import { useRef, useLayoutEffect, useEffect, useState } from 'react'
import { create } from 'zustand'
import { useLocale, messages } from '../../i18n'
import { type Tab } from '../../stores/workspace'
import { notice, errorMessage } from '../../services/lifecycle'
import { active, latest } from '../../services/channels'
import type { Asset } from '../../engines/channels/model'
import type { Image } from '../../engines/channels/png'
import type { Mask } from '../../engines/selection/mask'
import { check } from '../../engines/file/project/limits'
import { showPanel } from '../layout/store'
import type { RasterDocument } from '../../core/document/model'

export type Sheet =
  'chLab' | 'chMerge' | 'chSplit' | 'chCalc' | 'chApply' | 'chEdit' | 'chPaint' | 'chMask'
export const fresh = {
  selected: 'rgb',
  show: 'rgb',
  color: false,
  overlay: false,
  invert: false,
  source: 'merged',
  solo: false,
  properties: false,
}
type State = typeof fresh & { session?: string; sheet?: Sheet; copy?: Mask; edit?: string }
export const useCh = create<State>(() => ({ ...fresh }))
export const set = useCh.setState
export function state(t: Tab) {
  const s = useCh.getState()
  return t.session === s.session ? s : { ...fresh, session: t.session }
}
export function choose(t: Tab, patch: Partial<State>) {
  set({ ...state(t), ...patch })
}
export function open(t: Tab, sheet: Sheet, edit?: string) {
  if (t.pending || t.solo) return notice(messages().protectedLayer)
  choose(t, { sheet, edit })
}
export function close() {
  set({ sheet: undefined, edit: undefined })
}
export function menu(tab?: Tab) {
  return (['channels', 'chCalc', 'chApply', 'chSplit', 'chMerge', 'chLab'] as const).map(
    (key, i) => ({
      key,
      divider: i === 0,
      disabled: !tab,
      run: () => (key === 'channels' ? showPanel('channels') : tab && open(tab, key)),
    }),
  )
}
export function safe(fn: () => unknown) {
  try {
    Promise.resolve(fn()).catch((e) => notice(errorMessage(e, 'chError')))
  } catch (e) {
    notice(errorMessage(e, 'chError'))
  }
}
export function download(bytes: Uint8Array, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([bytes.slice()], {
      type: name.endsWith('.png') ? 'image/png' : 'application/octet-stream',
    }),
  )
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
export function useTask(t: Tab, onClose = close) {
  const [busy, pending] = useState(false),
    [error, fail] = useState(''),
    ctrl = useRef<AbortController | null>(null)
  useEffect(() => () => ctrl.current?.abort(), [])
  const cancel = () => ctrl.current?.abort()
  async function run(fn: (signal: AbortSignal, guard: () => void) => Promise<void>) {
    if (ctrl.current) return
    const a = (ctrl.current = new AbortController())
    const guard = () => {
      a.signal.throwIfAborted()
      latest(t)
    }
    pending(true)
    fail('')
    try {
      guard()
      await fn(a.signal, guard)
    } catch (e) {
      if (!a.signal.aborted) fail(errorMessage(e, 'chError'))
    } finally {
      ctrl.current = null
      pending(false)
    }
  }
  return {
    busy,
    error,
    fail,
    cancel,
    run,
    dismiss: () => {
      cancel()
      onClose()
    },
  }
}
const ko: Record<string, string> = {
  perceptual: '화면 밝기',
  relative: '상대 휘도',
  luma: '감마 인코딩 명도',
  lightness: 'HSL 명도',
  average: 'RGB 평균',
  red: '빨강',
  green: '초록',
  blue: '파랑',
  highlights: '밝은 영역',
  shadows: '어두운 영역',
  midtones: '중간톤',
  zone: '명도 구간',
  range: '광도 범위',
  curve: '광도 커브',
  none: '없음',
  hue: '색상',
  saturation: '채도',
  similarity: '색상 유사도',
  original: '원본',
  maskOnly: '마스크 단독',
  redOverlay: '빨간색 오버레이',
  onBlack: '검은색 배경',
  onWhite: '흰색 배경',
  selected: '선택 영역 결과',
  unselected: '선택되지 않은 영역',
  falseColor: '의사 색상',
  zones: '명도 구간 색상',
  below: '하단 레이어',
  saved: '저장된 선택',
  composite: '합성 결과',
  weights: '합성 가중치',
  dark: '어두운 노출',
  bright: '밝은 노출',
  point: '샘플 선택',
  plus: '샘플 추가',
  minus: '샘플 제외',
  pan: '화면 이동',
  alphaSeries: '현재 계열 6개',
  allSeries: '광도 마스크 18개',
  zoneSeries: '선택된 구간 각각',
  adjustment: '조정 레이어',
  filter: '개별 필터 마스크',
  layerMask: '레이어 마스크',
  dodgeMask: '닷지 브러시',
  burnMask: '번 브러시',
  all: '전체',
  weighted: '선택 영역 가중치',
  distribution: '마스크 분포',
  customRange: '광도 범위',
  'Linear Highlights': '선형 밝은 영역',
  'Linear Shadows': '선형 어두운 영역',
  'Soft Midtones': '부드러운 중간톤',
  'Narrow Midtones': '좁은 중간톤',
  'Strong Highlights': '강한 밝은 영역',
  'Strong Shadows': '강한 어두운 영역',
  'Double Peak': '이중 정점',
  'Red Extraction': '빨강 추출',
  'Green Extraction': '초록 추출',
  'Blue Extraction': '파랑 추출',
  'Alpha Extraction': '알파 추출',
  'RGB Invert': 'RGB 반전',
  'High Contrast Mask': '고대비 마스크',
  'Soft Selection Mask': '부드러운 선택 마스크',
  'Channel Difference': '채널 차이',
  'Standard ORM': '표준 ORM',
  'Standard RMA': '표준 RMA',
  'Standard MRA': '표준 MRA',
  'Roughness to Smoothness': '거칠기 → 매끄러움',
  'Smoothness to Roughness': '매끄러움 → 거칠기',
  'Normal Green Flip': '노멀 초록 반전',
  'Normal Blue Reconstruction': '노멀 파랑 재구성',
  'Character Material': '캐릭터 재질',
  'Metallic Equipment': '금속 장비',
  'Building Surface': '건축물 표면',
  'Terrain Mask': '지형 마스크',
  'Damage and Wetness': '손상과 젖음',
  'Emissive Mask': '자체 발광 마스크',
  'BARA ENGINE — PBR Material': 'BARA ENGINE — PBR 재질',
  'Custom RGBA Data': '사용자 지정 RGBA 데이터',
  'Mask Map': '마스크 맵',
  Normal: '노멀맵',
  opengl: 'OpenGL',
  directx: 'DirectX',
  rgb: 'RGB 합성',
  r: '빨강',
  g: '초록',
  b: '파랑',
  a: '투명도',
  gray: '명도',
  delta: '빨강·파랑 차이',
  constant: '고정값',
  merged: '전체 합성',
  selection: '선택 영역',
  layer: '렌더링',
  raw: '원본',
  mask: '래스터 마스크',
  dual: '이중 마스크',
  vector: '벡터 마스크',
  filters: '필터 스택 마스크',
  filterRaster: '필터 래스터 마스크',
  alpha: '알파 채널',
  asset: '텍스처',
  textureData: '데이터 텍스처',
  ambientOcclusion: '주변광 차폐',
  roughness: '거칠기',
  metallic: '금속성',
  smoothness: '매끄러움',
  glossiness: '광택도',
  height: '높이 맵',
  displacement: '변위',
  opacity: '불투명도',
  emissive: '자체 발광',
  detail: '세부 마스크',
  damage: '손상',
  wetness: '젖음',
  dirt: '먼지',
  normalX: '노멀 X',
  normalY: '노멀 Y',
  normalZ: '노멀 Z',
  custom: '사용자 지정',
  normal: '일반',
  add: '더하기',
  subtract: '빼기',
  multiply: '곱하기',
  screen: '스크린',
  overlay: '오버레이',
  softLight: '소프트 라이트',
  hardLight: '하드 라이트',
  difference: '차이',
  exclusion: '제외',
  darken: '어둡게',
  lighten: '밝게',
  divide: '나누기',
  minimum: '최솟값',
  maximum: '최댓값',
  replace: '대체',
  intersect: '교차',
  nearest: '최근접',
  bilinear: '양선형',
  bicubic: '쌍삼차',
  area: '면적 평균',
  customSize: '사용자 크기',
  first: '첫 입력',
  largest: '가장 큰 입력',
  smallest: '가장 작은 입력',
  reject: '크기 불일치 거부',
  stretch: '늘이기',
  center: '중앙',
  topLeft: '왼쪽 위',
  document: '새 문서',
  newLayer: '새 래스터 레이어',
  newAlpha: '새 알파 채널',
  target: '선택한 대상',
  stack: '스마트 필터 마스크',
  brush: '브러시',
  pencil: '연필',
  eraser: '지우개',
  gradient: '그레이디언트',
  bucket: '페인트 통',
  clone: '복제 도장',
  blur: '흐림',
  sharpen: '선명 효과',
  dodge: '닷지',
  burn: '번',
  baseColor: '기본 색상',
  sphere: '구',
  cube: '정육면체',
  cylinder: '원기둥',
  plane: '평면',
  roundedCube: '둥근 정육면체',
  neutralStudio: '중성 스튜디오',
  warmStudio: '따뜻한 스튜디오',
  coolStudio: '차가운 스튜디오',
  outdoorDay: '야외 낮',
  darkStudio: '어두운 스튜디오',
  png: '개별 PNG',
  package: '재질 ZIP',
  manifest: '제안 JSON',
  files: '개별 PNG',
  zip: 'PNG 묶음',
  paint: '채널 편집',
  histogram: '히스토그램',
  mixer: '채널 혼합',
  fill: '채우기',
  levels: '레벨·커브',
}
const en: Record<string, string> = {
  perceptual: 'Perceptual Brightness',
  relative: 'Relative Luminance',
  lightness: 'HSL Lightness',
  average: 'RGB Average',
  alphaSeries: 'Current series (6)',
  allSeries: 'Save all 18',
  zoneSeries: 'Selected zones separately',
  layerMask: 'Layer Mask',
  filter: 'Individual Filter Mask',
  stackMask: 'Smart Filter Mask',
  point: 'Select Sample',
  plus: 'Add Sample',
  minus: 'Subtract Sample',
  below: 'Layers Below',
  saved: 'Saved Selection',
  weighted: 'Weighted selection',
  distribution: 'Mask distribution',
  ORM: 'ORM',
  ARM: 'ARM',
  RMA: 'RMA',
  MRA: 'MRA',
  RGBA: 'RGBA',
  RGB: 'RGB',
  Normal: 'Normal Map',
  opengl: 'OpenGL',
  directx: 'DirectX',
  png: 'PNG',
  rgb: 'RGB Composite',
  r: 'Red',
  g: 'Green',
  b: 'Blue',
  a: 'Transparency',
  gray: 'Luminance',
  delta: 'Red–Blue difference',
  merged: 'Merged visible',
  asset: 'Imported map',
  raw: 'Raw',
  mask: 'Raster mask',
  dual: 'Dual mask',
  filters: 'Filter stack mask',
  alpha: 'Alpha channel',
  layer: 'Rendered',
  zip: 'PNG bundle',
  files: 'Individual PNGs',
  package: 'Material ZIP',
  manifest: 'Manifest JSON',
  target: 'Current target',
  stack: 'Smart Filter mask',
  first: 'First input',
  reject: 'Reject mismatches',
  levels: 'Levels & Curves',
}
export function useLang() {
  const kr = useLocale((s) => s.language === 'ko')
  return (key: string, korean?: string) =>
    kr
      ? (korean ?? ko[key] ?? key)
      : korean || key.includes(' ')
        ? key
        : (en[key] ??
          key
            .replace(/([A-Z])/g, ' $1')
            .replace(/^./, (x) => x.toUpperCase())
            .trim())
}
export function refs(d: RasterDocument, assets: Asset[] = active(d).assets) {
  const ids = ['merged']
  if (d.marquee?.active) ids.push('selection')
  for (const l of d.layers.slice().reverse()) {
    if (l.type !== 'adjustment' && !l.localFilter && !l.retouch) ids.push('layer:' + l.id)
    if (l.resourceId) ids.push('raw:' + l.id)
    if (l.pasteMask) ids.push('mask:' + l.id)
    if (l.vectorMask) ids.push('vector:' + l.id)
    if (l.pasteMask && l.vectorMask) ids.push('dual:' + l.id)
    if (l.filterStack?.mask || l.filterStack?.vector) ids.push('filters:' + l.id)
  }
  return [
    ...ids,
    ...active(d).items.map((a) => 'alpha:' + a.id),
    ...assets.map((a) => 'asset:' + a.id),
  ]
}
export function Source({
  doc,
  assets = active(doc).assets,
  value,
  on,
  label,
  constant = false,
  viewOnly = false,
  extra = [],
}: {
  doc: RasterDocument
  assets?: Asset[]
  value: string
  on: (v: string) => void
  label: string
  constant?: boolean
  viewOnly?: boolean
  extra?: [string, string][]
}) {
  const l = useLang(),
    items = refs(doc, assets).filter((k) => !viewOnly || /^(merged|layer:|asset:)/.test(k))
  if (constant) items.unshift('constant')
  const names = new Map([...doc.layers, ...active(doc).items, ...assets].map((v) => [v.id, v.name]))
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => on(e.target.value)}>
        {extra.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
        {!items.includes(value) && !extra.some((x) => x[0] === value) && (
          <option disabled value={value}>
            {l('Missing source', '원본 없음')}
          </option>
        )}
        {items.map((id) => {
          const [kind, key] = id.split(':')
          return (
            <option key={id} value={id}>
              {l(kind!)}
              {key ? ' · ' + names.get(key) : ''}
            </option>
          )
        })}
      </select>
    </label>
  )
}
export function Select<T extends string>({
  title,
  value,
  items,
  on,
}: {
  title: string
  value: T
  items: readonly T[]
  on: (v: T) => void
}) {
  const l = useLang()
  return (
    <label>
      {title}
      <select aria-label={title} value={value} onChange={(e) => on(e.target.value as T)}>
        {items.map((k) => (
          <option key={k} value={k}>
            {l(k)}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Num({
  label,
  n,
  on,
  min = 0,
  max = 255,
  step = 1,
  range = false,
}: {
  label: string
  n: number
  on: (v: number) => void
  min?: number
  max?: number
  step?: number
  range?: boolean
}) {
  return (
    <label>
      {label}
      <span className="ch-num">
        {range && (
          <input
            aria-label={label}
            type="range"
            min={min}
            max={max}
            step={step}
            value={n}
            onChange={(e) => on(e.target.valueAsNumber)}
          />
        )}
        <input
          aria-label={label}
          type="number"
          key={label}
          min={min}
          max={max}
          step={step}
          value={n}
          onChange={(e) => {
            const v = e.target.valueAsNumber
            if (Number.isFinite(v)) on(Math.min(max, Math.max(min, step === 1 ? Math.round(v) : v)))
          }}
        />
      </span>
    </label>
  )
}
export function Toggle({
  title,
  value,
  on,
}: {
  title: string
  value: boolean
  on: (v: boolean) => void
}) {
  return (
    <label className="ch-check">
      <input type="checkbox" checked={value} onChange={(e) => on(e.target.checked)} />
      {title}
    </label>
  )
}
export function paint(c: HTMLCanvasElement, m: Image) {
  c.width = m.width
  c.height = m.height
  const g = c.getContext('2d')
  check(g, 'canvasError')
  g.putImageData(
    new ImageData(
      new Uint8ClampedArray(m.data.buffer as ArrayBuffer, m.data.byteOffset, m.data.byteLength),
      m.width,
      m.height,
    ),
    0,
    0,
  )
}
export function Picture({ image, cls = '' }: { image?: Image; cls?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (image) paint(ref.current!, image)
  }, [image])
  return image ? <canvas ref={ref} className={cls} /> : null
}
