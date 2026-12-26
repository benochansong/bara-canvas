import { it, expect } from 'vitest'
import { de00 } from '../engines/color/space'
import {
  bytes,
  normalized,
  convert,
  color,
  coords,
  read,
  inside,
  mapped,
  decode,
  encode,
  hue,
  luminance,
  whites,
  adapt,
  toLab,
  fromLab,
  polar,
  rectangular,
  mappings,
  premultiply,
  straight,
  type V,
} from '../core/chroma/math'
import { hex, fromHex, parse, format, formats } from '../core/chroma/text'
import { arc, mix, distance } from '../core/chroma/mix'
import { average } from '../core/chroma/sample'
import { defaults } from '../core/chroma/config'
import { choose, swap, ink, switchPalette } from '../stores/brush'
import { library, trim, remember, save, restore, swatch } from '../stores/chroma'
import { screenPoint, documentPoint, centered } from '../engines/render/coordinates'
import { compile } from '../engines/adjust/color'
import { color as legacy, distance as rangeDistance } from '../engines/range/membership'
import { defaults as range } from '../engines/range/settings'
import { luminance as light } from '../engines/luma/math'
import { changeSpace, base, processRGB, exponent, working } from '../core/chroma/profile'
import { roundTrip, statistics } from '../core/chroma/batch'
import { decode as decodePNG, png } from '../engines/channels/png'
import { createDocument, type RasterDocument } from '../core/document/model'
import { encode as pack, decode as unpack } from '../engines/file/project/codec'
import { useWorkspace, current, type Tab } from '../stores/workspace'
import { Command } from '../core/commands/layers'
import { analyze, fresh } from '../workspace/chroma/Analysis'
const doc = () =>
  createDocument({ name: 'Chroma', width: 1, height: 1, background: 'black', color: '' })
async function round(doc: RasterDocument) {
  const preview = new Blob([
    Uint8Array.from(png({ width: 1, height: 1, data: Uint8Array.of(0, 0, 0, 255) })),
  ])
  const file = await pack({
    doc,
    view: centered(1),
    assets: {},
    appVersion: doc.chroma ? '5.1.0-alpha' : '5.0.0-alpha',
    preview,
  })
  return (await unpack(file, 8192)).doc
}
const red = fromHex('#F00'),
  green = fromHex('#0F0'),
  blue = fromHex('#00F'),
  white = fromHex('#fff'),
  black = fromHex('#000'),
  gray = color([0.5, 0.5, 0.5]),
  wide = read('rgb', [1, 0, 0], 1, 'display-p3'),
  start = read('hsl', [350, 100, 50]),
  end = read('hsl', [10, 100, 50])
function near(v: number[], ref: V, d = 6) {
  ref.forEach((n, i) => expect(v[i]).toBeCloseTo(n, d))
}
// Sharma, Wu & Dalal supplemental test data, https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/
const vectors = [
  [50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425],
  [50, 3.1571, -77.2803, 50, 0, -82.7485, 2.8615],
  [50, 2.8361, -74.02, 50, 0, -82.7485, 3.4412],
  [50, -1.3802, -84.2814, 50, 0, -82.7485, 1],
  [50, -1.1848, -84.8006, 50, 0, -82.7485, 1],
  [50, -0.9009, -85.5211, 50, 0, -82.7485, 1],
  [50, 0, 0, 50, -1, 2, 2.3669],
  [50, -1, 2, 50, 0, 0, 2.3669],
  [50, 2.49, -0.001, 50, -2.49, 0.0009, 7.1792],
  [50, 2.49, -0.001, 50, -2.49, 0.001, 7.1792],
  [50, 2.49, -0.001, 50, -2.49, 0.0011, 7.2195],
  [50, 2.49, -0.001, 50, -2.49, 0.0012, 7.2195],
  [50, -0.001, 2.49, 50, 0.0009, -2.49, 4.8045],
  [50, -0.001, 2.49, 50, 0.001, -2.49, 4.8045],
  [50, -0.001, 2.49, 50, 0.0011, -2.49, 4.7461],
  [50, 2.5, 0, 50, 0, -2.5, 4.3065],
  [50, 2.5, 0, 73, 25, -18, 27.1492],
  [50, 2.5, 0, 61, -5, 29, 22.8977],
  [50, 2.5, 0, 56, -27, -3, 31.903],
  [50, 2.5, 0, 58, 24, 15, 19.4535],
  [50, 2.5, 0, 50, 3.1736, 0.5854, 1],
  [50, 2.5, 0, 50, 3.2972, 0, 1],
  [50, 2.5, 0, 50, 1.8634, 0.5757, 1],
  [50, 2.5, 0, 50, 3.2592, 0.335, 1],
  [60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
  [63.0109, -31.0961, -5.8663, 62.8187, -29.7946, -4.0864, 1.263],
  [61.2901, 3.7196, -5.3901, 61.4292, 2.248, -4.962, 1.8731],
  [35.0831, -44.1164, 3.7933, 35.0232, -40.0716, 1.5901, 1.8645],
  [22.7233, 20.0904, -46.694, 23.0331, 14.973, -42.5619, 2.0373],
  [36.4612, 47.858, 18.3852, 36.2715, 50.5065, 21.2231, 1.4146],
  [90.8027, -2.0831, 1.441, 91.1528, -1.6435, 0.0447, 1.4441],
  [90.9257, -0.5406, -0.9208, 88.6381, -0.8985, -0.7239, 1.5381],
  [6.7747, -0.2908, -2.4247, 5.8714, -0.0985, -2.2286, 0.6377],
  [2.0776, 0.0795, -1.135, 0.9033, -0.0636, -0.5514, 0.9082],
]
it('01. RGB 8bit 정규화', () => {
  expect(normalized([128, 0, 255]).v).toEqual([128 / 255, 0, 1])
})
it('02. RGB 역정규화', () => {
  expect(bytes(color([0.5, -0.1, 1.5]))).toEqual([128, 0, 255])
  expect(bytes(normalized([1, 16384, 65535], 1, 65535), 65535)).toEqual([1, 16384, 65535])
})
it('03. RGBA Alpha 보존', () => {
  expect(convert({ model: 'rgb', space: 'srgb', v: [1, 0, 0], a: 0.35 }, 'lab').output.a).toBe(0.35)
})
it('04. HEX 3자리 변환', () => {
  expect(hex(fromHex('  #F0a '))).toBe('#FF00AA')
})
it('05. HEX 4자리 변환', () => {
  expect(hex(fromHex('#F0a8'), true)).toBe('#FF00AA88')
})
it('06. HEX 6자리 변환', () => {
  expect(bytes(fromHex('#3366cc'))).toEqual([51, 102, 204])
})
it('07. HEX 8자리 변환', () => {
  expect(fromHex('#FF000080').a).toBe(128 / 255)
})
it('08. 잘못된 HEX 입력', () => {
  for (const s of [
    '#12',
    '#g00',
    '#00000',
    '#1212121',
    'alert(1)',
    'rgb(300 2 5)',
    'rgba(0,0,0,5)',
    'lab(101 0 0)',
    '{}',
  ])
    expect(() => parse(s)).toThrow()
})
it('09. RGB에서 HSL 변환', () => {
  near(coords(red, 'hsl'), [0, 100, 50])
  near(coords(blue, 'hsl'), [240, 100, 50])
})
it('10. HSL에서 RGB 변환', () => {
  near(read('hsl', [120, 100, 50]).v, green.v)
})
it('11. RGB에서 HSV 변환', () => {
  near(coords(blue, 'hsv'), [240, 100, 100])
})
it('12. HSV에서 RGB 변환', () => {
  near(read('hsv', [240, 100, 100]).v, blue.v)
})
it('13. RGB에서 HWB 변환', () => {
  near(coords(red, 'hwb'), [0, 0, 0])
})
it('14. HWB에서 RGB 변환', () => {
  near(read('hwb', [240, 20, 30]).v, [0.2, 0.2, 0.7])
  near(read('hwb', [90, 90, 90]).v, [0.5, 0.5, 0.5])
})
it('15. Hue 360도 순환', () => {
  expect(hue(720)).toBe(0)
})
it('16. Hue 음수 정규화', () => {
  expect(hue(-15)).toBe(345)
})
it('17. 무채색 Hue 처리', () => {
  near(coords(gray, 'hsv', 'srgb', 'D50', 237), [237, 0, 50])
})
it('18. 완전 검정색 변환', () => {
  near(coords(black, 'oklab'), [0, 0, 0])
  near(read('hsv', [233, 100, 0]).v, [0, 0, 0])
})
it('19. 완전 흰색 변환', () => {
  near(coords(white, 'lab'), [100, 0, 0])
})
it('20. 중립 회색 변환', () => {
  near(coords(gray, 'hsl'), [0, 0, 50])
})
it('21. sRGB에서 Linear RGB 변환', () => {
  expect(decode(0.5)).toBeCloseTo(0.21404114, 7)
  expect(decode(-0.5)).toBeCloseTo(-0.21404114, 7)
})
it('22. Linear RGB에서 sRGB 변환', () => {
  expect(encode(0.5)).toBeCloseTo(0.73535698, 7)
  expect(encode(decode(-1.2))).toBeCloseTo(-1.2, 10)
})
it('23. sRGB 전달 함수 경계값', () => {
  expect(decode(0.04045)).toBe(0.04045 / 12.92)
  expect(encode(0.0031308)).toBe(12.92 * 0.0031308)
  expect([red, green, blue].map(luminance)).toEqual([0.2126, 0.7152, 0.0722])
})
it('24. Linear RGB에서 XYZ 변환', () => {
  near(coords(red, 'xyz'), [0.4123908, 0.21263901, 0.01933082])
})
it('25. XYZ에서 Linear RGB 변환', () => {
  near(read('xyz', whites.D65).v, white.v)
})
it('26. D65에서 D50 적응', () => {
  near(adapt(whites.D65, 'D65', 'D50'), whites.D50)
})
it('27. D50에서 D65 적응', () => {
  near(adapt(whites.D50, 'D50', 'D65'), whites.D65)
})
it('28. XYZ에서 Lab 변환', () => {
  near(toLab(whites.D50), [100, 0, 0])
  near(coords(red, 'lab'), [54.29054, 80.80492, 69.89099], 3)
})
it('29. Lab에서 XYZ 변환', () => {
  near(fromLab([100, 0, 0]), whites.D50)
})
it('30. Lab에서 LCH 변환', () => {
  near(polar([75, 0, -20]), [75, 20, 270])
})
it('31. LCH에서 Lab 변환', () => {
  near(rectangular([75, 20, 270]), [75, 0, -20])
})
it('32. RGB에서 OKLab 변환', () => {
  near(coords(red, 'oklab'), [0.62795536, 0.22486306, 0.1258463])
})
it('33. OKLab에서 RGB 변환', () => {
  near(read('oklab', [0.62795536, 0.22486306, 0.1258463]).v, red.v, 5)
})
it('34. OKLab에서 OKLCH 변환', () => {
  near(coords(red, 'oklch'), [0.62795536, 0.2576833, 29.233885], 5)
})
it('35. OKLCH에서 OKLab 변환', () => {
  near(read('oklch', coords(green, 'oklch')).v, green.v)
})
it('36. OKLCH Chroma 0 처리', () => {
  near(coords(gray, 'oklch'), [coords(gray, 'oklab')[0], 0, 0])
})
it('37. sRGB Gamut 판정', () => {
  expect(inside(red)).toBe(true)
  expect(inside(wide)).toBe(false)
})
it('38. Display P3 Gamut 판정', () => {
  expect(inside(wide, 'display-p3')).toBe(true)
  near(coords(wide, 'rgb', 'display-p3'), [1, 0, 0])
})
it('39. 색역 외 원본값 보존', () => {
  const old = [...wide.v]
  mapped(wide)
  expect(wide.v).toEqual(old)
  expect(wide.v[0]).toBeGreaterThan(1)
})
it('40. Gamut Mapping 수렴', () => {
  for (const m of mappings)
    for (const v of [wide, read('oklch', [1, 0.8, 40], 0.3), read('lab', [0, 220, -300])]) {
      const c = mapped(v, m)
      expect(inside(c)).toBe(true)
      expect(c.a).toBe(v.a)
    }
})
it('41. 색역 내부 색상 유지', () => {
  expect(mapped(red)).toBe(red)
})
it('42. RGB Distance 동일 색상', () => {
  expect(distance(blue, blue, 'rgb')).toBe(0)
})
it('43. CIE76 동일 색상', () => {
  expect(distance(green, green, '76')).toBe(0)
})
it('44. CIEDE2000 참조값 비교', () => {
  for (const v of vectors) {
    const a = v.slice(0, 3) as V,
      b = v.slice(3, 6) as V
    expect(Math.abs(de00(a, b) - v[6]!)).toBeLessThan(0.000051)
    expect(de00(b, a)).toBeCloseTo(de00(a, b), 9)
  }
})
it('45. OKLab Distance', () => {
  expect(distance(black, white, 'ok')).toBeCloseTo(1, 6)
})
it('46. 거리 계산 대칭성', () => {
  for (const m of ['rgb', '76', '00', 'ok'] as const)
    expect(distance(wide, gray, m)).toBeCloseTo(distance(gray, wide, m), 9)
})
it('47. sRGB 색상 보간', () => {
  expect(hex(mix(white, black, 0.5, 'rgb'))).toBe('#808080')
})
it('48. Linear RGB 색상 보간', () => {
  expect(hex(mix(white, black, 0.5, 'linear'))).toBe('#BCBCBC')
})
it('49. Lab 색상 보간', () => {
  expect(coords(mix(white, black, 0.5, 'lab'), 'lab')[0]).toBeCloseTo(50, 6)
})
it('50. OKLab 색상 보간', () => {
  expect(coords(mix(white, black, 0.5, 'oklab'), 'oklab')[0]).toBeCloseTo(0.5, 6)
})
it('51. Hue Shorter 경로', () => {
  expect(hex(mix(start, end, 0.5, 'hsl'))).toBe('#FF0000')
  expect(arc(350, 10, 'increasing')).toBe(20)
})
it('52. Hue Longer 경로', () => {
  expect(hex(mix(start, end, 0.5, 'hsl', 'longer'))).toBe('#00FFFF')
  expect(arc(350, 10, 'decreasing')).toBe(-340)
})
it('53. 반투명 색상 보간', () => {
  const c = mix(color(blue.v, 0), red, 0.5, 'rgb')
  expect(c).toEqual(color(red.v, 0.5))
})
it('54. Premultiplied Alpha 계산', () => {
  const c = color([0.1, 0.2, 0.9], 0.25)
  expect(premultiply(c).v).toEqual([0.025, 0.05, 0.225])
  expect(straight(premultiply(c))).toEqual(c)
})
it('55. Alpha 0 예외 처리', () => {
  expect(straight(color(red.v, 0))).toEqual(color([0, 0, 0], 0))
})

it('60. 전경색 및 배경색 교환', () => {
  choose('foreground', { hex: '#019999', alpha: 45 })
  choose('background', { hex: '#998833', alpha: 80 })
  swap()
  expect(ink()).toEqual({ hex: '#998833', alpha: 80 })
  swap()
})
it('61. 마스크 편집 색상 복원', () => {
  const old = ink()
  switchPalette('mask')
  choose('foreground', { hex: '#ff0000', alpha: 55 })
  expect(ink().hex).toBe('#363636')
  switchPalette('')
  expect(ink()).toEqual(old)
})
it('62. Eyedropper 단일 샘플', () => {
  expect(average([255, 0, 0, 255], defaults)).toEqual(red)
  expect(average([1, 2, 3, 0], defaults)).toBeUndefined()
})
it('63. Eyedropper 평균 샘플', () => {
  const d = [255, 0, 0, 255, 0, 0, 255, 85]
  expect(average(d, defaults)?.v).toEqual([0.75, 0, 0.25])
  expect(average(d, { ...defaults, mode: 'mean' })?.v).toEqual([0.5, 0, 0.5])
  expect(average(d, { ...defaults, mode: 'linear' })?.v[0]).toBeCloseTo(0.735357)
  expect(average(d, { ...defaults, mode: 'median' })?.v).toEqual([0.5, 0, 0.5])
})
it('64. Color Sampler 좌표 정확성', () => {
  const s = { width: 650, height: 350 },
    area = { width: 1024, height: 700 },
    v = { autoFit: false, zoom: 3.5, pan: { x: -25, y: 20 } },
    p = { x: 305, y: 114 }
  expect(documentPoint(screenPoint(p, s, area, v), s, area, v)).toEqual(p)
})
it('65. Color History 중복 관리', () => {
  save({ history: [] })
  remember(red)
  remember(red)
  remember(color([0.999999, 0, 0]))
  expect(library().history.length).toBe(2)
  expect(trim(library().history, 1)).toHaveLength(1)
})
it('66. 사용자 색상 견본 저장', () => {
  swatch(red)
  const next = restore(JSON.stringify(library()))
  expect(next.swatches.at(-1)?.color).toEqual(red)
  expect(restore('bad').groups).toHaveLength(10)
})
it('67. 색상 문자열 복사 및 붙여넣기', () => {
  const c = fromHex('#3366CC')
  for (const f of formats) expect(hex(parse(format(c, f)))).toBe('#3366CC')
})
it('68. 기존 Adjustment Layer 결과 유지', () => {
  expect(compile({ kind: 'invert' })(0, 50, 200, 0, 0)).toEqual([255, 205, 55])
  near(compile({ kind: 'exposure', ev: 0, offset: 0, gamma: 1 })(1, 80, 244, 0, 0), [1, 80, 244])
})
it('69. 기존 Color Range 호환성', () => {
  const p = legacy([255, 0, 0, 255]),
    q = legacy([0, 0, 255, 255])
  expect(rangeDistance(p, q, { ...range, space: 'cw00' })).toBeCloseTo(52.881, 2)
  expect(rangeDistance(p, q, { ...range, space: 'cwOK' })).toBeCloseTo(53.71, 1)
  expect(rangeDistance(p, p, range)).toBe(0)
})
it('70. Luminosity Mask 계산 일치', () => {
  expect(light(255, 0, 0, 'relative')).toBe(0.2126)
  expect(light(128, 128, 128, 'perceptual')).toBe(128 / 255)
  expect(light(255, 0, 0, 'lightness')).toBe(0.5)
})
it('71. 데이터 텍스처 감마 변환 방지', () => {
  const v = Uint8Array.of(27, 43, 5, 0)
  processRGB(v, exponent({ ...base, space: 'linear-srgb', interpretation: 'data' }))
  expect([...v]).toEqual([27, 43, 5, 0])
})
it('72. ORM 데이터 보존', () => {
  const data = Uint8Array.of(25, 68, 200, 0, 3, 2, 1, 255)
  expect(decodePNG(png({ width: 2, height: 1, data })).data).toEqual(data)
})
it('73. 기존 프로젝트 호환성', async () => {
  const d = doc()
  expect((await round(d)).chroma).toBeUndefined()
})
it('74. 프로젝트 저장 후 색상 복원', async () => {
  const d = doc()
  d.chroma = {
    ...base,
    points: [{ id: crypto.randomUUID(), name: 'Gold', x: 0, y: 0, locked: true, original: red }],
  }
  expect((await round(d)).chroma).toEqual(d.chroma)
})
it('75. Undo 및 Redo', () => {
  const d = doc(),
    store = useWorkspace.getState()
  store.add(d)
  const tab = current(useWorkspace.getState())!
  const chroma = changeSpace(base, 'linear-srgb', true)
  store.record(
    tab.session,
    new Command('chromaAssign', tab, { doc: { ...d, chroma }, selected: tab.selected }),
  )
  store.history('undo')
  expect(current(useWorkspace.getState())?.doc.chroma).toBeUndefined()
  store.history('redo')
  expect(current(useWorkspace.getState())?.doc.chroma).toEqual(chroma)
  store.close(d.id)
})
it('76. Worker 작업 취소', async () => {
  const controller = new AbortController()
  controller.abort()
  await expect(analyze({} as Tab, controller.signal, () => {})).rejects.toMatchObject({
    name: 'AbortError',
  })
})
it('77. 오래된 연산 결과 폐기', () => {
  const tab = { session: 's', stateId: '1', doc: doc() } as Tab
  expect(fresh(tab, tab)).toBe(true)
  expect(fresh(tab, { ...tab, doc: { ...tab.doc, revision: 2 } })).toBe(false)
  expect(fresh(tab, { ...tab, session: 'other' })).toBe(false)
})
it('78. 대량 RGB 왕복 변환', () => {
  const d = Uint8Array.from({ length: 300000 }, (_, i) => i % 256),
    out = d.slice().fill(0)
  roundTrip(d, new Float32Array(32768), out)
  expect(Buffer.compare(d, out)).toBe(0)
})
it('79. 전체 이미지와 타일 연산 일치', () => {
  const d = Uint8Array.from({ length: 4096 }, (_, i) => i % 256),
    a = d.slice(),
    b = d.slice()
  processRGB(a, 1)
  for (let j = 0; j < d.length; j += 128) processRGB(b.subarray(j, j + 128), 1)
  expect(Buffer.compare(a, b)).toBe(0)
  expect(statistics(a).count).toBe(1024)
})
it('80. 원본 이미지 데이터 보존', () => {
  const d = Uint8Array.of(20, 25, 60, 32)
  const c = changeSpace(base, 'linear-srgb', false)
  expect(exponent(c)).toBe(0)
  expect(working(gray, c).v[0]).toBeCloseTo(0.214041, 6)
  processRGB(d.slice(), 1)
  expect([...d]).toEqual([20, 25, 60, 32])
  expect(base.space).toBe('srgb')
})
it('rejects invalid settings and non-finite components', () => {
  for (const n of [NaN, Infinity, -Infinity]) expect(() => color([n, 0, 0])).toThrow()
  expect(() => color([0.2, 0.3, 0], 1.1)).toThrow()
  expect(() => read('lab', [30, 3, 4], 1, 'srgb', 'X' as never)).toThrow()
  expect(() => read('rgb', [0, 0, 0], 1, 'xyz' as never)).toThrow()
  expect(() => normalized([258, 1, 1])).toThrow()
})
