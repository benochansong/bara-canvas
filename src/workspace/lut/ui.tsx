import { useState } from 'react'
import { type V } from '../../core/chroma/math'
import { type Table, type Step, type Stack, stack, generate } from '../../core/chroma/lut/model'
import { type Tab } from '../../stores/workspace'
import { type Library } from '../../core/chroma/lut/library'
import { type Grade } from '../../core/chroma/grade/model'
import { useT } from '../chroma/controls'
import { Num } from '../grade/ui'
export const tabs = [
  'Inspector',
  'Creator',
  'Editor',
  'Cube',
  'Mixer',
  'Comparison',
  'Validation',
  'Files',
] as const
export type Page = (typeof tabs)[number]
export type Choice = {
  id: string
  name: string
  category: string
  value: () => Stack
  user?: boolean
  deleted?: boolean
  folder?: string
  keywords?: string
}
export type X = {
  tab: Tab
  value: Stack
  step: Step
  t: Table
  idx: number
  pick: (i: number) => void
  load: (s: Stack) => void
  set: (s: Stack) => void
  replace: (l: Table) => void
  update: (p: Partial<Step>) => void
  page: Page
  go: (p: Page) => void
  lib: Library
  save: (part: Partial<Library>) => Promise<void>
  list: Choice[]
  checks: Choice[]
  choose: (ids: string[]) => void
  guard: (fn: () => unknown) => Promise<void>
  msg: (s: string) => void
  image: ImageData
  refImage?: ImageData
  reference: (i: ImageData) => void
  grade?: Grade
  grades: Grade[]
  setGrade: (g: Grade) => void
  point: number
  select: (p: number) => void
  sample: V
  mode: string
  view: (m: string) => void
  backend: string
  cut: number
  split: (n: number) => void
}
export const titles: Record<string, string> = {
  Inspector: 'LUT 검사기',
  Creator: 'LUT 제작기',
  Editor: 'LUT 편집기',
  Cube: '색상 큐브',
  Mixer: 'LUT 혼합',
  Comparison: 'LUT 비교',
  Validation: 'LUT 검증',
  Files: '가져오기 / 내보내기',
  Original: '원본',
  Preview: '미리보기',
  Vertical: '세로 분할',
  Horizontal: '가로 분할',
  Wipe: '와이프',
  Difference: '차이',
  Reference: '참고 이미지',
  Strength: '강도 비교',
  'Side by side': '나란히',
  Input: '입력',
  Output: '출력',
  Nearest: '최근접',
  Linear: '선형',
  Trilinear: '삼선형 보간',
  Tetrahedral: '사면체 보간',
  Monotone: '단조 3차',
  Normal: '일반',
  Clamp: '범위로 제한',
  Bypass: '효과 일시 해제',
  Warn: '경고',
  Extrapolate: '외삽',
  Luminance: '명도',
  Shadows: '어두운 영역',
  Highlights: '밝은 영역',
  Midtones: '중간톤',
  Color: '색상',
  All: '전체',
  Favorites: '즐겨찾기',
  Recent: '최근 사용',
  Project: '프로젝트',
  Imported: '가져온 항목',
  Trash: '휴지통',
  Creative: '창작용 LUT',
  Technical: '기술 변환 LUT',
  Library: '라이브러리',
  Document: '문서',
  Layer: '레이어',
  Selection: '선택 영역',
  Chart: '색상 차트',
  Gray: '흑백',
  Test: '테스트 이미지',
  Slice: '단면 보기',
  Points: '점 구름',
  Surface: '표면',
  Wireframe: '와이어프레임',
  Displacement: '변위',
  Clipping: '클리핑',
  Hue: '색상각',
  Lightness: '명도',
  Chroma: '색도',
  Log: '로그',
  Curve: '곡선',
  Red: '빨강',
  Green: '녹색',
  Blue: '파랑',
}
export function Select<T extends string>({
  label,
  v,
  list,
  on,
}: {
  label: string
  v: T
  list: readonly T[]
  on: (k: T) => void
}) {
  const tr = useT()
  return (
    <select aria-label={label} title={label} value={v} onChange={(e) => on(e.target.value as T)}>
      {list.map((k) => (
        <option key={k} value={k}>
          {tr(k, titles[k] ?? k)}
        </option>
      ))}
    </select>
  )
}
export function Triple({
  name,
  v,
  on,
  min = -8,
  max = 8,
}: {
  name: string
  v: V
  on: (v: V) => void
  min?: number
  max?: number
}) {
  const [draft, write] = useState<{ i: number; value: string }>()
  return (
    <div className="cg-row">
      <span>{name}</span>
      {v.map((q, i) => (
        <input
          key={i}
          type="number"
          aria-label={name + ' ' + 'RGB'[i]}
          value={draft?.i === i ? draft.value : +q.toFixed(6)}
          onBlur={() => write(undefined)}
          step=".01"
          min={min}
          max={max}
          onChange={(e) => {
            write({ i, value: e.target.value })
            const value = e.target.valueAsNumber
            if (value >= min && value <= max) {
              const u: V = [...v]
              u[i] = value
              on(u)
            }
          }}
        />
      ))}
    </div>
  )
}
export function Rate({ x }: { x: X }) {
  const tr = useT()
  return (
    <Num
      name={tr('Intensity', 'LUT 적용 강도')}
      v={x.step.intensity * 100}
      min={0}
      max={100}
      step={1}
      reset={100}
      on={(v) => x.update({ intensity: v / 100 })}
    />
  )
}
export function saveAs(name: string, bytes: Uint8Array | string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)]),
  )
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export const initial = () => stack(generate('Identity', 33))
export function chart(mode: string) {
  const a = new ImageData(480, 320)
  for (let y = 0; y < a.height; y++)
    for (let x = 0; x < a.width; x++) {
      const r = x / 479,
        g = y / 319,
        b = 0.5 + 0.5 * Math.cos((x + y) * 0.016),
        k = Math.floor(y / 40) * 12 + Math.floor(x / 40)
      const v =
        mode === 'Gray'
          ? [r, r, r]
          : mode === 'Chart'
            ? [(k % 6) / 5, (Math.floor(k / 6) % 4) / 3, Math.floor(k / 24) / 3]
            : [r, g, b]
      a.data.set([...v.map((x) => x * 255), 255], 4 * (y * 480 + x))
    }
  return a
}
export const id = (s: Stack) => s.stack[0]!.table
export const rgb = (v: V) => v.map((k) => Math.round(k * 1000) / 1000).join(' · ')
