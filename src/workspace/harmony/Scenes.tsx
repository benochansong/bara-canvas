import type { Harmony, Handle } from '../../core/chroma/harmony/model'
import { output, ratios } from '../../core/chroma/harmony/rules'
import { simulate, type Vision } from '../../core/chroma/harmony/analysis'
import { hex } from '../../core/chroma/text'
export function paint(s: Harmony, m: Vision) {
  const swatch = (c: Handle) => hex(simulate(output(s, c), m), true)
  const get = (role: Handle['role'], index: number, fallback: string) => {
    const c = s.colors.find((c) => c.role === role) ?? s.colors[index]
    return c ? swatch(c) : fallback
  }
  const p = get('primary', 0, '#0055ff'),
    q = get('secondary', 1, p),
    a = get('accent', 2, q),
    bg = get('background', 3, '#101522')
  return {
    p,
    q,
    a,
    bg,
    fg: get('text', 5, '#f7f8ff'),
    b: get('border', 6, q),
    surface: get('surface', 4, p),
    health: get('health', 2, a),
    energy: get('energy', 4, q),
    skin: get('skin', 4, '#eab691'),
    list: s.colors.map(swatch),
  }
}
export function Scene({ s, m }: { s: Harmony; m: Vision }) {
  const { p, q, a, bg, fg, b, surface, health, energy, skin, list } = paint(s, m)
  const mark = (
    <g>
      <path fill={p} d="M0 60 34 0H53L19 60Z" />
      <path fill={q} d="M25 60 50 16 60 34 45 60Z" />
      <path fill={a} d="M52 60 64 40 76 60Z" />
    </g>
  )
  const title = (
    <text x="0" y="0" fontWeight="800" fontSize="33" letterSpacing="4" fill={fg}>
      VANTA
    </text>
  )
  const ratiosList = ratios(s.colors.map((c) => c.weight))
  let art
  switch (s.scene) {
    case 'strip':
    case 'blocks':
      art = list.map((fill, i) =>
        s.scene === 'strip' ? (
          <rect
            key={i}
            x={ratiosList.slice(0, i).reduce((a, b) => a + b, 0) * 4}
            width={ratiosList[i]! * 4}
            height="120"
            fill={fill}
          />
        ) : (
          <rect
            key={i}
            x={6 + (390 / list.length) * i}
            y="10"
            width={390 / list.length - 5}
            height="100"
            rx="6"
            fill={fill}
          />
        ),
      )
      break
    case 'brand':
      art = (
        <>
          <rect x="34" y="14" width="149" height="92" rx="5" fill={fg} />
          <g transform="translate(83 38) scale(.7)">{mark}</g>
          <rect x="198" y="14" width="168" height="92" rx="5" fill={q} />
          <g transform="translate(215 59) scale(.68)">{title}</g>
          <path d="M215 76h81" stroke={a} strokeWidth="3" />
        </>
      )
      break
    case 'logo':
      art = (
        <>
          <g transform="translate(72 30)">{mark}</g>
          <g transform="translate(170 69)">{title}</g>
          <path d="M172 80h132" stroke={b} />
        </>
      )
      break
    case 'website':
      art = (
        <>
          <rect x="22" y="8" width="356" height="104" rx="5" stroke={b} fill={surface} />
          <path fill={q} d="M195 112 313 23 378 86V112Z" />
          <circle fill={a} cx="314" cy="43" r="22" />
          <path fill={p} d="M243 112 378 46V112Z" />
          <g transform="translate(46 57) scale(.7)">{title}</g>
          <rect x="46" y="72" width="69" height="18" rx="9" fill={a} />
        </>
      )
      break
    case 'mobile':
      art = [0, 1, 2].map((i) => (
        <g key={i} transform={'translate(' + (65 + i * 100) + ' 7)'}>
          <rect width="70" height="106" rx="10" fill={[surface, p, q][i]} stroke={b} />
          <circle cx="35" cy="37" r="18" fill={[p, q, a][i]} />
          <path d="M12 67H58M17 74H53" stroke={fg} strokeWidth="2" />
          <rect x="14" y="85" width="42" height="10" rx="5" fill={a} />
        </g>
      ))
      break
    case 'hud':
      art = (
        <>
          <path d="M38 22H362L334 96H69Z" fill={surface} stroke={p} strokeWidth="2" />
          <path d="M64 58 94 28 124 58 94 88Z" fill={p} stroke={b} />
          <path d="M94 45V71M81 58H107" stroke={fg} strokeWidth="6" />
          <path d="M137 42H331L326 54H137Z" fill={health} />
          <path d="M137 63H280L275 75H137Z" fill={energy} />
          <text x="288" y="74" fill={fg} fontSize="12">
            LV 24
          </text>
        </>
      )
      break
    case 'armor':
      art = (
        <g transform="translate(200 0)" stroke={b}>
          <path d="M-110 120 -89 65 0 42 89 65 110 120Z" fill={p} />
          <path d="M-33 13H33L28 53 0 77 -28 53Z" fill={skin} />
          <path d="M-38 42 -29 4H29L38 42 0 30Z" fill={q} />
          <path d="M-110 102 -100 54 -46 48 -62 81Z M110 102 100 54 46 48 62 81Z" fill={q} />
          <path d="M0 75 18 93 0 114 -18 93Z" fill={a} />
        </g>
      )
      break
    case 'exterior':
      art = (
        <>
          <path fill={p} d="M31 106V42L152 13 267 42V106Z" />
          <path fill={q} d="M146 106V49H366V106Z" />
          {[58, 102, 173, 216, 259, 302].map((x) => (
            <rect
              key={x}
              x={x}
              y="63"
              width="31"
              height="43"
              fill={surface}
              stroke={b}
              strokeWidth="4"
            />
          ))}
          <path d="M137 48H375" stroke={a} strokeWidth="7" />
          <path d="M0 108H400" stroke={fg} strokeWidth="4" />
        </>
      )
      break
    case 'interior':
      art = (
        <>
          <rect width="400" height="97" fill={p} />
          <path d="M65 0V60" stroke={b} />
          <path d="M29 60 47 31H83L101 60Z" fill={a} />
          <rect x="135" y="31" width="202" height="72" rx="15" fill={q} />
          <rect x="117" y="71" width="238" height="29" rx="9" fill={surface} stroke={b} />
          <path d="M169 44h38V78H169Z" fill={a} />
          <circle cx="286" cy="56" r="22" fill={fg} />
        </>
      )
      break
    case 'package':
      art = [0, 1, 2].map((i) => (
        <g key={i} transform={'translate(' + (87 + i * 80) + ' 5)'}>
          <rect width="64" height="108" fill={[p, fg, q][i]} />
          <path d="M0 8H64M0 99H64" stroke={b} strokeWidth="2" />
          <circle cx="32" cy="54" r="24" fill={bg} />
          <g transform="translate(19 43) scale(.35)">{mark}</g>
          <path d="M17 88H47" stroke={a} strokeWidth="3" />
        </g>
      ))
      break
    case 'poster':
      art = (
        <>
          <circle cx="290" cy="55" r="49" fill={a} />
          <path d="M0 115 131 75 158 92 265 41 400 108V120H0" fill={p} />
          <path d="M0 120 180 93 332 66 400 91V120" fill={q} />
          <g transform="translate(35 62)">{title}</g>
        </>
      )
  }
  return (
    <svg className="hm-scene" data-scene={s.scene} viewBox="0 0 400 120" style={{ background: bg }}>
      {art}
    </svg>
  )
}
