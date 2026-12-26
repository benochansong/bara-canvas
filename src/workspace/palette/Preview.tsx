import { useState } from 'react'
import { Scene } from '../harmony/Scenes'
import { useNames } from '../harmony/controls'
import { Options, useT } from '../chroma/controls'
import { visions, scenes } from '../../core/chroma/harmony/model'
import { simulate, passes, ratio, type Vision } from '../../core/chroma/harmony/analysis'
import { harmonyOf } from '../../core/chroma/palette/bridge'
import { visible } from '../../core/chroma/palette/model'
import { fromHex } from '../../core/chroma/text'
import { type Props, code } from './common'
const modes = [...scenes, 'cinema'] as const
export function Preview({ p, selected }: Props) {
  const t = useT(),
    name = useNames(),
    [mode, set] = useState<(typeof modes)[number]>('website'),
    [m, view] = useState<Vision>('normal'),
    [ground, bg] = useState('#ffffff'),
    [front, fg] = useState(''),
    [back, paper] = useState('')
  const list = selected.length > 1 ? selected : visible(p)
  if (!list.length) return null
  const s = harmonyOf(p, list),
    colors = s.colors,
    ids = colors.map((c) => c.id)
  const a =
      colors.find((c) => c.id === front) ?? colors.find((c) => c.role === 'text') ?? colors[0]!,
    b =
      colors.find((c) => c.id === back) ?? colors.find((c) => c.role === 'background') ?? colors[1]!
  const mapped = (id: string) => fromHex(code(colors.find((c) => c.id === id)!.color))
  const r = ratio(mapped(a.id), mapped(b.id), fromHex(ground)),
    pass = passes(r)
  const display = (id: string) => colors.find((c) => c.id === id)!.name
  const select = (role: string, index: number) =>
    code(simulate((colors.find((c) => c.role === role) ?? colors[index % colors.length]!).color, m))
  return (
    <>
      <h3>{t('Preview Studio', '미리보기 스튜디오')}</h3>
      <Options
        label={t('Scene', '장면')}
        items={modes}
        value={mode}
        on={set}
        display={(x) =>
          x === 'cinema'
            ? t('Cinematic scene', '영화 장면')
            : x === 'brand'
              ? t('Business card', '명함')
              : name(x)
        }
      />
      <Options label={t('Vision', '색각')} items={visions} value={m} on={view} display={name} />
      {mode === 'cinema' ? (
        <svg viewBox="0 0 400 180">
          <rect width="400" height="180" fill={select('background', 1)} />
          <circle cx="270" cy="60" r="43" fill={select('highlight', 2)} />
          <path d="M0 130 130 33 400 159V180H0Z" fill={select('primary', 1)} />
          <path d="M0 113 177 139 390 66 400 180H0Z" fill={select('shadow', 0)} />
          <rect x="34" y="48" width="78" height="7" fill={select('accent', 3)} />
        </svg>
      ) : (
        <Scene s={{ ...s, scene: mode }} m={m} />
      )}
      <small>
        {t(
          'First 16 or selected colors. Simulation only.',
          '앞 16개 또는 선택 색상으로 모의 표시합니다.',
        )}
      </small>
      <h3>
        {t('Contrast', '대비')} · {r.toFixed(3)} ∶ 1
      </h3>
      <Options
        label={t('Foreground', '전경색')}
        items={ids}
        value={a.id}
        display={display}
        on={fg}
      />
      <Options
        label={t('Background', '배경색')}
        items={ids}
        value={b.id}
        display={display}
        on={paper}
      />
      <label>
        {t('Backdrop', '바탕색')}
        <input type="color" value={ground} onChange={(e) => bg(e.target.value)} />
      </label>
      <div style={{ background: ground }}>
        <div style={{ background: code(b.color), color: code(a.color), fontSize: 28, padding: 10 }}>
          Aa · BARA
        </div>
      </div>
      {pass.slice(0, 4).map((x, i) => (
        <p key={i}>
          {i < 2 ? 'AA' : 'AAA'} {i % 2 ? t('Large', '큰 글자') : t('Normal', '일반 글자')} ·{' '}
          {x ? t('✓ Pass', '✓ 통과') : t('× Fail', '× 미달')}
        </p>
      ))}
      <small>
        {t(
          'Large type starts at 18pt or bold 14pt. Contrast alone does not certify accessibility.',
          '큰 글자는 18pt 이상 또는 굵은 14pt 이상입니다. 대비만으로 접근성을 인증할 수 없습니다.',
        )}
      </small>
    </>
  )
}
