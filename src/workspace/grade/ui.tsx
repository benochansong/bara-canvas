import { type Grade, type Correction, type Stats, type Curve } from '../../core/chroma/grade/model'
import { type View } from '../../core/chroma/grade/pipeline'
import { type V, clamp } from '../../core/chroma/math'
import { type Tab } from '../../stores/workspace'
import { useT } from '../chroma/controls'
import { type Library } from '../../core/chroma/grade/files'
import { useState, type ReactNode } from 'react'
export const pages = [
  'Basic Correction',
  'Color Wheels',
  'Color Curves',
  'HSL Curves',
  'Color Mixer',
  'Qualifier',
  'Color Matching',
  'Film Emulation',
  'Cinematic Looks',
  'Effects',
  'Presets',
  'Comparison',
]
const ko: Record<string, string> = {
  'Basic Correction': '기본 색보정',
  'Color Wheels': '색상 휠',
  'Color Curves': '색상 곡선',
  'HSL Curves': 'HSL 곡선',
  'Color Mixer': '색상 혼합',
  Qualifier: '색상 범위 선택',
  'Color Matching': '색상 매칭',
  'Film Emulation': '필름 효과',
  'Cinematic Looks': '시네마틱 룩',
  Effects: '효과',
  Presets: '프리셋',
  Comparison: '비교',
  Exposure: '노출',
  Brightness: '밝기',
  Contrast: '대비',
  Pivot: '기준점',
  Highlights: '밝은 영역',
  Shadows: '어두운 영역',
  Whites: '화이트',
  Blacks: '블랙',
  Temperature: '색온도',
  Tint: '색조',
  Saturation: '채도',
  Vibrance: '생동감',
  Hue: '색상각',
  Clarity: '명료도',
  Texture: '질감',
  Dehaze: '안개 제거',
  Lift: '리프트',
  Gamma: '감마',
  Gain: '게인',
  Offset: '오프셋',
  Global: '전체',
  Midtones: '중간톤',
  Red: '빨강',
  Green: '초록',
  Blue: '파랑',
  Luminance: '명도',
  Strength: '강도',
  Range: '범위',
  Falloff: '감쇠',
  Feather: '페더',
  Blend: '혼합',
  Balance: '균형',
  Master: '마스터',
  White: '흰색',
  Black: '검정',
  Radius: '반경',
  Threshold: '임계값',
  Knee: '경계',
  Softness: '부드러움',
  Grain: '필름 입자',
  Vignette: '비네팅',
  Halation: '할레이션',
  Bloom: '블룸',
  Aberration: '색수차',
  'Edge blur': '가장자리 흐림',
  'Light leak': '빛샘',
  Glow: '광선',
  'Black mist': '블랙 미스트',
  Toe: '암부',
  Shoulder: '명부',
  'Cross talk': '채널 혼합',
  'Black fade': '검정 페이드',
  Response: '색 반응',
  Density: '농도',
  'Roll-off': '명부 압축',
  Rotation: '회전',
  Center: '중심',
  Amount: '양',
  Size: '크기',
  Seed: '시드',
  Roughness: '거칠기',
  Midpoint: '중간점',
  Roundness: '원형도',
  Opacity: '불투명도',
  Color: '색상',
  ExposureEV: '노출 EV',
  HueMin: '최소 색상각',
  HueMax: '최대 색상각',
  HueSoft: '경계',
  Tolerance: '허용 오차',
  Denoise: '노이즈 제거',
  Blur: '흐림',
  Expand: '확장',
  Protect: '보호',
  Input: '입력',
  Output: '출력',
  Zoom: '확대',
  Mode: '모드',
  Intensity: '강도',
  Original: '원본',
  Graded: '보정 결과',
  'Side by side': '나란히',
  'Vertical split': '세로 분할',
  'Horizontal split': '가로 분할',
  Wipe: '와이프',
  Version: '버전',
  Reference: '참고',
  Difference: '차이',
  Sample: '표본',
  Neutral: '중립',
  Curve: '곡선',
  'Add sample': '표본 추가',
  'Subtract sample': '표본 빼기',
  Window: '영역',
  Skin: '피부색',
  Pan: '이동',
  Overlay: '오버레이',
  Selected: '선택',
  Highlight: '강조',
  Matte: '매트',
  Before: '이전',
  After: '이후',
  Category: '분류',
  Layer: '레이어',
  Linear: '선형',
  Smooth: '부드럽게',
  Custom: '사용자 지정',
  Monotone: '단조',
  Width: '너비',
  Height: '높이',
  Method: '방식',
  Enabled: '활성',
  Preview: '미리보기',
  SampleSize: '표본 크기',
  Reset: '초기화',
  Channel: '채널',
  Group: '그룹',
  Target: '대상',
  Format: '형식',
  Name: '이름',
  Scale: '배율',
  Stop: '종료',
  Type: '종류',
}
export function useLabel() {
  const t = useT()
  return (k: string) => t(k, ko[k] ?? k)
}
export type Reference = {
  name: string
  image: ImageData
  stats: Stats
  favorite: boolean
  group: string
}
export const views = [
  'Graded',
  'Original',
  'Side by side',
  'Vertical split',
  'Horizontal split',
  'Wipe',
  'Version',
  'Reference',
  'Difference',
  'Matte',
  'Highlight',
  'Overlay',
  'Selected',
] as const
export const tools = [
  'Sample',
  'Neutral',
  'Curve',
  'Qualifier',
  'Add sample',
  'Subtract sample',
  'Skin',
  'Window',
  'Vignette',
  'Pan',
] as const
export type UI = {
  page: number
  index: number
  wheel: number
  channel: number
  sec: number
  win: number
  tool: (typeof tools)[number]
  size: number
  mode: (typeof views)[number]
  mask: View['mode']
  cut: number
  zoom: number
  pan: [number, number]
  clip: boolean
  selection: boolean
  reference: number
  version: number
  point?: [number, number]
  radius: number
  focused: boolean
  bypass: boolean
}
export type State = {
  tab: Tab
  g: Grade
  s: Correction
  u: UI
  image: ImageData
  out: ImageData
  stats: Stats
  after: Stats
  sample: V
  reference?: Reference
  refs: Reference[]
  lib: Library
  mask: Uint8ClampedArray
  ui: (v: Partial<UI>) => void
  edit: (fn: (s: Correction, g: Grade) => void) => void
  load: (g: Grade) => void
  guard: (fn: () => unknown) => Promise<void>
  message: (s: string) => void
  save: (list: Grade[]) => Promise<void>
  gallery: (r: Reference[]) => void
  buffer?: Curve
  copy: (c: Curve) => void
}
export function Num({
  name,
  v,
  on,
  min = -1,
  max = 1,
  step = 0.01,
  reset = 0,
  children,
}: {
  name: string
  v: number
  on: (n: number) => void
  min?: number
  max?: number
  step?: number
  reset?: number
  children?: ReactNode
}) {
  const label = useLabel()(name)
  const [draft, setDraft] = useState<string>()
  return (
    <div
      className="cg-num"
      onDoubleClick={(e) => {
        if ((e.target as HTMLInputElement).type !== 'number') on(clamp(reset, max, min))
      }}
    >
      {children}
      <span title={label}>{label}</span>
      <input
        type="range"
        value={v}
        aria-label={label}
        min={min}
        max={max}
        step={step}
        onChange={(e) => on(e.target.valueAsNumber)}
      />
      <input
        type="number"
        aria-label={label + ' #'}
        value={draft ?? +v.toFixed(5)}
        onBlur={() => setDraft(undefined)}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          setDraft(e.target.value)
          const n = e.target.valueAsNumber
          if (Number.isFinite(n)) on(clamp(step === 1 ? Math.round(n) : n, max, min))
        }}
      />
    </div>
  )
}
export function Select<T extends string>({
  name,
  v,
  list,
  on,
  labels,
}: {
  name: string
  v: T
  list: readonly T[]
  on: (s: T) => void
  labels?: string[]
}) {
  const tr = useLabel()
  return (
    <select
      aria-label={tr(name)}
      title={tr(name)}
      value={v}
      onChange={(e) => on(e.target.value as T)}
    >
      {list.map((p, i) => (
        <option value={p} key={p}>
          {labels?.[i] ?? tr(p)}
        </option>
      ))}
    </select>
  )
}
export function Flag({ name, v, on }: { name: string; v: boolean; on: (b: boolean) => void }) {
  const tr = useLabel()
  return (
    <label>
      <input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} />
      {tr(name)}
    </label>
  )
}
export function move<T>(a: T[], index: number, delta: number) {
  const next = Math.max(0, Math.min(a.length - 1, index + delta))
  a.splice(next, 0, a.splice(index, 1)[0]!)
  return next
}
