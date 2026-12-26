import { useState, type ReactNode } from 'react'
import { type Tab } from '../../stores/workspace'
import { type Draft } from '../../services/themes'
import { type Book, type Token, type Gradient, type Theme } from '../../core/chroma/theme/model'
import { type Property } from '../../core/chroma/theme/properties'
import { type Resolver, type Index } from '../../core/chroma/theme/graph'
import type { Color } from '../../core/chroma/math'
import { hex } from '../../core/chroma/text'
import { useT } from '../chroma/controls'
export const pages = [
  'Global Colors',
  'Color Variables',
  'Design Tokens',
  'Linked Colors',
  'Global Gradients',
  'Theme Manager',
  'Brand Themes',
  'Live Recolor',
  'Replace Colors',
  'Theme Preview',
  'Theme Export',
  'Color Usage',
]
const korean = [
  '글로벌 색상',
  '색상 변수',
  '디자인 토큰',
  '연결된 색상',
  '글로벌 그라디언트',
  '테마 관리자',
  '브랜드 테마',
  '실시간 재배색',
  '색상 교체',
  '테마 미리보기',
  '테마 내보내기',
  '색상 사용 현황',
]
export type State = {
  tab: Tab
  d: Draft
  b: Book
  r: Resolver
  idx: Index
  v: Token
  g?: Gradient
  theme?: Theme
  c: Color
  page: number
  items: Property[]
  checked: Property[]
  selected: string[]
  go: (i: number) => void
  focus: (id: string) => void
  gradient: (id: string) => void
  set: (b: Book, doc?: Draft['doc']) => void
  choose: (keys: string[]) => void
  select: (layers: string[]) => void
  pick: (c: Color, on: (v: Color) => void) => void
  guard: (fn: () => unknown) => Promise<void>
  draft: (v?: Draft) => void
  notice: (s: string) => void
  signal: AbortSignal
}
export function useLabel() {
  const t = useT()
  return (p: number) => t(pages[p]!, korean[p]!)
}
export function Ink({ c, on, title }: { c: Color; on?: (c: Color) => void; title?: string }) {
  const value = hex(c, c.a !== 1)
  const el = <i className="ts-chip" style={{ background: value }} title={value} />
  return on ? (
    <button title={title ?? value} aria-label={title ?? value} onClick={() => on(c)}>
      {el}
      {value}
    </button>
  ) : (
    el
  )
}
export function Field({
  name,
  value,
  on,
  max = 128,
}: {
  name: string
  value: string
  on: (v: string) => void
  max?: number
}) {
  return (
    <label>
      {name}
      <input maxLength={max} value={value} onChange={(e) => on(e.target.value)} />
    </label>
  )
}
export function Range({
  name,
  value,
  on,
  min = 0,
  max = 1,
  step = 0.01,
}: {
  name: string
  value: number
  on: (n: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <label>
      {name}
      <input
        aria-label={name}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => on(e.target.valueAsNumber)}
      />
      <output>{+value.toFixed(3)}</output>
    </label>
  )
}
export function List<T extends string>({
  name,
  value,
  on,
  items,
  labels,
}: {
  name: string
  value: T
  on: (s: T) => void
  items: readonly T[]
  labels?: string[]
}) {
  return (
    <label>
      {name}
      <select
        aria-label={name || labels?.[0] || 'Options'}
        value={value}
        onChange={(e) => on(e.target.value as T)}
      >
        {items.map((p, i) => (
          <option key={p} value={p}>
            {labels?.[i] ?? p}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Check({
  name,
  value,
  on,
}: {
  name: string
  value: boolean
  on: (v: boolean) => void
}) {
  return (
    <label>
      <input type="checkbox" checked={value} onChange={(e) => on(e.target.checked)} />
      {name}
    </label>
  )
}
export function Windowed<T>({
  items,
  row,
  height = 228,
}: {
  items: T[]
  row: (v: T) => ReactNode
  height?: number
}) {
  const [y, scroll] = useState(0)
  const start = Math.max(0, Math.min(Math.floor(y / 32) - 2, items.length - 1))
  return (
    <div
      className="ts-scroll"
      style={{ maxHeight: height }}
      onScroll={(e) => scroll(e.currentTarget.scrollTop)}
    >
      <div style={{ height: 32 * items.length, position: 'relative' }}>
        {items.slice(start, start + Math.ceil(height / 32) + 4).map((v, i) => (
          <div
            key={start + i}
            style={{ position: 'absolute', top: (start + i) * 32, left: 0, right: 0, height: 32 }}
          >
            {row(v)}
          </div>
        ))}
      </div>
    </div>
  )
}
export function TokenList({
  x,
  value,
  on,
  none,
  exclude,
}: {
  x: State
  value: string
  on: (id: string) => void
  none?: string
  exclude?: string
}) {
  const t = useT(),
    [q, search] = useState('')
  const tokens = x.b.tokens
    .filter(
      (p) => p.id !== exclude && (p.id === value || p.name.toLowerCase().includes(q.toLowerCase())),
    )
    .slice(0, 300)
  const v = x.r.tokens.get(value)
  if (v && !tokens.includes(v)) tokens.unshift(v)
  return (
    <>
      {x.b.tokens.length > 300 && (
        <Field name={t('Filter tokens', '토큰 필터')} value={q} on={search} />
      )}
      <List
        name={t('Token reference', '토큰 참조')}
        value={value}
        items={['', ...tokens.map((p) => p.id)]}
        labels={[none ?? '—', ...tokens.map((p) => p.name)]}
        on={on}
      />
    </>
  )
}
