import { fromHex } from '../text'
import { create, kind, type Definition } from './model'
// Each row gives the dark, body and light inks. Reflective materials use
// additional highlights and a narrow discontinuity on the far side.
const catalog: Record<string, string> = {
  Basic:
    'Graphite 000000 777777 FFFFFF|Paper FFFFFF B7C2CE 141E2B|Crimson 570513 CE2553 FFD4DA|Azure 12224E 175EFF 92EAFF|Leaf 14271D 35B55A E2F5AC|Lemon 923A05 FFCC11 FFFDA0|Violet 2E0763 9041E0 E2C9FF|Ink Fade 1A2635 283947 4D607D',
  Natural:
    'Moss 182211 777B38 DFD48A|Cedar 281309 995836 D8AB83|Meadow 0E442E 96BE51 EDF0AC|Tundra 20484C A5B3A7 F1E6D7|Peat 241920 564434 9F7D51|Pine 021F22 145849 9FC788|Clay 712D27 C6724B FFE1A6|Orchid 531041 B06C9A F6CAE7',
  Sky: 'Bluebird 005DB0 57BEEF B5EFFF|Cirrus 344ACB 96CBE9 FFFDF8|Monsoon 1E304A 5C677A C2DBD2|After Rain 31446C 779ECA FCF8DE|Twilight 1F1944 64497E F49387|Airglow 161541 279697 B4F5DE|Winter Noon 697790 C3D4E3 F9FBFF|Morning Mist 879EBC EEDAC3 FDF9EA',
  Ocean:
    'Ocean Depth 000D21 00497F 00B6AE|Lagoon 045672 2CCCD2 C5F7BE|Surf 00378D 00AFDA F3F9FD|Kelp 022F31 006C61 E7D874|Atoll 0E74B3 80E5D9 EED397|Coral Bay 18415A DE6471 F9D4AE|Foam 446986 B2E7F4 FFFAF3|Abyss 010313 092034 003B49',
  Sunset:
    'Solar Flare 9E122F F68529 FFFBC0|Last Light 2B1244 E85544 FFB46C|Embers 4E1309 E64C24 FFEAA0|Dusk Rose 392B61 C45880 EDA8A4|Alpenglow 29295B EF806F FFE9C9|Peach Veil C0516C FCB491 FFEDCD|Mauve Sun 712769 D8798A FFE1B1|Horizon 225275 E47545 FFD88E',
  Neon: 'Laser 132133 00FECD D8FFFF|Hot Pink 450144 F306A0 FFDFFF|Electric 080845 004BFB 00F6FB|Blacklight 13061F A423EA FF83FB|Lime Sign 0C2F11 98FF1C EFFFB0|Taxi 391602 FFA400 FFF476|Tulip 560630 FF3046 FF8A4D|Ionic 270D66 0B96FF 65FAFC',
  Cyberpunk:
    'Cyber HUD 101434 00DCD9 75FBFF|Underpass 160826 D81F67 03DDDD|Rain City 180935 2149D4 FF15B4|Arcade 270655 FA268B FDF367|Hologram 153576 45E3E5 F8B9FB|Circuit 120F20 9581FF C4FF00|Synthetic 022036 D45CE7 F6CEEC|Datastream 101620 009A79 DFFF72',
  Metallic:
    'Chrome 18202C 93A9BA F9FEFF|Titanium 1E1924 787783 E7E1E0|Copper 482016 BB643F FFE2BF|Bronze 3A2414 906034 FFDE8A|Black Steel 080912 323643 B8BFC6|Blue Steel 061931 345C85 C2E8FF|Pewter 313634 7B837E E9EBDF|Gunmetal 09141B 4B6170 DFE3E9',
  'Gold & Silver':
    'Polished Gold 603D03 E2A823 FFF8C6|Antique Gold 392407 AB7931 EDD293|Rose Gold 552F2C C68375 FFE1D5|White Gold 4E493A B6AD91 FFFDEC|Brushed Silver 252932 A6ADB6 F6FAFF|Platinum 262627 BDBEB9 FFFFFA|Champagne 685343 E1C697 FFFFE9|Electrum 4D441E CABF6D FDFDCD',
  Jewelry:
    'Ruby 2D0014 D30838 FFD0DA|Sapphire 060C43 153FD5 A8EBFF|Emerald 00372B 00A667 A9EBD9|Amethyst 300C53 8E43C3 EAC2FF|Diamond 496285 CADAEE FFFFFF|Aquamarine 004658 61E5D8 EDFFFF|Amber 672700 EB8403 FFF3AB|Opal 614498 94FFDD FFD8FA|Black Diamond 080C16 343442 B0BBDF|Crystal 15284F 7599FA E4FEFF',
  Cinematic:
    'Golden Hour 33130E CB7624 FFF1C4|Teal and Orange 001F31 00797A F58A47|Midnight Blue 040C20 1A3856 447FA1|Neo Noir 100826 712472 FB3079|Desert Sunset 4C1F22 E06739 FCD78A|Arctic Winter 13293F 7BA8CC F3FFFA|Dream Sequence 382037 BA8DCE FFDCC3|Dark Thriller 050907 183330 A79E71|Apocalypse 251918 984032 E8B355|Vintage Cinema 32373F BB795D EBD6A8',
  'Game Effects':
    'Mana Energy 070666 0358FF 7DF6FF|Health Energy 590F1D FF3332 FFABA0|Fire Blade 751206 FF7D07 FFFDE0|Ice Blade 123C8A 49E0FF F1FFFF|Thunder Strike 24175A 7951FA FFFFC7|Poison Cloud 112716 5E931A CEFF5E|Holy Light 986329 FEE68E FFFFFF|Dark Magic 09031C 461095 E25FFC|Plasma Beam 35094F EA23DD FFFFF6|Energy Shield 083759 2EA0D7 95FFFD|Explosion Core 89180B FFA121 FFFFF9|Magic Portal 18082A A165E8 79F4EC|Epic Item 361268 955DF7 FFDDFD|Legendary Item 772C07 F8BB28 FFFABF|Soul Spark 083342 29D9AD D2FFB9',
  Pastel:
    'Sorbet FA95A3 FED39A FFF3C0|Mint Milk 76C5B2 BAF1C1 FDFADD|Cotton A69BFF FFB1F7 FEF1F0|Lavender B09BE7 DAD0F8 F3F2FF|Milk Tea CE967E EAC19D FDF5DD|Baby Blue 91AEF5 B5DCFC EFE6EC|Marshmallow F39BC7 F4C5B9 FDF7E8|Pistachio 9ABB8A CEE4A8 F1FAD6',
  Monochrome:
    'Print 0C0C0C 939393 FFFFFF|Charcoal 080808 202020 484848|Matte 323232 666666 B2B2B2|Fog A7A7A7 CACACA EDEDED|Porcelain CACACA F3F3F3 FFFFFF|Zinc 2C2C2C 4A4A4A 979797|Silver Dust 696969 B2B2B2 F8F8F8|Negative F4F4F4 494949 080808',
  Abstract:
    'Iris 310570 00B0B2 FFCD51|Velocity 051055 FF574D FF83CB|Echo 0080FA B7F824 FF3D51|Vortex 1B053C 9432F9 38F7EF|Orbit 112943 E48F49 F6EBC7|Delta 1C4C47 47B18E A3B4FA|Kite 832057 ED6549 47F1FE|Fusion 150D19 F02B92 F9FA4A',
  Glass:
    'Frost 4E697C D3EAFF FAFCFF|Sea Glass 0A534E 69BFA7 DAFFED|Smoked 161A22 525662 CBD0D7|Lacquer 7D0820 ED465B FFF9F6|Pearl 725467 E8BCD3 FFF8EA|Cobalt 062B56 144DC7 A4F0FF|Obsidian 100E1D 221C36 9081C1|Ice Sheet 266676 77D2E5 C1F1FF',
  Architecture:
    'Concrete 544F49 928A80 C6C3BC|Sandstone 825D40 BB9570 EEDABC|Slate 152934 436074 A2B4BF|Limestone 968372 CBBCAA F4EDDE|Oak 512808 AF793F EDBC7F|Atrium 322F39 756654 EDDCC1|Brick 3C2828 934737 D08B55|Travertine 6B5946 B9A084 E7D7BB',
  Luxury:
    'Velvet 1E0413 750F40 C55A68|Onyx 060813 272327 A68A50|Cashmere 6A4C47 B8867D F6DEBC|Silk 734063 B891C1 FFFBFF|Bordeaux 31040B 860D27 D37661|Caviar 01050A 171C25 555547|Porphyry 210D18 A04554 DDA396|Satin 4F3348 EB97B2 FFF3FE',
  Space:
    'Aurora 081C47 13C3A5 B6F270|Deep Space 020412 121B40 425788|Galaxy 040F39 9C409C F0A993|Nebula 26083D 7F38BF 62C6FE|Black Hole 000000 220F2F FF9732|Dust Belt 08101E 5A5463 EDB890|Red Giant 4B0310 A83A0F F3AA37|Pulsar 030329 3034A2 C2EAFF',
  'Fire & Ice':
    'Volcanic Lava 240704 D8220C FFDC49|Furnace 6A0F05 E24A1D FFE190|Glacier 0B253C 349BB7 D3FFFC|Magma 331122 F12931 FF853C|Glowing Coal 1F1214 9D2C15 FDC57C|Polar Night 0B153C 1B61B8 92F1D6|Permafrost 0D4452 46818C B5EFEC|Solstice 154F82 E0EAFF FF7434',
}
export const presets: Definition[] = Object.entries(catalog).flatMap(([folder, lines], i) =>
  lines.split('|').map((row, j) => {
    const parts = row.split(' '),
      [a, b, c] = parts.splice(-3),
      name = parts.join(' ')
    const metal = i === 7 || i === 8 || i === 9,
      glass = i === 15,
      flare = i === 11
    const colors = (
      metal ? [a, b, c, b, a, b, c, b] : flare ? [c, b, a] : glass ? [a, c, b, c] : [a, b, c]
    ).map((v) => fromHex('#' + v))
    const g = kind(
      create(name, colors),
      flare ? 'Radial' : metal ? 'Reflected' : i === 14 ? 'Wave' : 'Linear',
    )
    g.folder = folder
    g.tags = [folder, ...name.split(' ')]
    g.id = 'preset-' + i + '-' + j
    g.origin = 'BARA'
    g.space = metal ? 'linear' : i === 5 || i === 6 ? 'oklch' : 'oklab'
    g.smoothness = (j % 4) * 0.15
    const t = 0.24 + ((i * 3 + j * 7) % 36) / 100
    const positions = metal
      ? [0, t * 0.48, t * 0.93, t, t + 0.018, 0.75, 0.82, 0.999]
      : glass
        ? [0, 0.23, t + 0.12, 1]
        : [0, t, 1]
    g.colorStops.forEach((p, k) => {
      p.position = positions[k]!
      p.midpoint = 0.38 + ((i + j + k) % 6) * 0.05
    })
    if (flare || name === 'Ink Fade') g.opacityStops[1]!.opacity = 0
    if (glass) {
      g.opacityStops[0]!.opacity = 0.18
      g.opacityStops[1]!.opacity = 0.82
    }
    return g
  }),
)
