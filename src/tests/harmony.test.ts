import { it, expect } from 'vitest'
import { createDocument, type RasterDocument } from '../core/document/model'
import { read, hue, inside, decode } from '../core/chroma/math'
import { fromHex, hex } from '../core/chroma/text'
import {
  active,
  angular,
  axes,
  harmonySchema,
  init,
  limit,
  locate,
  makeColor,
  position,
  ryb,
  snap,
  update,
  type Harmony,
  type Rule,
} from '../core/chroma/harmony/model'
import {
  add,
  createHarmony,
  generate,
  move,
  patch,
  ratios,
  remove,
  reorder,
  rotate,
  selectBase,
  setColor,
} from '../core/chroma/harmony/rules'
import { analyze, passes, ratio, simulate, suggest } from '../core/chroma/harmony/analysis'
import { candidates, initial } from '../core/chroma/harmony/generator'
import {
  builtins,
  deserialize,
  serialize,
  storePreset,
  restore,
} from '../core/chroma/harmony/presets'
import { entries, exportText, paletteImage } from '../core/chroma/harmony/export'
import { edit, timeline } from '../core/chroma/harmony/history'
import { recolor, targets } from '../core/chroma/harmony/recolor'
import { Frames, background, boundary } from '../core/chroma/harmony/wheel'
import { paint } from '../workspace/harmony/Scenes'
import { decode as decodePNG, png } from '../engines/channels/png'
import { encode as pack, decode as unpack } from '../engines/file/project/codec'
import { centered } from '../engines/render/coordinates'
import { Command } from '../core/commands/layers'
import { current, useWorkspace } from '../stores/workspace'
const red = fromHex('#f00'),
  black = fromHex('#000'),
  white = fromHex('#fff')
const s = createHarmony(red),
  ok = { ...s, mode: 'oklch' as const },
  ry = { ...s, mode: 'ryb' as const }
const gen = (r: Rule) => generate(s, r)
const angles = (x: Harmony) => x.colors.map((c) => Math.round(c.angle) % 360)
const locked = (k: (typeof s.colors)[number]['locks'][number]) => patch(s, s.base, { locks: [k] })
const change = (x: Harmony) => active(move(x, x.base, { h: 80, l: 0.36, r: 0.65, a: 0.3 }))
const blend = (r: Rule) => hex(gen(r).colors.at(-1)!.color)
const doc = () =>
  createDocument({ name: 'Test', width: 1, height: 1, background: 'black', color: '' })
function preview(d: RasterDocument) {
  return recolor(d, [d.activeLayerId], s, { '#000000': s.base })
}
async function round(doc: RasterDocument) {
  const preview = new Blob([
    Uint8Array.from(png({ width: 1, height: 1, data: Uint8Array.of(0, 0, 0, 255) })),
  ])
  return (
    await unpack(
      await pack({
        doc,
        view: centered(1),
        assets: {},
        appVersion: doc.harmony ? '5.2.0-alpha' : '5.1.0-alpha',
        preview,
      }),
      8192,
    )
  ).doc
}
const pair = generate(s, 'complementary')
const same = setColor(pair, pair.colors[1]!.id, red, 'independent')
const result = (x: Harmony) => suggest(x, x.colors[0]!, x.colors[1]!, 4.5, 'foreground')
it('01. Color Wheel 기본 좌표 변환', () => {
  const a = position(173, 0.58, 120, 24)
  expect(locate(a.x, a.y, 120, 24).h).toBeCloseTo(173, 8)
})
it('02. 화면 좌표에서 Hue 계산', () => {
  expect(locate(0, -1, 2).h).toBe(270)
})
it('03. Hue에서 화면 좌표 계산', () => {
  expect(position(180, 1, 40).x).toBeCloseTo(-40)
})
it('04. 반경 및 채도 계산', () => {
  expect(locate(3, 4, 10).r).toBe(0.5)
})
it('05. Hue 360도 순환', () => {
  expect(hue(360)).toBe(0)
})
it('06. 음수 Hue 정규화', () => {
  expect(hue(-25)).toBe(335)
})
it('07. 색상환 중심점 예외 처리', () => {
  expect(locate(0, 0, 90, 0, 95)).toEqual({ h: 95, r: 0 })
})
it('08. 색상환 외부 드래그 제한', () => {
  expect(locate(10, 10, 1).r).toBe(1)
})
it('09. RGB 색상환 기본 색상', () => {
  expect(
    [0, 60, 120, 180, 240, 300].map((h) => hex(makeColor(s, { h, l: 1, r: 1, a: 1 }))),
  ).toEqual(['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF'])
})
it('10. RYB 색상환 기준 색상', () => {
  expect([0, 60, 120, 180, 240, 300].map((n) => ryb(n))).toEqual([0, 30, 60, 120, 240, 270])
})
it('11. RYB 정방향 매핑', () => {
  expect(ryb(150)).toBe(90)
})
it('12. RYB 역방향 매핑', () => {
  for (let i = 0; i < 360; i++) expect(ryb(ryb(i), true)).toBeCloseTo(i, 9)
})
it('13. HSL 색상환 명도 변경', () => {
  expect(hex(makeColor({ ...s, mode: 'hsl' }, { h: 0, r: 1, l: 0.5, a: 1 }))).toBe('#FF0000')
})
it('14. HSV 색상환 Value 변경', () => {
  expect(hex(makeColor({ ...s, mode: 'hsv' }, { h: 0, r: 1, l: 0.5, a: 1 }))).toBe('#800000')
})
it('15. OKLCH 색상환 좌표 계산', () => {
  expect(axes(ok, red).h).toBeCloseTo(29.234, 2)
})
it('16. OKLCH 최대 Chroma 계산', () => {
  expect(limit(0.6, 100, 'display-p3')).toBeGreaterThan(limit(0.6, 100, 'srgb'))
})
it('17. Gamut Boundary 정확성', () => {
  const edge = boundary(0.64, 'srgb')
  for (let h = 0; h < 360; h += 30) {
    expect(inside(read('oklch', [0.64, edge[h * 4]! - 1e-6, h]))).toBe(true)
    expect(inside(read('oklch', [0.64, edge[h * 4]! + 1e-5, h]))).toBe(false)
  }
})
it('18. 색역 초과 상태 보존', () => {
  const x = move(ok, ok.base, { r: 0.45 })
  expect(inside(active(x).color)).toBe(false)
  expect(active(x).radius).toBeCloseTo(0.45, 5)
})
it('19. 색상환 모델 전환 시 색상 유지', () => {
  expect(update(s, { mode: 'oklch' }).colors.map((c) => c.color)).toEqual(
    s.colors.map((c) => c.color),
  )
})
it('20. Base Color 선택', () => {
  expect(selectBase(s, s.colors[1]!.id).base).toBe(s.colors[1]!.id)
})
it('21. Complementary 180도 관계', () => {
  expect(angles(pair)).toEqual([0, 180])
})
it('22. RYB Red와 Green 보색 관계', () => {
  expect(hex(generate(ry, 'complementary').colors[1]!.color)).toBe('#00FF00')
})
it('23. Analogous 각도 간격', () => {
  expect(angles(gen('analogous'))).toEqual([330, 0, 30])
})
it('24. Analogous 다중 색상 생성', () => {
  expect(generate(s, 'analogous', 9).colors).toHaveLength(7)
})
it('25. Triadic 120도 관계', () => {
  expect(angles(s)).toEqual([0, 120, 240])
})
it('26. Tetradic 두 보색 쌍', () => {
  expect(angles(gen('tetradic'))).toEqual([0, 60, 180, 240])
})
it('27. Square 90도 관계', () => {
  expect(angles(gen('square'))).toEqual([0, 90, 180, 270])
})
it('28. Split Complementary 각도', () => {
  expect(angles(gen('split'))).toEqual([0, 150, 210])
})
it('29. Double Complementary 그룹 회전', () => {
  expect(angles(rotate(gen('double'), 12, 2))).toEqual([0, 72, 180, 252])
})
it('30. Monochromatic Hue 유지', () => {
  expect(angles(gen('mono'))).toEqual([0, 0, 0, 0, 0])
})
it('31. Tints 흰색 혼합', () => {
  expect(blend('tints')).toBe('#FFFFFF')
})
it('32. Shades 검은색 혼합', () => {
  expect(blend('shades')).toBe('#000000')
})
it('33. Tones 회색 혼합', () => {
  expect(blend('tones')).toBe('#808080')
})
it('34. Compound Harmony 기본 규칙', () => {
  expect(angles(gen('compound'))).toEqual([0, 335, 25, 160, 200])
})
it('35. Custom Harmony 색상 추가', () => {
  expect(add(s).colors).toHaveLength(4)
})
it('36. Custom Harmony 색상 삭제', () => {
  expect(remove(s, s.base).colors).toHaveLength(2)
  expect(remove(pair, pair.base)).toBe(pair)
})
it('37. Custom Harmony 색상 순서 변경', () => {
  expect(reorder(s, 0, 2).colors[2]).toEqual(s.colors[0])
})
it('38. 전체 연결 색상 회전', () => {
  expect(angles(rotate(s, -10))).toEqual([350, 110, 230])
})
it('39. 0도 경계 회전 연속성', () => {
  expect(angular(359, 1)).toBe(2)
  expect(angles(move(rotate(pair, -10), s.base, { h: 2 }))).toEqual([2, 182])
})
it('40. 독립 색상 이동', () => {
  expect(angles(move(s, s.base, { h: 69 }, 'independent'))).toEqual([69, 120, 240])
})
it('41. 전체 색상 잠금', () => {
  expect(change(locked('full')).color).toEqual(red)
})
it('42. Hue Lock', () => {
  expect(change(locked('hue')).angle).toBe(0)
})
it('43. Lightness Lock', () => {
  expect(axes(s, change(locked('light')).color).l).toBe(1)
})
it('44. Chroma Lock', () => {
  expect(change(locked('chroma')).radius).toBeCloseTo(1)
})
it('45. Alpha Lock', () => {
  expect(change(locked('alpha')).color.a).toBe(1)
})
it('46. 잠금과 배색 규칙 충돌', () => {
  expect(generate(patch(s, s.colors[1]!.id, { locks: ['full'] }), 'complementary').modified).toBe(
    true,
  )
})
it('47. 상대 명도 변경', () => {
  const x = move(s, s.base, { l: 0.5 }, 'independent')
  expect(
    axes(s, move({ ...x, sync: ['light'] }, s.base, { l: 0.2 }).colors[1]!.color).l,
  ).toBeCloseTo(0.7)
})
it('48. 절대 명도 변경', () => {
  expect(
    axes(s, move({ ...s, sync: ['light'], absolute: true }, s.base, { l: 0.31 }).colors[1]!.color)
      .l,
  ).toBeCloseTo(0.31)
})
it('49. 채도 동기화', () => {
  expect(move({ ...s, sync: ['chroma'] }, s.base, { r: 0.25 }).colors[1]!.radius).toBeCloseTo(0.25)
})
it('50. 각도 스냅', () => {
  expect(snap(359, 15)).toBe(0)
})
it('51. 색상 역할 지정', () => {
  expect(active(patch(s, s.base, { role: 'text' })).role).toBe('text')
})
it('52. 색상 사용 비율 정규화', () => {
  expect(ratios([6, 3, 1])).toEqual([60, 30, 10])
})
it('53. 모든 비율이 0인 경우', () => {
  expect(ratios([0, 0])).toEqual([50, 50])
})
it('54. Live Preview 갱신', () => {
  expect(paint(rotate(s, 32), 'normal').p).not.toBe(paint(s, 'normal').p)
})
it('55. Recolor 미리보기', () => {
  expect(preview(doc()).backgroundColor).toBe('#FF0000')
})
it('56. Recolor 취소 후 원본 복원', () => {
  const d = doc()
  const before = structuredClone(d)
  preview(d)
  expect(d).toEqual(before)
})
it('57. Recolor 적용 후 Undo', () => {
  const d = doc(),
    w = useWorkspace.getState()
  w.add(d)
  const t = current(useWorkspace.getState())!
  w.record(t.session, new Command('harmonyApply', t, { doc: preview(d), selected: t.selected }))
  w.history('undo')
  expect(current(useWorkspace.getState())!.doc.backgroundColor).toBe('#000000')
  w.history('redo')
  expect(current(useWorkspace.getState())!.doc.backgroundColor).toBe('#FF0000')
  w.close(d.id)
})
it('58. 검정과 흰색 대비 21대1', () => {
  expect(ratio(black, white)).toBe(21)
})
it('59. 동일 색상 대비 1대1', () => {
  expect(ratio(red, red)).toBe(1)
})
it('60. 대비 기준 경계값', () => {
  expect(passes(4.499999)).toEqual([false, true, false, false, true])
  expect(passes(7).every(Boolean)).toBe(true)
})
it('61. 반투명 색상 합성 대비', () => {
  expect(ratio({ ...black, a: 0.5 }, white)).toBeCloseTo(1.05 / (decode(0.5) + 0.05), 10)
})
it('62. 자동 대비 개선 제안', () => {
  const x = result(same)
  expect(x.choices.length).toBeGreaterThan(1)
  expect(x.choices.every((c) => c.r >= 4.5)).toBe(true)
})
it('63. 잠금된 색상 대비 제안 처리', () => {
  expect(result(patch(same, same.base, { locks: ['full'] })).choices).toHaveLength(0)
})
it('64. 색각 시뮬레이션 참조값 검증', () => {
  expect(decode(simulate(red, 'protan').v[0])).toBeCloseTo(0.152286, 6)
})
it('65. 무채색 시뮬레이션', () => {
  expect(new Set(simulate(red, 'gray').v).size).toBe(1)
})
it('66. Color Difference 계산', () => {
  expect(analyze(s, 'normal')[0]!.de).toBeCloseTo(84.31, 0)
})
it('67. 배색 자동 생성 Seed 재현성', () => {
  const a = candidates(s, initial)
  expect(a.length).toBeGreaterThan(1)
  expect(a).toEqual(candidates(s, initial))
})
it('68. 중복 후보 제거', () => {
  const rows = candidates(s, initial).map((x) => exportText(x, 'HEX'))
  expect(new Set(rows).size).toBe(rows.length)
})
it('69. 48종 프리셋 데이터 검증', () => {
  expect(builtins).toHaveLength(48)
  expect(builtins.every((x) => harmonySchema.safeParse(x).success)).toBe(true)
  expect(new Set(builtins.map((x) => exportText(x, 'HEX'))).size).toBe(48)
})
it('70. 사용자 프리셋 저장', () => {
  const { entry, data } = storePreset(restore('{}'), s)
  expect(restore(JSON.stringify(data)).user[0]).toEqual(entry)
})
it('71. 사용자 프리셋 불러오기', () => {
  expect(deserialize(serialize(s))[0]).toEqual(s)
  expect(() => deserialize('{"version":9}')).toThrow()
})
it('72. CSS Variables 출력', () => {
  expect(exportText(s, 'CSS')).toContain('--color-primary: #FF0000;')
})
it('73. JSON 색상 데이터 출력', () => {
  expect(JSON.parse(exportText(s, 'JSON')).colors[0].rgb).toEqual([255, 0, 0])
})
it('74. SVG 미리보기 출력', () => {
  expect(exportText({ ...s, name: '</title><script>' }, 'SVG')).not.toContain('<script>')
})
it('75. PNG 색상값 출력 정확성', () => {
  expect([...decodePNG(paletteImage(s, 3, 1)).data]).toEqual(entries(s).flatMap((c) => c.rgba))
})
it('76. History 및 Redo', () => {
  const t = edit(edit(edit(edit(timeline(s), 'begin'), rotate(s, 10)), rotate(s, 20)), 'end')
  expect(t.past).toHaveLength(1)
  expect(edit(edit(t, 'undo'), 'redo').now).toEqual(t.now)
})
it('77. 프로젝트 저장 및 복원', async () => {
  expect((await round({ ...doc(), harmony: s })).harmony).toEqual(s)
})
it('78. 기존 프로젝트 호환성', async () => {
  expect((await round(doc())).harmony).toBeUndefined()
})
it('79. 오래된 Worker 결과 폐기', () => {
  const f = new Frames(),
    i = f.request()
  expect(f.current(f.request())).toBe(true)
  expect(f.current(i)).toBe(false)
})
it('80. 원본 문서 데이터 보존', () => {
  const d = doc()
  d.layers[0]!.locked = true
  expect(targets(d, [d.activeLayerId])).toEqual([])
  expect(preview(d).layers[0]).toBe(d.layers[0])
})
it('wheel raster red edge and neutral center', () => {
  const data = background({ ...s, size: 101, l: 1 })
  const p = (x: number) => Array.from(data.slice(4 * (5050 + x), 4 * (5051 + x)))
  expect(p(50)).toEqual([255, 255, 255, 255])
  expect(p(100)).toEqual([255, 3, 3, 255])
})
it('finite black, white and alpha zero, limits, cancellation', () => {
  for (const color of [black, white, { ...red, a: 0 }])
    expect(
      harmonySchema.safeParse(generate({ ...init(color), mode: 'oklch' }, 'analogous')).success,
    ).toBe(true)
  const many = generate(s, 'custom', 19)
  expect(add(many).colors).toHaveLength(16)
  expect(edit(edit(edit(timeline(s), 'begin'), many), 'cancel').now).toBe(s)
})
