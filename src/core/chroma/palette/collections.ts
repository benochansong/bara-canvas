import { fromHex } from '../text'
import { palette, swatch, type Palette } from './model'
const lists = [
  {
    category: 'Architecture & Interior',
    tag: '건축 인테리어',
    roles: 'Concrete|Stone|Wood|Glass|Fabric|Metal',
    rows: [
      ['Modern Concrete', 'ACAEAC 717978 B38562 7EA6AC E5E3DD 343E42'],
      ['Scandinavian Home', 'F5F4ED D7D6CF CE9D6F B6D8DA 91A699 545C61'],
      ['Warm Natural Wood', 'DECAAD B89978 994B24 7EACA0 FCF0D6 473832'],
      ['Urban Industrial', '555453 383A40 9A6543 467F8D AB9071 262D30'],
      ['Luxury Marble', 'F4EEDD B8B0A2 53453A B1CECC DBD7CE B69558'],
      ['Minimal White', 'FAFAFA D6DDE0 DCCAB7 E4F0F5 F7F5EE 848789'],
      ['Classic European', 'D4BB99 897965 663D31 416368 7A2938 A98448'],
      ['Korean Traditional', 'DDC5A1 716A65 913929 236B69 284F46 233132'],
      ['Desert Architecture', 'D79864 B06943 864732 66A3AD FFEBC8 493830'],
      ['Midnight Architecture', '1C2532 424B58 866552 255777 D3C3B0 B68D53'],
    ],
  },
  {
    category: 'Game Character',
    tag: '게임 캐릭터',
    roles: 'Main Costume|Secondary Costume|Armor|Skin|Hair|Shadow|Highlight|Effect|Emission',
    rows: [
      ['Dark Knight', '1A2230 462D4D 5D6887 985942 231B21 090E1C C7D7EC 7559CE A887FF'],
      ['Holy Guardian', 'ECE1B9 355F97 E0B257 D18A62 74412D 242236 FFFDE6 99DBFF FFE584'],
      ['Crimson Warrior', '9B132A 490E24 7B5458 794331 150D14 270F18 F6D5AF F3572E FFAD56'],
      ['Ice Sorcerer', '5397DE 243579 AED6ED E6B897 E3F3FB 162640 FAFFFF 7FDFFD B2FDF5'],
      ['Forest Ranger', '2B5838 78643C 9C8659 B97146 41261D 162A23 EADBAA 85AE39 C3EF66'],
      ['Cyber Assassin', '252440 0D585F 46465B 693D36 101623 0C0F1A 8CDDE7 E945BD 2CFDEA'],
      ['Desert Nomad', 'B6793C 8E412C C79854 7A4227 241713 42231A FCE6B2 169A9A 51FFF5'],
      ['Ancient Samurai', '64202C 1E3247 413944 E7A276 1C1415 1D1114 DCB869 BD4941 FD7457'],
      ['Space Commander', '173063 803346 9BAAC1 543225 181422 0A1729 E3F2FB 568DF1 65FBFF'],
      ['Shadow Hunter', '30273E 3F364C 58546D B08067 241C25 15111A CBACC5 B33668 FA5886'],
    ],
  },
  {
    category: 'Game UI',
    tag: '게임 인터페이스',
    roles: 'Health|Energy|XP|Primary|Highlight|Disabled|Icon|Warning|Background|Text',
    rows: [
      ['Cyber Neon', 'FF3166 1DD4FE 9C72FE 712EDA 01FBAB 55507C F0E6FF FEC239 090926 F5FAFF'],
      [
        'Tactical Military',
        'CF543F 78A7BE CBA74C 596A43 ACC68D 636755 EDEBD8 F1914D 151C18 EFF8D5',
      ],
      ['Fantasy RPG', 'AC293A 397ADB C3A037 63397A DACA88 64564D F3DAAB F86A33 160F22 FFF3CD'],
      ['Space Interface', 'E74982 28CFEC CF70F3 35619F 9DE8F1 485472 F5FBFF E6A139 070E24 ECFAFF'],
      ['Racing Dashboard', 'F02B2D 3686F2 F8DE29 D0281B FFFA86 595C64 E2EAF4 FF8939 151619 FFFFFF'],
      ['Arcade Retro', 'F93282 5455EC 17DBA1 C228B1 FFF44D 605D7A FFDFF9 FFA461 271247 FFF4DF'],
      ['Steampunk', 'AE3928 379187 D8AC54 99582C EDC882 685346 FDE9CA FF9E41 251913 FCE3AA'],
      ['Horror Interface', 'CB2825 447481 9B955C 693D3B C6855A 514748 DABEB2 EF663C 160D11 F2DCD6'],
      ['Sci-Fi Blue', 'EA4068 239DFA 10CCC1 204EBA 58CFF5 495B86 CCE6FF FFA031 091532 F1FBFF'],
      ['Premium Gold', 'C03C50 317CC4 C49432 986323 F4D98E 635D54 FCE8BA F79636 151312 FFF8DB'],
    ],
  },
  {
    category: 'Cinematic',
    tag: '영화 영상',
    roles: 'Shadow|Midtone|Highlight|Accent|Atmosphere|Skin Reference',
    rows: [
      ['Teal and Orange', '092937 187277 FBC683 ED692C 92C3B7 D48252'],
      ['Cold Winter', '142B43 537593 D2E8ED 7BB9D4 A0BBC7 BD836E'],
      ['Golden Hour', '442335 BE5638 FFDF87 F8A22D E8B389 E8A579'],
      ['Neo Noir', '160B24 452A64 FED0E3 F52579 3A6086 B76B79'],
      ['Dark Thriller', '0E1112 37474A B3BDA9 A53025 606F70 945749'],
      ['Vintage Film', '332E26 91744F EED59F A74434 859278 CC9569'],
      ['Dream Sequence', '4A4675 A495D8 FFEBF2 F38EA6 A5E2DE F1BEAC'],
      ['Desert Cinema', '4D251A AD5029 F7D79D CF732B 8FADAC C37D51'],
      ['Moonlight', '0A1430 2F4D77 ABC8EB 6789CE 617790 9B797E'],
      ['Apocalypse', '271D18 655D39 F1BE61 C94019 97844A 935635'],
    ],
  },
  {
    category: 'Nature & Seasonal',
    tag: '자연 계절',
    roles: 'Primary|Secondary|Accent|Shadow|Midtone|Highlight',
    rows: [
      ['Spring Blossom', 'EE9DAF 9FBD72 D64D7C 563F44 F7C1C7 FFF4E5'],
      ['Summer Ocean', '027DBC 00B5BA FFC357 062F5C 79D9E5 EFFAF4'],
      ['Autumn Forest', 'A33221 C9732F E5AD45 392B1D 73602D F6DB9B'],
      ['Winter Snow', '9AB8CE 6F96AE CDDCEC 1D4057 DDEAF1 FCFFFF'],
      ['Deep Sea', '104F73 008682 4AD8B5 030F26 1D7595 A2E3DF'],
      ['Tropical Rainforest', '09654C 85A138 F59C32 112D25 2DA469 CFDF89'],
      ['Sunset Sky', 'D33B58 644398 FA9744 331F58 EE7687 FFE5A2'],
      ['Mountain Mist', '679789 62838A C3BE97 284046 97AEA2 EDF3E9'],
      ['Volcano', 'AA2810 543638 F17A13 1F1B27 D74D1B FAD058'],
      ['Aurora Night', '13B990 474AA6 C875EA 0E193A 378CA7 A2FFDE'],
    ],
  },
  {
    category: 'Branding',
    tag: '브랜딩',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Harbor Office', '123959 336D88 F16E3A F4E8DD D9E3E6 0B2341'],
      ['Mint Station', '128375 0D534A FFAB58 F1FCFB C7EDE2 0E3538'],
      ['Copper Letter', 'AC5833 77412A D3A249 FAEDDA ECD3B9 321E17'],
      ['Orchid Press', '743395 B45C98 E3A355 FBF4FC E6CEEA 291335'],
      ['Canvas Works', '1733BD 00809C F87063 F9F6F1 E3EBFA 11182C'],
    ],
  },
  {
    category: 'Web Design',
    tag: '웹 디자인',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Inbox', '305FED 88ABFF 16B491 F7F9FD D9E4FD 16244A'],
      ['Cloud Monitor', '099C98 0D6377 8BC73E 082433 163849 D7F6FD'],
      ['Cookbook', 'E64D29 5B902F FFBC46 FFF7E9 F9DEBF 392A17'],
      ['Travel Notes', '268EC6 59CCBE FC7850 F3FAFC DAF4FB 11364B'],
      ['Night Editorial', '9979E4 675887 EE977C 131420 27273A F3EEF9'],
    ],
  },
  {
    category: 'Illustration',
    tag: '일러스트',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Ink Wash', '2B4754 7F999C B7583D F8F4E5 CBD4CF 242931'],
      ['Paper Crane', 'C13B43 2C78A3 EDB041 FFF5D8 E2CCAB 422533'],
      ['Peach Hill', 'ED906F B5C577 E7BE46 FDE7BD EFC49A 753C3D'],
      ['City Sketch', '293E6D C5566B F78834 EFD6A7 A9BECA 14172B'],
      ['Coral Reef', 'FA595F 1EA8BA F6DC5D E0FAF0 7FC5C3 10384A'],
    ],
  },
  {
    category: 'Photography',
    tag: '사진',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Blue Hour', '264774 637089 FF9567 071531 444B71 F1D5BB'],
      ['Wet Asphalt', '333744 677680 B69F8C 101922 46585F CEE1E4'],
      ['Cafe Window', '8A5B40 CA9055 E0BB85 33261D 644936 FFF1D4'],
      ['Pine Trail', '214E39 809750 C6AB6C 11221C 52624A F6EBBA'],
      ['Flash Portrait', 'CF7584 6A788A F7C285 361F38 8B495C FFEDDD'],
    ],
  },
  {
    category: 'Fashion',
    tag: '패션',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Denim Day', '275780 5686B0 C78143 E8E2CF A3BBCE 152B42'],
      ['Sienna Linen', 'A04E31 C07C56 54725E F1DEB9 D6B692 4A2A20'],
      ['Silk Lilac', 'A993BD 857097 DCC865 F6E7F5 D3BDD3 34223F'],
      ['Citrus Run', 'C9DD25 187D6C F34939 F7F6EB DAECA9 173326'],
      ['Atelier', '231E25 65314B B58166 F9EEDF C8AD9B 130D17'],
    ],
  },
  {
    category: 'Jewelry',
    tag: '주얼리',
    roles: 'Shadow|Midtone|Highlight|Material|Accent|Background',
    rows: [
      ['Gold', '654118 D3A135 FFF4B8 996726 F6D361 241A12'],
      ['Silver', '444957 A9B4C3 F8FCFF 707887 DFE6EE 1D222C'],
      ['Rose Gold', '69332B D28B78 FFE7D5 965447 F4BCA6 402A30'],
      ['Platinum', '414B50 A6B8B8 EFFBF9 647678 D6E1E2 202D30'],
      ['Emerald', '003C2C 078558 A7FED0 046A4A 2AD495 04251F'],
      ['Sapphire', '071752 1844B5 A8D7FF 112981 4178DA 091334'],
      ['Ruby', '56071B B61739 FFB6B4 8B0B2D ED3861 300818'],
      ['Diamond', '526884 B9DAF0 FFFFFF 7FA1BF DAF4FC 253143'],
    ],
  },
  {
    category: 'Material Design',
    tag: '소재',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Slate Tile', '4A535A 6E7982 B9BCB2 192832 343B43 E3E6DC'],
      ['Leather', '794029 B86944 D69D69 301E17 5C3321 F2D3A7'],
      ['Wire Glass', '5395A1 A3D7D5 E9EED8 203941 346372 F4FFFC'],
      ['Ceramic Glaze', '30746D 5AA9A8 E7BC81 16312D 274C48 D7F0DE'],
      ['River Brass', '977021 C69E41 FCE498 39260F 795126 F9EDB9'],
    ],
  },
  {
    category: 'Industrial Design',
    tag: '산업 디자인',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Machine Guard', 'F59E17 454D58 E63B24 242931 7C8791 FBF4DD'],
      ['Dock Crane', 'D64232 26597C F5CF45 172734 516476 ECEDF2'],
      ['Optic Shell', '727782 343643 60C8C3 151723 AAB1BD E5E6EF'],
      ['Electric Tram', '027D64 97B59D F2B22F 0F2524 296153 F4EED3'],
      ['Power Switch', 'E93549 1D3859 718693 091720 485D70 F4F8FA'],
    ],
  },
  {
    category: 'Pastel',
    tag: '파스텔',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Cloud Candy', 'FFAECF A8D4FF FDE78E FFF3FA FAD4ED 603852'],
      ['Milk Tea', 'DCB98C ECCEA9 C79372 FFF5DD F3E3C9 764D32'],
      ['Quiet Garden', 'A6D1A6 E9B9B9 F9DC9F FCF8E9 DDEDC4 3D553A'],
      ['Lilac Frost', 'C9ACEF B7D1EF F4B3D4 F5F0FC E2D1F5 51366C'],
      ['Mint Lemon', '8DDDC3 C7EEA3 FBE792 EFFCF6 E1F4B4 2F594B'],
    ],
  },
  {
    category: 'Monochrome',
    tag: '단색',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Graphite', '666A70 999BA0 C9CBD0 111316 34373C FAFBFC'],
      ['Ultramarine', '345BCB 5979DC A1B8FF 0B153A 1B367E E7EEFF'],
      ['Oxblood', '8D243A BD495E E58899 2B0812 601628 FAD9DF'],
      ['Pine Shade', '166346 34996B 78CCA2 051F17 0D432D D1F1DE'],
      ['Sepia', '945F37 B98758 E5B887 28160D 51301E F8DFBE'],
    ],
  },
  {
    category: 'Neon',
    tag: '네온',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Pulse Track', 'FD286B 22DCF3 FFFF48 0D0827 45134E FEFAFF'],
      ['Acid Rain', 'BCFC29 17C892 F98436 071916 194D3B EAFFC4'],
      ['Laser Bloom', 'FA35C4 922DFF 35F9C5 1C082D 531257 FFDFFB'],
      ['Ion Relay', '1DDEFF 3574FF FE4953 041B2B 073957 D2F6FF'],
      ['UV Club', 'A042FF FC8D21 F7EB31 110922 36205C F5E8FC'],
    ],
  },
  {
    category: 'Earth Tone',
    tag: '흙빛',
    roles: 'Primary|Secondary|Accent|Background|Surface|Text',
    rows: [
      ['Dune Clay', 'B66340 CF9868 778669 F2DEB8 D7B499 502F21'],
      ['Fern Moss', '527043 889051 B88F49 E3E7CC BDB784 283823'],
      ['Ochre Field', 'C18A32 9A5925 75918A F8E6C1 E9C07A 48301D'],
      ['Cedar Bark', '78412B BC7148 838B57 F7DDB6 BF9274 3B221A'],
      ['Stone Basin', '747467 948879 AB7254 F1E6CF C9BFAB 3A372E'],
    ],
  },
  {
    category: 'Brand Examples',
    tag: '브랜드 예제',
    roles:
      'Primary|Secondary|Accent|Background|Surface|Text Primary|Text Secondary|Border|Success|Warning|Error|Information',
    rows: [
      [
        'BARA CANVAS',
        '00CCFF 7B42FF FEC956 151922 222836 FFFFFF B4BFCE 50596F 37C28E EDBB42 FE5961 479DFC',
      ],
      [
        'BARA ENGINE',
        '307AF9 674ADB 58E0CF 111828 202C46 F7FBFF C8D6FC 495879 08D58F E9B938 F24A5D 52CFFF',
      ],
      [
        'BARA STUDIO',
        'D846AC F27B52 8D80FE 210F23 362039 FFF1F9 D5BBD7 805380 52DD9C F5BD41 FF545C 75CCFD',
      ],
    ],
  },
] as const
export const collections: Palette[] = lists.flatMap(({ category, tag, roles, rows }, i) =>
  rows.map(([name, colors], j) => {
    const id = 'collection-' + i + '-' + j,
      brand = category === 'Brand Examples',
      parts = roles.split('|')
    const chips = colors.split(' ').map((code, k) => {
      const role = parts[k]!
      const item = swatch(fromHex('#' + code), name + ' · ' + role, role)
      return {
        ...item,
        id: id + '-' + k,
        createdAt: 0,
        updatedAt: 0,
        weight: [45, 25, 15][k] ?? 5,
        tags: [tag, role],
      }
    })
    return {
      ...palette(name, 'user', chips),
      id,
      createdAt: 0,
      updatedAt: 0,
      source: 'BARA',
      scope: 'builtin' as const,
      order: j,
      category,
      tags: [tag, ...name.split(' ')],
      brand,
      description: name + ' · ' + tag + ' / ' + category + (brand ? ' · Example / 예제' : ''),
      guide: brand
        ? 'Use primary for actions, accent for emphasis. 주색은 동작, 강조색은 핵심 정보에 사용합니다.'
        : category + ' · ' + parts.slice(0, 3).join(' / '),
      example: brand
        ? 'Dashboard · Light & Dark / 대시보드 밝은 테마와 어두운 테마'
        : tag + ' · ' + name,
    }
  }),
)
