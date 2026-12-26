import { fromHex } from '../text'
import { type Color, coords, read, mapped, luminance } from '../math'
import { ratio } from '../harmony/analysis'
import { mix } from '../mix'
import { create } from '../gradient/model'
import {
  type Book,
  type Token,
  type Theme,
  empty,
  token,
  theme,
  uniqueName,
  putTheme,
} from './model'
import { Resolver } from './graph'
import { adjust } from './replace'
export const categories = [
  'Professional',
  'Minimal',
  'Modern',
  'Corporate',
  'Luxury',
  'Game UI',
  'Fantasy',
  'Cyberpunk',
  'Cinematic',
  'Architecture',
  'Nature',
  'Pastel',
  'Industrial',
  'Jewelry',
  'High Contrast',
]
export const roles =
  'Primary|Secondary|Accent|Background|Surface|Surface Elevated|Text Primary|Text Secondary|Text Disabled|Border|Divider|Link|Selected|Hover|Active|Focus|Success|Warning|Error|Information|Shadow|Highlight'.split(
    '|',
  )
export const game =
  'Health Mana Stamina Experience Shield Damage Healing Critical Friendly Enemy Neutral Boss Warning Cooldown Selected Disabled Common Uncommon Rare Epic Legendary Mythic'.split(
    ' ',
  )
export const web =
  'Page Background|Navigation|Header|Sidebar|Content|Card|Button|Input|Checkbox|Toggle|Progress|Modal|Tooltip|Notification|Table|Chart|Default|Hover|Active|Focus|Selected|Disabled|Error|Success'.split(
    '|',
  )
export const material =
  'Exterior Wall|Interior Wall|Floor|Ceiling|Window Frame|Door|Furniture|Metal|Wood|Stone|Lighting|Body|Frame|Material|Detail|Logo|Packaging|Base Metal|Gemstone|Reflection|Secondary Stone'.split(
    '|',
  )
export const allRoles = [...new Set([...roles, ...web, ...game, ...material])]
// Background, surface, primary, accent and foreground are individually art-directed.
const rows = `BARA Graphite 161A21 252B35 53BEEC AD94FE EEF4FC
BARA Midnight 0D1426 182748 659FFF 5AE9D2 F0F7FF
BARA Electric Blue 071B45 10336D 26BFFF FCDC76 F8FCFF
BARA Violet 201930 302643 B29BFF F885AA FBEAFF
BARA Pure White FFFFFF F3F5F8 205DDB CD401D 182033
BARA Silver E9EDF1 F8FAFC 465F79 8E4568 242B33
Wash Paper F5F1EA FFFEF8 55483B 9A3929 322F27
Salt Flats E4EEEB FAFFFE 06635B BE5A24 112825
Slate Index F1F2F3 E5EBEF 353960 118072 161A21
Ink Study 171717 272727 F8F8F8 DBC78A E7E7E7
Kiln EEE5DF FFFFFB BB4126 355151 29211C
Transit 181932 202D53 F6FF6A 6ADAF0 EBF4FF
Persimmon FFF7EA FFE4BB C83916 127177 372017
Azulejo E3F0FD FFFFFF 0047C9 E14547 001F4C
Bloom 311527 5D2644 FF8E97 B0FAD4 FFE0F4
BARA CANVAS · Sample EDF5FF FFFFFF 214FA9 9B41CC 152E4B
BARA ENGINE · Sample 12212A 183544 00D2CD F88F5C E5FBFF
BARA STUDIO · Sample FFF1F4 FFFFFF 943677 3563D4 402345
Ledger F1F7F2 FEFFFB 005B37 99530C 14301A
Maritime E4F2FA F2FEFF 17507C 9A3844 0A293C
BARA Royal Gold 201A13 362C23 EEC678 E1B0A4 FFF8E6
BARA Rose Gold 362421 533735 EFB3A3 D4DFD6 FFF1EA
BARA Platinum 2A2C30 41464C DCE5F0 B8CBEC FFFFFF
BARA Obsidian 0E0D10 242126 BEA0DD EBD4A0 F2EDF4
Velvet 320D19 501B30 FEC295 CF9CB1 FFF8F4
BARA Tactical 161C17 273129 CBED74 F68B36 F0F3D9
BARA Inferno 180F14 39191C FF773A FDDD4F FFEDE2
BARA Frost 0C1E31 173958 94E9FF D9DAFF EDFDFF
Checkpoint 202533 323655 54F2AA FFDB25 E8F3FF
Siege 252026 453336 FFB583 FC777A FCE8DE
BARA Dark Knight 100F1A 262433 A69DD7 E9605C E6E3F5
BARA Arcane 211136 3A2060 DC94FF 6DFAEE F8DDFF
BARA Legendary 241839 3F284F FAD067 E198FF FFF2CE
Runestone 183333 28504E 91F4C7 E79C69 E9FFFA
Sunken Court 071B2B 142850 79A0FF F7DAA2 D6F6FC
BARA Cyber Neon 090622 220D47 2FFFE9 FF2692 F3ECFF
BARA Galaxy 10102C 282553 A27BFF 46E8FF EEE0FF
Ultra 16092A 370F4B F642FA C5FA24 F7D4FF
Acid Rain 031C22 093844 C1F51C F74882 F3FFBD
Broadcast 100A11 311321 FF5064 7BE8FF FFF3EE
Tungsten 211915 3B2C22 F1A755 52ACBA EEDCC6
Night Train 172029 243847 5BB0B4 EBB38C DDEAE8
Lost Signal 13201F 253431 C3BD9B C85B48 ECE3D9
Dune Light F5DDBF FFF1D7 814127 126167 452D25
Argent Noir 141619 212729 BBC4C9 B88672 EAE9E4
Travertine E8DDD0 FFFBF1 825532 506759 3B342E
Clay House F5E6D8 F7F3EE 9C4637 686F42 372827
Curtain Wall DEEAF0 F4FBFF 315677 9B5331 192E40
Concrete D0D2CE E5E7E2 474F56 864833 252625
Courtyard E4E6D7 FFFFF9 355B49 B95B35 25302C
Moss 0E261F 1C3D2F A6DF74 E6C36F E6ECD5
Lagoon D9F5ED F5FFFF 047879 B84247 093E3F
Tide Pool 072635 133F51 46CDC4 E9976E D8FFF5
Blood Orange FFF1D6 FFF9ED B8331D 486949 451B1F
Heather 2A2435 43384D D9B7EA A5D492 FDF7FF
Lemon Ice FFF6C2 FFFBE8 755610 5084B2 342F23
Sorbet FDE6EE FFF7F9 A54068 00866C 541C32
Cloud Glass DDEEFF F5FAFF 486DAA A64279 242F4C
Lilac Field EEE5FE F9F6FF 714C9A 43805C 40245A
Mint Foam D6F5E8 F7FFF9 266653 914D39 12372D
BARA Titanium 222A33 354352 A9CAE5 F3B770 F1F4F7
BARA Carbon 111619 1B2227 D8E0E1 F9B636 F8FAFB
Foundry 2B2422 45332D FD8C45 8AC7DC EEE3D9
Switchgear F9C632 FFE67F 242D33 8E2517 12181A
Brushed Zinc E0E3E5 FBFEFF 445E70 B03827 23272B
BARA Emerald 071F1B 103B30 46E6AD EFD180 E0FFF3
BARA Sapphire 0C1735 182B5B 719FFF F4DCB6 E7F0FF
Pearl F6F1EA FFFBF9 745273 417F85 4D4350
Ruby 250914 4A1028 FF548A ECC978 FFE9EF
Amber 2E1B09 512B10 FFB946 BAE4E3 FFF2CD
Signal Black 000000 101010 FFFF00 00FFFF FFFFFF
Signal White FFFFFF F7F7F7 000086 820023 000000
Deep Navy 000825 051537 92FFDE FFE784 FFFFFF
Terminal 010E09 0F1F14 89FF8F FFF087 F7FFF8
Beacon 1C0020 320139 FFD49A 70EEFF FFFAFF`
export const presets = rows.split('\n').map((s, i) => {
  const fields = s.split(' '),
    colors = fields.splice(-5).map((v) => fromHex('#' + v))
  return { name: fields.join(' '), category: categories[Math.floor(i / 5)]!, colors }
})
export type Preset = (typeof presets)[number]
function values(p: Preset) {
  const [bg, s, a, x, text] = p.colors as [Color, Color, Color, Color, Color],
    dark = luminance(bg) < 0.3
  const blend = (c: Color, d: Color, k: number) => mapped(mix(c, d, k))
  const result = [
    a,
    blend(a, x, 0.55),
    x,
    bg,
    s,
    blend(s, text, 0.09),
    text,
    blend(text, s, 0.28),
    blend(text, s, 0.56),
    blend(s, text, 0.3),
    blend(s, text, 0.18),
    a,
    blend(s, a, 0.3),
    blend(a, text, 0.2),
    blend(a, bg, 0.2),
    x,
    ...(dark
      ? ['59e3ac', 'ffbf58', 'ff6e80', '76befb']
      : ['067653', '8e4a00', 'bc2039', '185cbb']
    ).map((v) => fromHex('#' + v)),
    fromHex('#0006'),
    fromHex('#fffc'),
  ]
  return new Map(roles.map((role, i) => [role, result[i]!]))
}
const targets: Record<string, number> = {
  Navigation: 4,
  Header: 4,
  Sidebar: 5,
  Content: 6,
  Card: 4,
  Input: 5,
  Toggle: 16,
  Progress: 2,
  Modal: 5,
  Tooltip: 6,
  Notification: 17,
  Table: 4,
  Chart: 1,
  Disabled: 8,
  Health: 18,
  Mana: 19,
  Stamina: 16,
  Experience: 2,
  Shield: 19,
  Damage: 18,
  Healing: 16,
  Critical: 17,
  Friendly: 16,
  Enemy: 18,
  Neutral: 7,
  Boss: 18,
  Cooldown: 8,
  Common: 7,
  Uncommon: 16,
  Rare: 19,
  Epic: 1,
  Legendary: 17,
  Mythic: 2,
  'Exterior Wall': 4,
  'Interior Wall': 5,
  Floor: 9,
  Ceiling: 3,
  'Window Frame': 6,
  Door: 1,
  Furniture: 2,
  Metal: 7,
  Stone: 9,
  Lighting: 21,
  Body: 4,
  Frame: 9,
  Material: 1,
  Detail: 2,
  Packaging: 4,
  'Base Metal': 1,
  Reflection: 21,
  'Secondary Stone': 2,
}
const extra = allRoles.slice(roles.length)
export function starter() {
  const b = empty(),
    colors = values(presets[4]!)
  for (const [role, c] of colors)
    b.tokens.push(
      token(
        'color.' + role.toLowerCase().replaceAll(' ', '.'),
        c,
        role === 'Primary' ? 'Primitive' : 'Variable',
        role,
      ),
    )
  const alias = (name: string, role: string, parent: Token, kind: 'Semantic' | 'Component') => {
    const v = token(name, parent.color, kind, role)
    v.derive = { base: parent.id, op: 'Alias', amount: 0 }
    b.tokens.push(v)
    return v
  }
  const action = alias('action.primary', 'Primary', b.tokens[0]!, 'Semantic')
  alias('button.primary.background', 'Button', action, 'Component')
  for (const role of extra) {
    if (role === 'Button') continue
    const name =
      (game.includes(role) ? 'game.' : web.includes(role) ? 'ui.' : 'material.') +
      role.toLowerCase().replaceAll(' ', '.')
    const v = alias(
      name,
      role,
      b.tokens[role === 'Page Background' ? 3 : (targets[role] ?? 0)]!,
      'Component',
    )
    if (role === 'Epic' || role === 'Mythic' || role === 'Wood') {
      v.derive = undefined
      v.color = fromHex(role === 'Epic' ? '#af64ff' : role === 'Wood' ? '#b98856' : '#ff4b9b')
    }
  }
  const g = create('Action', [b.tokens[0]!.color, b.tokens[2]!.color])
  b.gradients.push({
    g,
    stops: g.colorStops.map((s, i) => ({
      path: 'stop:' + s.id,
      token: b.tokens[i * 2]!.id,
      fallback: s.color,
    })),
  })
  const light = theme('Light', 'Light')
  b.themes.push(light)
  b.active = b.defaultTheme = light.id
  const dark = install(b, { ...presets[0]!, name: 'Dark' }, 'Dark')
  return {
    ...install(dark, { ...presets[70]!, name: 'High Contrast' }, 'High Contrast'),
    active: light.id,
  }
}
export function install(b: Book, p: Preset, mode?: Theme['mode']) {
  const map = values(p),
    t = theme(
      uniqueName(p.name, b.themes),
      mode ??
        (p.category === 'Game UI'
          ? 'Game'
          : p.category === 'High Contrast'
            ? 'High Contrast'
            : p.category === 'Cinematic'
              ? 'Cinematic'
              : p.category === 'Corporate'
                ? 'Brand'
                : luminance(p.colors[0]!) < 0.3
                  ? 'Dark'
                  : 'Light'),
    )
  t.category = p.category
  t.tags = [p.category, t.mode]
  t.source = 'BARA CHROMA'
  t.description =
    p.category +
    ' · ' +
    p.name +
    ' / ' +
    t.mode +
    ' · ' +
    (p.name.includes('Sample') ? 'Example brand' : 'Primary → Accent')
  for (const v of b.tokens)
    if (!v.locked && !v.brand && !v.derive && map.has(v.role))
      t.values.push({ token: v.id, color: map.get(v.role)! })
  return { ...putTheme(b, t), active: t.id }
}
export const conversions = [
  'Light',
  'Dark',
  'High Contrast',
  'Monochrome',
  'Cool',
  'Warm',
  'Muted',
  'Vibrant',
] as const
export function readable(c: Color, bg: Color, min = 4.5) {
  if (ratio(c, bg) >= min) return c
  const [l, k, h] = coords(c, 'oklch'),
    dark = ratio(fromHex('#fff'), bg) > ratio(fromHex('#000'), bg)
  let out = c
  for (let i = 1; i <= 32; i++) {
    out = mapped(
      read('oklch', [l + (((dark ? 1 : 0) - l) * i) / 32, k, h], c.a + ((1 - c.a) * i) / 32),
    )
    if (ratio(out, bg) >= min) break
  }
  return out
}
export function convert(b: Book, kind: (typeof conversions)[number], preserve = true) {
  const r = new Resolver(b),
    t = theme(
      uniqueName(kind, b.themes),
      kind === 'Light' || kind === 'Dark' || kind === 'High Contrast' ? kind : 'Custom',
    )
  t.parent = b.active
  const base = b.tokens.find((p) => p.role === 'Background')
  const old = base ? r.resolve(base.id).color : fromHex('#fff')
  const dark = kind === 'Dark' || (kind === 'High Contrast' && luminance(old) < 0.35)
  const tonal = t.mode !== 'Custom'
  const lift = (c: Color, l: number) => {
    const [, k, h] = coords(c, 'oklch')
    return mapped(read('oklch', [l, Math.min(k, 0.055), h], c.a))
  }
  const bg = tonal ? lift(old, kind === 'High Contrast' ? Number(!dark) : dark ? 0.16 : 0.98) : old
  for (const v of b.tokens) {
    if (v.locked || (v.brand && preserve) || r.value(v.id)?.derive) continue
    const a = r.resolve(v.id).color,
      role = v.role
    let c = a
    if (!tonal)
      c = adjust(
        c,
        kind === 'Warm' || kind === 'Cool' ? 'Temperature' : 'Chroma',
        kind === 'Warm'
          ? 0.45
          : kind === 'Cool'
            ? -0.45
            : kind === 'Muted'
              ? -0.55
              : kind === 'Vibrant'
                ? 0.55
                : -1,
        c,
      )
    else if (role === 'Background') c = bg
    else if (role.startsWith('Surface'))
      c = lift(c, (dark ? 0.24 : 0.93) + (role === 'Surface' ? 0 : 0.04))
    else if (
      role.startsWith('Text') ||
      [
        'Primary',
        'Secondary',
        'Accent',
        'Link',
        'Border',
        'Error',
        'Warning',
        'Success',
        'Information',
      ].includes(role)
    )
      c = readable(c, bg, role.startsWith('Text') ? (kind === 'High Contrast' ? 7 : 4.5) : 3)
    t.values.push({ token: v.id, color: c })
  }
  return { ...putTheme(b, t), active: t.id }
}
