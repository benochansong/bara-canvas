import { useT } from '../chroma/controls'
const ko: Record<string, string> = {
  Waveform: '웨이브폼',
  'RGB Parade': 'RGB 퍼레이드',
  Vectorscope: '벡터스코프',
  Histogram: '히스토그램',
  CIE: '색도도',
  Exposure: '노출 모니터',
  'RGB Wave': 'RGB 중첩',
  YCbCr: 'Y′CbCr 퍼레이드',
  Alpha: '알파',
  Chroma: '색차 크기',
  Gamut: '색역 스코프',
  Clipping: '클리핑 모니터',
  Balance: '색상 균형',
  Saturation: '채도 분석',
  Signal: '신호',
  Magnitude: '색차 크기',
  Lightness: '명도',
  Hue: '색상각',
  Draft: '초안',
  Balanced: '균형',
  High: '정밀',
  Full: '전체',
  Weighted: '가중치',
  Visible: '투명 제외',
  All: '모두',
  Custom: '사용자 지정',
  None: '끄기',
  False: '노출 색상 표시',
  Zebra: '제브라 패턴',
  Shadow: '암부',
  Highlight: '명부',
  Single: '단일 채널',
  Skin: '피부색 참고',
  Neutral: '중립',
  Zone: '구간',
  Range: '선택 범위',
  Final: '최종 합성',
  Source: '조정·효과 전',
  Before: '조정 전',
  After: '조정 후',
  PreGrade: '색보정 전',
  PostGrade: '색보정 후',
  PreLUT: 'LUT 전',
  PostLUT: 'LUT 후',
  Composite: '표시 레이어 합성',
  Layer: '레이어',
  Layers: '선택한 레이어',
  Selection: '선택 영역',
  Mask: '레이어 마스크',
  Pattern: '테스트 패턴',
  External: '참고 이미지',
  Side: '나란히',
  Split: '분할',
  Over: '중첩',
  Difference: '차이',
  Log: '로그',
  Linear: '선형',
  Root: '제곱근',
  Max: '최대',
  Fixed: '고정',
  Bar: '막대',
  Fill: '채움',
  Line: '선',
  Overlay: '중첩',
  Stack: '누적 막대',
  CDF: '누적 분포',
  Color: '컬러',
  Green: '녹색',
  White: '흰색',
  Heat: '열지도',
  Cyan: '청록색',
  Above: '이상',
  Below: '이하',
  Between: '구간',
  Around: '허용폭',
  Off: '끄기',
  Bottom: '아래',
  Top: '위',
  Right: '오른쪽',
  Rectangle: '직사각형',
  Ellipse: '타원',
  Polygon: '다각형',
  Profile: '가로선',
  Black: '검정',
  Gray: '중성 회색',
  Ramp: '회색 램프',
  Steps: '회색 계단',
  Red: '빨강',
  Blue: '파랑',
  Clip: '클리핑',
  Boundary: '색역 경계',
  Contrast: '대비',
  Product: '제품',
  Landscape: '풍경',
  Cinematic: '시네마틱',
  Professional: '전문가용',
  Game: '게임',
  Compare: '비교',
  replace: '교체',
  add: '더하기',
  subtract: '빼기',
  intersect: '교차',
  save: '선택 저장',
  mask: '마스크 생성',
  Dark: '그림자',
  Mid: '중간톤',
  Bright: '밝은 영역',
  Near: '경계 근처',
  RangeError: '범위 밖',
  Negative: '음수',
  Chromaticity: '색도 초과',
  Luminance: '휘도 초과',
  Low: '낮음',
  Saturated: '고채도',
  Empty: '빈 영역',
  Sampled: '표본',
  Channels: '채널',
  Settings: '설정',
  Warnings: '경고',
  Inspect: '검사',
  Report: '보고서',
  Library: '라이브러리',
}
const en: Record<string, string> = {
  False: 'False Color',
  YCbCr: 'Y′CbCr Parade',
  CIE: 'CIE Diagram',
  PreGrade: 'Before Grade',
  PostGrade: 'After Grade',
  PreLUT: 'Before LUT',
  PostLUT: 'After LUT',
  Source: 'Pre-effects',
  Before: 'Before adjustment',
  After: 'After adjustment',
  External: 'Reference',
  Layers: 'Selected layers',
  All: 'All',
  mask: 'Create mask',
  save: 'Save selection',
  Skin: 'Skin reference',
  Y: 'Linear Y',
  Above: 'Above',
  Around: 'Target ±',
}
export const useLabel = () => {
  const t = useT()
  return (v: string) => t(en[v] ?? v, ko[v] ?? v)
}
export function Select<T extends string>({
  label,
  list,
  v,
  on,
  hide = false,
}: {
  label: string
  list: readonly T[]
  v: T
  on: (a: T) => void
  hide?: boolean
}) {
  const tr = useLabel()
  const item = (
    <select aria-label={label} value={v} onChange={(e) => on(e.target.value as T)}>
      {list.map((s) => (
        <option key={s} value={s}>
          {tr(s)}
        </option>
      ))}
    </select>
  )
  return hide ? (
    item
  ) : (
    <label>
      {label}
      {item}
    </label>
  )
}
export function Num({
  label,
  v,
  on,
  min = 0,
  max = 1,
  step = 0.01,
}: {
  label: string
  v: number
  on: (a: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        aria-label={label}
        key={v}
        defaultValue={+v.toFixed(5)}
        onBlur={(e) => {
          const x = e.currentTarget.valueAsNumber
          if (isFinite(x) && x >= min && x <= max) on(step === 1 ? Math.round(x) : x)
          else e.currentTarget.value = String(v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
export function Flag({ label, v, on }: { label: string; v: boolean; on: (a: boolean) => void }) {
  return (
    <label>
      {label}
      <input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} />
    </label>
  )
}
export function Color({ label, v, on }: { label: string; v: string; on: (a: string) => void }) {
  return (
    <label>
      {label}
      <input type="color" value={v} onChange={(e) => on(e.target.value)} />
    </label>
  )
}
