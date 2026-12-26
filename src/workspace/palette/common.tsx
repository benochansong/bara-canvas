import { useState, type ReactNode } from 'react'
import { useT } from '../chroma/controls'
import { hex } from '../../core/chroma/text'
import { mapped, type Color } from '../../core/chroma/math'
import { type Palette, type Scope, type Swatch, visible } from '../../core/chroma/palette/model'
import type { Row } from '../../core/chroma/palette/search'
import { type Data } from '../../core/chroma/palette/storage'
export const nav = [
  'All Colors',
  'Favorites',
  'Recent Colors',
  'My Palettes',
  'Project Colors',
  'Brand Libraries',
  'Built-in Collections',
  'Imported Palettes',
  'Trash',
] as const
export const panes = ['Inspector', 'Palette', 'Groups', 'Preview', 'Duplicates', 'Export'] as const
export type Mode = (typeof nav)[number]
export type Props = {
  p: Palette
  list: Swatch[]
  selected: Swatch[]
  row?: Row
  user: Data
  all: Palette[]
  group: string | null
  setGroup: (id: string | null) => void
  select: (ids: string[]) => void
  open: (p: Palette) => void
  setPane: (x: (typeof panes)[number]) => void
  write: (p: Palette, show?: boolean) => void
  commit: (list: Palette[], scope: Scope, permanent?: boolean) => void
  run: (fn: () => void | Promise<unknown>) => void
  notify: (message: string) => void
  edit: (c?: Swatch) => void
  drop: (e: React.DragEvent, to: Palette, group: string | null, before?: string) => void
}
const labels: Record<string, string> = {
  'All Colors': '모든 색상',
  Favorites: '즐겨찾기',
  'Recent Colors': '최근 사용 색상',
  'My Palettes': '내 팔레트',
  'Project Colors': '프로젝트 색상',
  'Brand Libraries': '브랜드 색상',
  'Built-in Collections': '기본 컬렉션',
  'Imported Palettes': '가져온 팔레트',
  Trash: '휴지통',
  Inspector: '색상 정보',
  Palette: '팔레트',
  Groups: '그룹',
  Preview: '미리보기',
  Duplicates: '중복',
  Export: '내보내기',
  Import: '가져오기',
  Name: '이름',
  Created: '생성일',
  Manual: '사용자 순서',
  Recent: '최근 사용',
  Frequency: '사용 빈도',
  Hue: '색조',
  Chroma: '크로마',
  Lightness: '명도',
  Brightness: '밝기',
  Alpha: '투명도',
  Space: '색상 공간',
  Role: '역할',
  Distance: '거리',
  Favorite: '즐겨찾기',
  Lock: '잠금',
  Compact: '초소형',
  Small: '소형',
  Medium: '중형',
  Large: '대형',
  List: '상세 목록',
  Strip: '색상 띠',
  Cards: '팔레트 카드',
  user: '사용자',
  project: '프로젝트',
  builtin: '기본 제공',
  Red: '빨강',
  Orange: '주황',
  Yellow: '노랑',
  Green: '초록',
  Cyan: '청록',
  Blue: '파랑',
  Purple: '보라',
  Magenta: '자홍',
  Brown: '갈색',
  White: '하양',
  Gray: '회색',
  Black: '검정',
  Exact: '동일 값',
  Display: '동일 출력',
  Similar: '유사',
  Auto: '자동',
  All: '전체',
  Root: '최상위',
  Selection: '선택',
  Group: '그룹',
  Minimal: '간결',
  Professional: '전문가',
  Horizontal: '가로',
  Vertical: '세로',
  Grid: '격자',
  'Brand Guide': '브랜드 가이드',
  'Color Strip': '색상 띠',
  'Material Board': '소재 보드',
  Custom: '사용자 지정',
  light: '밝은 테마',
  dark: '어두운 테마',
  both: '공통',
  read: '라이브러리를 읽을 수 없습니다',
  recovered: '이전 저장본에서 복원했습니다',
  save: '저장 실패. 변경을 취소했습니다',
  quota: '저장 공간 부족',
  conflict: '다른 편집이 먼저 저장됐습니다. 다시 여세요',
  locked: '잠금 또는 지원하지 않는 대상입니다',
  cycle: '하위 그룹 또는 잠긴 그룹으로 이동할 수 없습니다',
  invalid: '입력 형식, 중복 ID 또는 크기를 확인하세요',
  empty: '색상을 선택하세요',
  confirm: '범위를 확인하고 삭제하세요',
  ready: '저장됨',
  saving: '저장 중',
  scope: '같은 저장 범위에서 작업하세요',
  limit: '2~16개 색상을 선택하세요',
}
const errors: Record<string, string> = {
  read: 'Cannot open the library',
  recovered: 'Recovered the previous save',
  save: 'Save failed. No changes committed.',
  quota: 'Storage quota exceeded',
  conflict: 'Another edit was saved. Reload to continue.',
  locked: 'Locked or unsupported target',
  cycle: 'Invalid destination or group cycle',
  invalid: 'Check data, duplicate IDs or size',
  empty: 'Select at least one swatch',
  scope: 'Use a single storage scope',
  ready: 'Saved',
  saving: 'Saving…',
  limit: 'Choose 2–16 colors',
}
export function useLabel() {
  const t = useT()
  return (x: string) => t(errors[x] ?? x, labels[x] ?? '')
}
export function Line({
  label,
  value,
  on,
  long = false,
}: {
  label: string
  value: string
  on: (v: string) => void
  long?: boolean
}) {
  const [draft, set] = useState<string>()
  const props = {
    'aria-label': label,
    value: draft ?? value,
    maxLength: long ? 2048 : 128,
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => set(e.target.value),
    onBlur: () => {
      if (draft !== undefined && value !== draft) on(draft.trim())
      set(undefined)
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.nativeEvent.isComposing) return
      if (e.key === 'Enter' && !long) e.currentTarget.blur()
      if (e.key === 'Escape') {
        e.preventDefault()
        set(undefined)
      }
    },
  }
  return (
    <label>
      {label}
      {long ? <textarea {...props} /> : <input {...props} />}
    </label>
  )
}
export const code = (c: Color) => hex(mapped(c), c.a !== 1)
export function Ribbon({ p }: { p: Palette }) {
  const colors = p.thumbnail.length
    ? p.thumbnail
    : visible(p)
        .slice(0, 8)
        .map((c) => c.color)
  return (
    <div className="pl-ribbon">
      {colors.map((v, i) => (
        <i key={i} style={{ background: code(v) }} />
      ))}
    </div>
  )
}
export function Check({
  children,
  on,
  value,
}: {
  children: ReactNode
  on: (b: boolean) => void
  value: boolean
}) {
  return (
    <label>
      <input type="checkbox" checked={value} onChange={(e) => on(e.target.checked)} />
      {children}
    </label>
  )
}
export function target(e: React.DragEvent, allowed: boolean, copy: boolean) {
  if (!allowed) {
    e.dataTransfer.dropEffect = 'none'
    return
  }
  e.preventDefault()
  e.dataTransfer.dropEffect = copy ? 'copy' : 'move'
}
