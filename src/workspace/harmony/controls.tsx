import { useState } from 'react'
import { type Harmony } from '../../core/chroma/harmony/model'
import type { Step } from '../../core/chroma/harmony/history'
import { useT } from '../chroma/controls'
import { hex } from '../../core/chroma/text'
import { output, ratios } from '../../core/chroma/harmony/rules'
import { simulate, type Vision } from '../../core/chroma/harmony/analysis'
export type Edit = { s: Harmony; send: (v: Step) => void; notice: (v: string) => void }
const names: Record<string, string> = {
  complementary: '보색',
  analogous: '유사색',
  triadic: '삼각 배색',
  tetradic: '직사각형 배색',
  square: '정사각형 배색',
  split: '분할 보색',
  double: '이중 보색',
  mono: '단색 배색',
  tints: '흰색 혼합',
  shades: '검은색 혼합',
  tones: '회색 혼합',
  compound: '복합 배색',
  custom: '사용자 지정',
  primary: '주색',
  secondary: '보조색',
  accent: '강조색',
  background: '배경색',
  surface: '표면',
  text: '텍스트',
  border: '테두리',
  highlight: '밝은 영역',
  shadow: '그림자',
  success: '성공',
  warning: '경고',
  error: '오류',
  health: '체력',
  energy: '에너지',
  skin: '피부',
  full: '전체',
  hue: '색조',
  chroma: '크로마',
  light: '명도',
  alpha: '알파',
  position: '위치',
  linked: '연결된 색상',
  independent: '독립 편집',
  group: '그룹 연결',
  strip: '색상 띠',
  blocks: '색상 블록',
  brand: '브랜드',
  logo: '로고',
  website: '웹사이트',
  mobile: '모바일',
  hud: '게임 HUD',
  armor: '캐릭터 장비',
  exterior: '건축 외장',
  interior: '인테리어',
  package: '제품 포장',
  poster: '영화 포스터',
  normal: '일반 시각',
  protan: '적색맹',
  deutan: '녹색맹',
  tritan: '청색맹',
  gray: '회색조',
  muted: '저채도',
  balanced: '균형',
  brightness: '밝기',
  saturation: '채도',
  perceptual: '지각 명도',
  clip: '잘라내기',
  reduce: '크로마 축소',
  preserve: '색조 보존',
  foreground: '전경색',
  both: '양쪽',
  vibrant: '선명',
  soft: '부드러움',
  pastel: '파스텔',
  dark: '어두움',
  'high contrast': '고대비',
  warm: '따뜻함',
  cool: '차가움',
  cinematic: '시네마틱',
  standard: '기본',
  floating: '플로팅',
  compact: '소형',
  expanded: '확장',
  rules: '규칙',
  presets: '프리셋',
  recent: '최근',
  edit: '편집',
  analyze: '분석',
  generate: '생성',
  recolor: '색상 변경',
  export: '출력',
  favorites: '즐겨찾기',
  all: '전체',
  Nature: '자연',
  Architecture: '건축',
  'Game Design': '게임 디자인',
  'Product and Brand': '제품과 브랜드',
  Cinematic: '영화',
  Custom: '사용자 지정',
  linear: '선형 RGB',
}
const english: Record<string, string> = {
  split: 'Split Complementary',
  double: 'Double Complementary',
  mono: 'Monochromatic',
  hud: 'Game HUD',
  armor: 'Character Equipment',
  exterior: 'Architecture Exterior',
  interior: 'Interior Design',
  package: 'Product Package',
  poster: 'Movie Poster',
  protan: 'Protanopia',
  deutan: 'Deuteranopia',
  tritan: 'Tritanopia',
  gray: 'Grayscale',
  muted: 'Reduced Saturation',
  light: 'Lightness',
  linear: 'Linear RGB',
  rgb: 'sRGB',
  lab: 'Lab',
  oklab: 'OKLab',
  logo: 'Logo Preview',
  website: 'Website Layout',
  mobile: 'Mobile Interface',
  brand: 'Brand Identity',
  strip: 'Color Strip',
  blocks: 'Color Blocks',
}
export function useNames() {
  const t = useT()
  return (v: string) => t(english[v] ?? v.charAt(0).toUpperCase() + v.slice(1), names[v] ?? '')
}
export function toggle<T>(values: T[], v: T) {
  return values.includes(v) ? values.filter((a) => a !== v) : [...values, v]
}
export function Tabs<T extends string>({
  items,
  value,
  on,
}: {
  items: readonly T[]
  value: T
  on: (v: T) => void
}) {
  const name = useNames()
  return (
    <div className="hm-tabs">
      {items.map((x) => (
        <button key={x} aria-pressed={x === value} onClick={() => on(x)}>
          {name(x)}
        </button>
      ))}
    </div>
  )
}
export function Field({
  label,
  value,
  on,
  max = 64,
}: {
  label: string
  value: string
  on: (v: string) => void
  max?: number
}) {
  const [draft, set] = useState<string>()
  return (
    <input
      aria-label={label}
      maxLength={max}
      value={draft ?? value}
      onChange={(e) => set(e.target.value)}
      onBlur={() => {
        if (draft?.trim() && draft.trim() !== value) on(draft.trim())
        set(undefined)
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          set(undefined)
        }
      }}
    />
  )
}
export function Slider({
  send,
  label,
  n,
  on,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
}: Pick<Edit, 'send'> & {
  label: string
  n: number
  on: (v: number) => void
  min?: number
  max?: number
  step?: number
  disabled?: boolean
}) {
  const [draft, set] = useState<string>()
  return (
    <div className="hm-num">
      <span>{label}</span>
      <input
        disabled={disabled}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={n}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          send('begin')
        }}
        onPointerUp={() => send('end')}
        onPointerCancel={() => send('cancel')}
        onLostPointerCapture={() => send('end')}
        onChange={(e) => on(e.target.valueAsNumber)}
      />
      <input
        type="number"
        disabled={disabled}
        aria-label={label + ' #'}
        min={min}
        max={max}
        step={step}
        value={draft ?? +n.toFixed(4)}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            set(undefined)
          }
        }}
        onBlur={() => {
          if (draft && +draft >= min && +draft <= max) on(+draft)
          set(undefined)
        }}
      />
    </div>
  )
}
export function Strip({
  s,
  vision = 'normal',
  equal = false,
  on,
}: {
  s: Harmony
  vision?: Vision
  equal?: boolean
  on?: (id: string) => void
}) {
  const w = ratios(s.colors.map((c) => (equal ? 1 : c.weight)))
  return (
    <div className="hm-strip">
      {s.colors.map((c, i) => {
        const bg = hex(simulate(output(s, c), vision), true)
        return on ? (
          <button
            key={c.id}
            aria-label={c.name + ' ' + bg}
            title={c.name + ' · ' + bg}
            style={{ backgroundColor: bg, flex: w[i] }}
            onClick={() => on(c.id)}
          >
            {!equal && w[i]! >= 9 ? <span>{+w[i]!.toFixed(1)}%</span> : null}
          </button>
        ) : (
          <i key={c.id} style={{ backgroundColor: bg, flex: w[i] }} />
        )
      })}
    </div>
  )
}
