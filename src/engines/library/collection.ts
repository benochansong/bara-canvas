import { blank, type Brush, type Group, type Material } from './definition'
import { preset, type Pen } from '../brush/profile'
import { preset as basic, type Preset } from '../brush/settings'
import { preset as drawing, type Preset as DrawingPreset } from '../brush/drawing'
export const groups: Group[] = [
  ['basic', 'Basic Brushes', '기본 브러시'],
  ['drawing', 'Drawing', '드로잉'],
  ['inking', 'Inking', '펜 선화'],
  ['pencil', 'Pencil', '연필'],
  ['painting', 'Painting', '페인팅'],
  ['water', 'Watercolor', '수채화'],
  ['charcoal', 'Charcoal', '목탄'],
  ['texture', 'Texture', '텍스처'],
  ['nature', 'Nature', '자연'],
  ['hair', 'Hair and Fur', '머리카락 및 털'],
  ['effects', 'Effects', '특수효과'],
  ['pattern', 'Pattern', '패턴'],
  ['pixel', 'Pixel Art', '픽셀 아트'],
  ['erasers', 'Erasers', '지우개'],
  ['mine', 'My Brushes', '내 브러시'],
].map(([id, name, ko]) => ({ id: id!, name: name!, ko }))
export function collection() {
  const list: Brush[] = []
  function add(
    category: string,
    en: string,
    ko: string,
    size: number,
    from?: Pen | Preset | DrawingPreset,
  ) {
    const b = blank(en)
    b.ko = ko
    b.category = category
    b.builtIn = true
    b.createdAt = b.updatedAt = 0
    b.id = 'builtin-' + (list.length + 1)
    b.tags = [category]
    if (from?.startsWith('br')) Object.assign(b.settings, basic(from as Preset))
    else if (from?.startsWith('dr')) Object.assign(b, drawing(from as DrawingPreset))
    else if (from) {
      const { tool, s, d } = preset(from as Pen)
      b.tool = tool
      b.settings = s
      b.dynamics = d
    }
    b.settings.size = size
    list.push(b)
    return b
  }
  function grain(b: Brush, kind: Material['texture']['kind'], depth = 82) {
    Object.assign(b.material.texture, { kind, on: true, depth })
    return b
  }
  add('basic', 'Hard Round', '단단한 원형', 30, 'brHard')
  add('basic', 'Soft Round', '부드러운 원형', 66, 'brSoft')
  add('basic', 'Medium Round', '중간 원형', 45).settings.hardness = 45
  add('basic', 'Hard Ellipse', '단단한 타원', 44).settings.roundness = 45
  add('basic', 'Soft Ellipse', '부드러운 타원', 56, 'brSoft').settings.roundness = 55
  add('basic', 'Flat Brush', '납작한 붓', 38, 'brFlat')
  add('drawing', 'Fine Line', '가는 선', 3, 'brFine')
  const sketch = grain(add('pencil', 'Sketch Pencil', '스케치 연필', 6, 'sketch'), 'pencilGrain')
  sketch.tool = 'brush'
  sketch.settings.hardness = 85
  add('inking', 'Ink Pen', '잉크 펜', 18, 'inking')
  add('inking', 'Pressure Pen', '필압 펜', 27, 'basicPen')
  add('inking', 'Calligraphy', '캘리그래피', 36, 'calligraphy')
  add('drawing', 'Technical Pen', '제도 펜', 2, 'precision')
  add('painting', 'Soft Shading', '부드러운 음영', 100, 'shading')
  add('painting', 'Hard Painting', '하드 페인팅', 40, 'brPainting')
  add('painting', 'Flat Painting', '평붓 채색', 58, 'brFlat').settings.angle = -27
  const dry = grain(add('painting', 'Dry Brush', '마른 붓', 56), 'roughPaper', 96)
  dry.material.shape = 'dry'
  dry.settings.flow = 44
  dry.settings.spacing = 14
  grain(
    add('painting', 'Blending Texture', '혼합 질감', 75, 'brSoft'),
    'canvasFabric',
  ).settings.flow = 20
  const concept = grain(
    add('painting', 'Concept Art Brush', '콘셉트 아트', 55, 'concept'),
    'finePaper',
  )
  Object.assign(concept.settings, { roundness: 45, angle: -30 })
  Object.assign(concept.dynamics.controls.angle, { enabled: true, source: 'direction' })
  Object.assign(concept.material.colors, { on: true, brightness: 14, hue: 4 })
  const grains = [
    'finePaper',
    'roughPaper',
    'canvasFabric',
    'charcoal',
    'pencilGrain',
    'crosshatch',
  ] as const
  grains.forEach((k, i) => {
    const b = grain(
      add(
        i === 3 ? 'charcoal' : 'texture',
        [
          'Fine Paper',
          'Rough Paper',
          'Canvas Fabric',
          'Charcoal Grain',
          'Pencil Grain',
          'Crosshatch',
        ][i]!,
        ['고운 종이', '거친 종이', '캔버스 직물', '목탄 입자', '연필 입자', '교차 해칭'][i]!,
        i === 4 ? 19 : 72,
      ),
      k,
      99,
    )
    Object.assign(b.settings, { flow: 24, spacing: 22, hardness: i === 3 ? 35 : 80 })
    if (i === 3) {
      b.material.shape = 'smoke'
      b.settings.flow = 78
    }
  })
  function scatter(
    category: string,
    en: string,
    ko: string,
    shape: Material['shape'],
    size: number,
    count: number,
    amount: number,
    rotation: number,
    scale: number,
    spacing: number,
  ) {
    const b = add(category, en, ko, size)
    Object.assign(b.material, { shape, rotation, scale, flip: true })
    Object.assign(b.material.scatter, { on: true, amount, count, jitter: 30 })
    Object.assign(b.material.colors, { on: true, hue: 4, brightness: 20, mix: 20, opacity: 30 })
    b.settings.spacing = spacing
    return b
  }
  scatter('nature', 'Grass', '잔디', 'blade', 54, 7, 32, 12, 60, 30).material.scatter.both = false
  scatter('nature', 'Thin Grass', '가는 잔디', 'thin', 66, 4, 24, 10, 58, 27)
  scatter('nature', 'Leaf Scatter', '나뭇잎 분산', 'leaf', 39, 5, 115, 95, 55, 52)
  scatter('nature', 'Tree Foliage', '나뭇잎 군집', 'foliage', 94, 3, 45, 80, 45, 36)
  scatter('nature', 'Cloud', '구름', 'cloud', 135, 3, 22, 15, 52, 29).settings.flow = 27
  scatter('nature', 'Flower Petals', '꽃잎', 'petal', 35, 4, 175, 100, 65, 83)
  scatter(
    'effects',
    'Star Scatter',
    '별 분산',
    'star',
    35,
    4,
    162,
    100,
    72,
    95,
  ).material.colors.opacity = 75
  const spark = scatter('effects', 'Spark Particles', '불꽃 입자', 'spark', 33, 6, 120, 15, 70, 86)
  Object.assign(spark.dynamics.controls.angle, { enabled: true, source: 'direction' })
  spark.settings.mode = 'screen'
  scatter('effects', 'Snow', '눈송이', 'snow', 20, 4, 350, 100, 76, 124)
  const dust = scatter('effects', 'Dust', '먼지', 'dust', 18, 5, 285, 100, 67, 115)
  dust.settings.opacity = 35
  grain(
    scatter('effects', 'Smoke Texture', '연기 질감', 'smoke', 112, 3, 40, 75, 54, 34),
    'noise',
  ).settings.flow = 23
  scatter('effects', 'Light Dots', '빛망울', 'light', 65, 4, 110, 0, 75, 64).settings.mode =
    'screen'
  add('hair', 'Fine Hair', '가는 머리카락', 6, 'hair')
  add('hair', 'Hair Strands', '머리카락 다발', 33, 'hair').material.shape = 'strands'
  const fur = scatter('hair', 'Short Fur', '짧은 털', 'blade', 18, 5, 44, 10, 42, 24)
  fur.material.scatter.both = false
  scatter('hair', 'Long Fur', '긴 털', 'thin', 49, 4, 42, 14, 32, 31)
  add('pixel', 'Pixel Pencil 1px', '픽셀 연필 1px', 1, 'drOne')
  add('pixel', 'Pixel Pencil 2px', '픽셀 연필 2px', 2, 'drTwo')
  add('pixel', 'Square Pixel 4px', '사각 픽셀 4px', 4, 'drFour')
  add('pixel', 'Pixel Eraser', '픽셀 지우개', 1, 'drPixel')
  add('erasers', 'Hard Eraser', '단단한 지우개', 50, 'drHard')
  add('erasers', 'Soft Eraser', '부드러운 지우개', 150, 'drSoft')
  add('erasers', 'Precision Eraser', '정밀 지우개', 5, 'drHard').settings.smoothing = 60
  add('erasers', 'Pressure Eraser', '필압 지우개', 48, 'pressureEraser')
  const wash = grain(
    add('water', 'Watercolor Style', '수채화 질감', 90, 'shading'),
    'watercolor',
    88,
  )
  wash.material.shape = 'cloud'
  wash.material.rotation = 22
  wash.settings.opacity = 48
  return list
}
export const builtins = collection()
