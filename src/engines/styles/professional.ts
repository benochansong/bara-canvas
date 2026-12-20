import { makeStyle, makeFx, stops, type Fx } from './model'
import { points } from './masks'
const names = [
  'Royal Gold',
  'Polished Silver',
  'Chrome',
  'Rose Gold',
  'Bronze',
  'Titanium',
  'Dark Steel',
  'Brushed Aluminum',
  'Neon Cyan',
  'Neon Purple',
  'Neon Pink',
  'Electric Blue',
  'Toxic Green',
  'Fire Orange',
  'Laser Red',
  'Aurora Light',
  'Diamond Crystal',
  'Ruby',
  'Sapphire',
  'Emerald',
  'Amethyst',
  'Black Onyx',
  'RPG Gold Button',
  'Sci-Fi Interface',
  'Cyber Panel',
  'Fantasy Frame',
  'Energy Shield',
  'Warning Indicator',
  'Ice Magic',
  'Fire Magic',
  'Soft Plastic',
  'Glossy Plastic',
  'Frosted Glass',
  'Dark Leather',
  'Carbon Fiber',
  'Carved Stone',
  'Soft Shadow',
  'Floating Card',
  'Pressed Button',
  'Deep Emboss',
]
const colors = [
  'd59c38',
  'a7b5bc',
  '8196a9',
  'b16c64',
  '945229',
  '738291',
  '39434e',
  'c3c8cf',
  '23eeff',
  'a55eff',
  'fa49bc',
  '287dff',
  '62f864',
  'ff8625',
  'ff1d40',
  '31ffae',
  'bcf6ff',
  'df174e',
  '1c57ca',
  '16a764',
  '9c50d6',
  '353943',
  'e6a83a',
  '30adcf',
  '435aa0',
  'a88542',
  '0089ed',
  'fe4226',
  '72cdff',
  'ffa022',
  '6395b8',
  'ca5872',
  '79c6ce',
  '6a4429',
  '393b40',
  '9a9279',
  'd2dbe4',
  'e7e5dd',
  '485571',
  '6a727e',
]
export function professional() {
  return names.map((name, i) => {
    const id = 'bara.15.' + (i + 1),
      category =
        i < 8
          ? 'Metal'
          : i < 16
            ? 'Neon'
            : i < 22
              ? 'Gemstone'
              : i < 30
                ? 'Game UI'
                : i < 36
                  ? 'Material'
                  : 'Professional'
    const color = '#' + colors[i],
      dark =
        '#' +
        colors[i]!.match(/../g)!
          .map((x) =>
            Math.round(parseInt(x, 16) * 0.27)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')
    const stack: Fx[] = []
    const gradient = makeFx('gradientOverlay', {
      angle: 78 + (i % 5) * 5,
      gradient: stops([dark, color, '#fff9eb', color, dark, color]),
    })
    const stroke = makeFx('stroke', { size: 2, color })
    const shadow = makeFx('dropShadow', { distance: 4, size: 7, opacity: 62 })
    const bevel = makeFx('bevel', {
      size: 5,
      depth: 155,
      soften: 3.5,
      gloss: points('Metallic Reflection'),
      high: 92,
      low: 75,
    })
    if (i < 8)
      stack.push(
        gradient,
        stroke,
        {
          ...bevel,
          texture: i === 7,
          pattern: 'Brushed Metal',
          textureDepth: 15,
          soften: i === 7 ? 1.7 : 3.5,
          technique: i % 2 ? 'smooth' : 'chiselSoft',
        },
        shadow,
      )
    else if (i < 16)
      stack.push(
        makeFx('colorOverlay', { color }),
        { ...stroke, color: '#ffffff', size: 1 },
        makeFx('outerGlow', { color, size: 14, opacity: 80 }),
        makeFx('outerGlow', { color, size: 6, technique: 'precise', opacity: 90 }),
        makeFx('innerGlow', { color: '#ffffff', size: 4, opacity: 70 }),
      )
    else if (i < 22)
      stack.push(
        { ...gradient, kind: 'diamond' },
        makeFx('satin', { angle: 30, size: 5, distance: 4, opacity: 28 }),
        { ...bevel, technique: 'chiselHard', size: 9, depth: 240 },
        makeFx('innerGlow', { color, size: 5 }),
        stroke,
      )
    else if (i < 30)
      stack.push(
        { ...gradient, kind: i % 2 ? 'reflected' : 'linear' },
        stroke,
        makeFx('stroke', { color: '#ffffff', position: 'inside', opacity: 72, size: 1 }),
        bevel,
        makeFx('outerGlow', { color, size: 10 }),
        shadow,
      )
    else if (i < 36) {
      const pattern = (
        [
          'Fabric',
          'Brushed Metal',
          'Paper Grain',
          'Rough Leather',
          'Carbon Fiber',
          'Sandstone',
        ] as const
      )[i - 30]!
      stack.push(
        makeFx('colorOverlay', { color, opacity: i === 32 ? 55 : 100 }),
        makeFx('patternOverlay', { pattern, opacity: i < 33 ? 16 : 67, blendMode: 'overlay' }),
        {
          ...bevel,
          down: i === 35,
          texture: true,
          textureDepth: i < 33 ? 9 : 35,
          pattern,
          gloss: points(i === 31 ? 'Metallic Reflection' : 'Linear'),
        },
        shadow,
      )
    } else if (i === 36) stack.push({ ...shadow, size: 16, opacity: 35 })
    else if (i === 37)
      stack.push(
        makeFx('colorOverlay', { color }),
        { ...shadow, size: 15, distance: 8 },
        makeFx('dropShadow', { size: 4, distance: 2 }),
      )
    else
      stack.push(
        makeFx('colorOverlay', { color }),
        {
          ...bevel,
          down: i === 38,
          depth: i === 38 ? 120 : 360,
          style: i === 38 ? 'innerBevel' : 'emboss',
        },
        makeFx('innerShadow', { size: 6, distance: 3 }),
      )
    return { id, name, category, value: makeStyle(...stack) }
  })
}
