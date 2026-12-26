import { it, expect } from 'vitest'
import { fromHex, hex } from '../core/chroma/text'
import { color, read } from '../core/chroma/math'
import { ratio } from '../core/chroma/harmony/analysis'
import { createHarmony, patch } from '../core/chroma/harmony/rules'
import {
  swatch,
  palette,
  copyItems,
  copyPalette,
  folder,
  visible,
  revise,
  paletteSchema,
  projectSchema,
  bookSchema,
} from '../core/chroma/palette/model'
import {
  insert,
  modify,
  place,
  mergeSwatches,
  deleteGroup,
  cloneGroup,
  groupEdit,
  mergePalettes,
  split,
  purge,
} from '../core/chroma/palette/commands'
import { defaults, empty, advance, start, migrate } from '../core/chroma/palette/storage'
import {
  index,
  filter,
  basic,
  difference,
  duplicates,
  classify,
  sort,
} from '../core/chroma/palette/search'
import { backup, loadFile, native, output, names } from '../core/chroma/palette/files'
import { encodeASE } from '../core/chroma/palette/ase'
import { card, options, designs } from '../core/chroma/palette/card'
import { fromHarmony, harmonyOf } from '../core/chroma/palette/bridge'
import { collections } from '../core/chroma/palette/collections'
import { library, remember } from '../stores/chroma'
import { useLocale, setLanguage } from '../i18n'
import { paint } from '../workspace/harmony/Scenes'
import { createDocument } from '../core/document/model'
const a = swatch(fromHex('#00a8ff'), 'Sky Blue', 'Primary'),
  b = swatch(fromHex('#ff8000'), 'Orange', 'Accent'),
  black = fromHex('#000')
const p = palette('Studio', 'user', [a, b]),
  ids = [a.id, b.id],
  d = empty([p]),
  t = start(d),
  edited = advance(t, empty([])),
  g = folder('Folder'),
  child = folder('Child', g.id),
  grouped = modify({ ...p, groups: [g, child] }, [a.id], { groupId: child.id })
const rows = index([p]),
  query = (q: string) => filter(rows, { ...basic, q })
const load = (ext: string, v: string | Uint8Array) =>
  loadFile('test.' + ext, typeof v === 'string' ? new TextEncoder().encode(v) : v)
const round = (ext: string) => load(ext, output(p, ext as 'CSS')).items[0]!
const h = createHarmony()
const wide = palette('Wide', 'user', [
  swatch(color([1.03244534, -0.12545, 0.438953287635432], 0.173538752)),
])
it('01. 팔레트 생성', () => {
  expect(paletteSchema.parse(p).swatches).toHaveLength(2)
})
it('02. 팔레트 이름 변경', () => {
  expect(revise(p, { name: 'New' }).id).toBe(p.id)
})
it('03. 팔레트 복제', () => {
  const x = copyPalette(p, 'user')
  expect(x.id).not.toBe(p.id)
  expect(x.swatches[0]!.id).not.toBe(a.id)
})
it('04. 팔레트 삭제', () => {
  expect(index([revise(p, { deleted: 1 })])).toHaveLength(0)
})
it('05. 팔레트 복구', () => {
  expect(index([revise({ ...p, deleted: 1 }, { deleted: undefined })])).toHaveLength(2)
})
it('06. 색상 추가', () => {
  expect(insert(p, copyItems([a])).swatches).toHaveLength(3)
})
it('07. 색상 편집', () => {
  expect(modify(p, [a.id], { color: black }).swatches[0]!.color).toEqual(black)
})
it('08. 색상 삭제', () => {
  expect(purge(modify(p, [a.id], { deleted: 1 })).swatches).toHaveLength(1)
})
it('09. 다중 선택', () => {
  expect(modify(p, ids, { favorite: true }).swatches.every((c) => c.favorite)).toBe(true)
})
it('10. 그룹 생성', () => {
  expect(cloneGroup(grouped, g.id).groups).toHaveLength(4)
})
it('11. 그룹 이동', () => {
  expect(groupEdit(grouped, child.id, { parent: null }).groups[1]!.parent).toBeNull()
})
it('12. 그룹 순환 방지', () => {
  expect(() => groupEdit(grouped, g.id, { parent: child.id })).toThrow('cycle')
})
it('13. 즐겨찾기 저장', () => {
  expect(migrate({ ...d, stars: [a.id] }).stars).toEqual([a.id])
})
it('14. 최근 색상 기록', () => {
  remember(a.color)
  remember(a.color)
  expect(library().history[0]!.color).toEqual(a.color)
})
it('15. 브랜드 라이브러리 생성', () => {
  expect(collections.filter((p) => p.brand)).toHaveLength(3)
})
it('16. 프로젝트 색상 저장', () => {
  expect(projectSchema.parse([copyPalette(p, 'project')])[0]!.scope).toBe('project')
})
it('17. 검색', () => {
  expect(query(' SKY Blue ')).toHaveLength(1)
})
it('18. 한국어 검색', () => {
  expect(query('따뜻한 색')).toHaveLength(1)
})
it('19. HEX 검색', () => {
  for (const q of ['#00a8ff', '00A8FF', 'rgb(255, 128, 0)']) expect(query(q)).toHaveLength(1)
})
it('20. 유사 색상 검색', () => {
  expect(difference(a.color, a.color, '00')).toBe(0)
})
it('21. Delta E 계산 검증', () => {
  expect(
    difference(read('lab', [50, 2.6772, -79.7751]), read('lab', [50, 0, -82.7485]), '00'),
  ).toBeCloseTo(2.0425, 4)
})
it('22. 색상 자동 분류', () => {
  expect(classify(black).family).toBe('Black')
  expect(classify(fromHex('#888')).family).toBe('Gray')
})
it('23. 색상 정렬', () => {
  expect(sort(rows, { ...defaults, sort: 'Name' })[0]!.c.id).toBe(b.id)
})
it('24. 복합 필터', () => {
  expect(filter(rows, { ...basic, role: 'primary', scope: 'user', minA: 0.5 })).toHaveLength(1)
})
it('25. Drag and Drop', () => {
  expect(place(p, [b.id], a.id).swatches[0]!.id).toBe(b.id)
})
it('26. Color Picker 연동', () => {
  expect(modify(p, [a.id], { color: h.colors[0]!.color }).swatches[0]!.color).toEqual(
    h.colors[0]!.color,
  )
})
it('27. Color Harmony 연동', () => {
  const v = patch(h, h.base, { locks: ['full'], weight: 37 })
  expect(harmonyOf(fromHarmony(v)).colors[0]!).toMatchObject({ weight: 37, locks: ['full'] })
})
it('28. 미리보기 갱신', () => {
  expect(paint(harmonyOf(p), 'normal').p).toBe('#00A8FFFF')
})
it('29. 대비율 계산', () => {
  expect(ratio(black, fromHex('#fff'))).toBe(21)
})
it('30. 중복 색상 검사', () => {
  expect(duplicates([a, ...copyItems([a])], a)[0]!.matches).toContain('Exact')
})
it('31. JSON 가져오기', () => {
  expect(round('JSON').swatches[1]!.color).toEqual(b.color)
})
it('32. CSS 가져오기', () => {
  expect(round('CSS').swatches[0]!.color).toEqual(a.color)
})
it('33. GPL 가져오기', () => {
  expect(round('GPL').swatches[0]!.name).toBe(a.name)
})
it('34. ASE 지원 범위 검증', () => {
  expect(load('ase', encodeASE(grouped)).items[0]!.groups).toHaveLength(2)
})
it('35. 손상된 파일 처리', () => {
  expect(() => load('ase', encodeASE(p).slice(0, -3))).toThrow()
  expect(() => load('gpl', 'GIMP Palette\n400 22 0')).toThrow()
})
it('36. .bpalette 저장 및 불러오기', () => {
  expect(load('bpalette', native(grouped)).items[0]).toEqual(grouped)
})
it('37. .bcolorlib 저장 및 불러오기', () => {
  expect(load('bcolorlib', native([p, wide])).items).toEqual([p, wide])
})
it('38. PNG 출력', () => {
  expect(card(p, options)).toContain('width="1920" height="1080"')
})
it('39. SVG 출력', () => {
  for (const design of designs) expect(card(p, { ...options, design })).toContain('#00A8FF')
})
it('40. CSS 코드 출력', () => {
  expect(output(p, 'CSS')).toContain('--color_sky_blue: #00A8FF')
})
it('41. 고정밀 색상 보존', () => {
  expect(load('bpalette', native(wide)).items[0]!.swatches[0]!.color).toEqual(
    wide.swatches[0]!.color,
  )
})
it('42. 투명도 보존', () => {
  expect(load('bpalette', native(wide)).items[0]!.swatches[0]!.color.a).toBe(0.173538752)
})
it('43. Undo', () => {
  expect(advance(edited, 'undo').now.user).toEqual([p])
})
it('44. Redo', () => {
  expect(advance(advance(edited, 'undo'), 'redo').now.user).toEqual([])
})
it('45. 자동 저장', () => {
  expect(migrate({ version: 0, user: [p] }).user[0]).toEqual(p)
})
it('46. 프로그램 재실행 후 저장 상태', () => {
  expect(load('bcolorlib', backup(d)).restore).toEqual(d)
})
it('47. 이전 버전 프로젝트 호환', () => {
  expect(
    createDocument({ name: 'old', width: 10, height: 10, background: 'white', color: '' }).palettes,
  ).toBeUndefined()
})
it('48. 사용자 라이브러리와 문서 History 분리', () => {
  expect(() => projectSchema.parse(d.user)).toThrow()
  expect(t.now.user).toHaveLength(1)
})
it('49. 영어 및 한국어 전환', () => {
  setLanguage('ko')
  expect(useLocale.getState().language).toBe('ko')
  setLanguage('en')
})
it('50. 대규모 라이브러리 성능', () => {
  const many = palette(
    'Large',
    'user',
    Array.from({ length: 10000 }, (_, i) => swatch(a.color, 'Sky ' + i)),
  )
  expect(filter(index([many]), { ...basic, q: 'sky 9999' })).toHaveLength(1)
})
it('collections are distinct with validated roles and UI text contrast', () => {
  expect(bookSchema.parse(collections)).toHaveLength(116)
  expect(new Set(collections.map((p) => p.swatches.map((c) => hex(c.color)).join())).size).toBe(116)
  expect(collections.flatMap((p) => p.swatches)).toHaveLength(784)
  for (const p of collections.filter((p) => p.category === 'Game UI'))
    expect(ratio(p.swatches[8]!.color, p.swatches[9]!.color)).toBeGreaterThanOrEqual(4.5)
})
it('group deletion, merge and split preserve independent IDs', () => {
  expect(visible(deleteGroup(grouped, g.id))).toHaveLength(1)
  expect(visible(deleteGroup(grouped, g.id, null))).toHaveLength(2)
  expect(paletteSchema.parse(mergePalettes(p, grouped)).swatches).toHaveLength(4)
  expect(split(p, ids, 'A', 'project')[1].scope).toBe('project')
  expect(mergeSwatches(p, ids).swatches[0]!.aliases).toContain(b.id)
})
it('identifiers, transparency, wide space and escaping', () => {
  const bad = { ...a, name: '"><script>' }
  expect(card({ ...p, name: bad.name }, options)).not.toContain('<script>')
  expect(new Set(names([bad, bad, { ...b, name: 'default' }])).size).toBe(3)
  expect(output(p, 'TS')).toContain(' as const')
  expect(output(p, 'Unreal')).toContain('FLinearColor')
  expect(round('CSV').swatches[0]!.name).toBe(a.name)
  expect(() => load('bpalette', native(p).replace('"version":1', '"version":8'))).toThrow()
})
it('reads ASE Lab and gray, skipping unprofiled CMYK blocks', () => {
  const out = encodeASE(p),
    view = new DataView(out.buffer)
  const offset = 20 + (a.name.length + 1) * 2
  out.set([76, 65, 66, 32], offset)
  view.setFloat32(offset + 4, 0.5)
  view.setFloat32(offset + 8, 0)
  view.setFloat32(offset + 12, 0)
  expect(hex(load('ase', out).items[0]!.swatches[0]!.color)).toBe('#777777')
  out.set([67, 77, 89, 75], offset)
  expect(load('ase', out).skipped).toBe(1)
  out.set([71, 114, 97, 121], offset)
  view.setUint32(14, view.getUint32(14) - 8)
  const gray = Uint8Array.from([...out.slice(0, offset + 8), ...out.slice(offset + 16)])
  expect(hex(load('ase', gray).items[0]!.swatches[0]!.color)).toBe('#808080')
})
