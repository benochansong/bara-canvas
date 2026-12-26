import { useState } from 'react'
import { fromHex, hex } from '../../core/chroma/text'
import { inside } from '../../core/chroma/math'
import {
  analyze,
  passes,
  ratio,
  screen,
  suggest,
  type Vision,
} from '../../core/chroma/harmony/analysis'
import { candidates, initial, moods } from '../../core/chroma/harmony/generator'
import { exportText, formats, paletteImage, type Format } from '../../core/chroma/harmony/export'
import { Options, useT } from '../chroma/controls'
import { Slider, Strip, type Edit, useNames } from './controls'
export function Analyze({ s, send, m }: Edit & { m: Vision }) {
  const t = useT(),
    name = useNames(),
    list = s.colors
  const [fg, setFG] = useState(list.find((c) => c.role === 'text')?.id ?? s.selected),
    [bg, setBG] = useState(list.find((c) => c.role === 'background')?.id)
  const f = list.find((c) => c.id === fg) ?? list[0]!,
    b = list.find((c) => c.id === bg && c !== f) ?? list.find((c) => c !== f)!
  const [ground, set] = useState('#ffffff'),
    [target, change] = useState(4.5),
    [side, adjust] = useState<'foreground' | 'background' | 'both'>('foreground'),
    [keep, lock] = useState(false)
  const [result, show] = useState<{
    id: string
    source: typeof s
    data: ReturnType<typeof suggest>
  }>()
  const g = fromHex(ground),
    a = screen(s, f),
    z = screen(s, b),
    r = ratio(a, z, g),
    ids = list.map((c) => c.id)
  const id = [fg, bg, side, ground, keep, target].join(),
    matches = result?.id === id && result.source === s ? result.data : null
  const display = (id: string) => {
    const c = list.find((c) => c.id === id)!
    return c.name + ' ' + hex(screen(s, c))
  }
  const pass = passes(r)
  return (
    <>
      <h4>{t('Contrast Analyzer', '대비 분석')} · sRGB 8</h4>
      <label>
        {name('foreground')}
        <Options label={name('foreground')} items={ids} value={f.id} display={display} on={setFG} />
      </label>
      <label>
        {name('background')}
        <Options
          label={name('background')}
          items={ids.filter((x) => x !== f.id)}
          value={b.id}
          display={display}
          on={setBG}
        />
      </label>
      <label>
        {t('Final backdrop', '최종 배경')}
        <input type="color" value={ground} onChange={(e) => set(e.target.value)} />
      </label>
      <div style={{ background: ground }}>
        <div className="hm-ratio" style={{ background: hex(z, true), color: hex(a, true) }}>
          Aa · {r.toFixed(3)} ∶ 1
        </div>
      </div>
      <div className="hm-grades">
        {['AA', 'AA ' + t('large', '큰 글자'), 'AAA', 'AAA ' + t('large', '큰 글자'), 'UI'].map(
          (label, i) => (
            <span key={label} className={pass[i] ? 'ok' : ''}>
              {pass[i] ? '✓' : '×'} {label}
            </span>
          ),
        )}
      </div>
      <small>
        {t(
          'Large ≥18 pt or ≥14 pt bold. UI covers essential controls and graphics. Exclusions include logos and inactive controls. This check alone cannot certify accessibility.',
          '큰 글자는 18pt 이상 또는 굵은 14pt 이상입니다. 필수 UI와 그래픽을 검사하며 로고와 비활성 요소 등은 제외됩니다. 접근성 인증용 검사가 아닙니다.',
        )}
      </small>
      <h4>{t('Target contrast', '목표 대비')}</h4>
      <Slider
        send={send}
        label={t('Ratio', '대비 비율')}
        n={target}
        min={1}
        max={21}
        step={0.1}
        on={change}
      />
      {[3, 4.5, 7].map((x) => (
        <button key={x} onClick={() => change(x)}>
          {x} ∶ 1
        </button>
      ))}
      <Options
        label={t('Adjust', '조정')}
        value={side}
        items={['foreground', 'background', 'both'] as const}
        display={name}
        on={adjust}
      />
      <label>
        <input type="checkbox" checked={keep} onChange={() => lock(!keep)} />
        {t('Preserve chroma', '크로마 유지')}
      </label>
      <button
        onClick={() => show({ id, source: s, data: suggest(s, f, b, target, side, g, keep) })}
      >
        {t('Suggest alternatives', '대안 제안')}
      </button>
      {matches && !matches.choices.length && (
        <small>
          {t(
            'No change found under locks, opacity and gamut limits. Best sampled',
            '잠금, 알파와 색역 제약으로 변경안이 없습니다. 탐색 최대값',
          )}{' '}
          {matches.best.toFixed(3)}
        </small>
      )}
      {matches?.choices.map(({ a, b, r, s }, i) => (
        <button key={i} className="hm-choice" onClick={() => send(s)}>
          <i style={{ background: hex(a) }} />
          <i style={{ background: hex(b) }} />
          {hex(a)} · {hex(b)} → {r.toFixed(3)}
        </button>
      ))}
      <h4>ΔE · {name(m)}</h4>
      <small>
        {t(
          'Low ΔE₀₀ (< 5) may be hard to distinguish. Distances do not assess aesthetics.',
          'ΔE₀₀ 5 미만은 구분하기 어려울 수 있습니다. 색 차이는 미적 평가가 아닙니다.',
        )}
      </small>
      {analyze(s, m, g).map((x) => (
        <div className="hm-pair" key={x.i + '-' + x.j}>
          {[x.i, x.j].map((i) => (
            <div key={i}>
              {display(ids[i]!)} {inside(list[i]!.color, s.space) ? '✓' : '⚠'}
            </div>
          ))}
          <b className={x.de >= 5 ? 'ok' : ''}>
            ΔE₀₀ {+x.de.toFixed(2)} · {x.contrast.toFixed(3)} ∶ 1
          </b>
          <div>
            Δh {x.hue?.toFixed(1) ?? '—'}° · ΔC {x.chroma.toFixed(3)} · ΔY {x.luma.toFixed(3)}
          </div>
          RGB {x.rgb.toFixed(2)} · 76 {x.cie76.toFixed(2)} · OK {x.ok.toFixed(4)}
        </div>
      ))}
    </>
  )
}
export function Generate({ s, send }: Edit) {
  const [o, set] = useState(initial),
    t = useT(),
    name = useNames(),
    [list, show] = useState<{ s: typeof s; rows: (typeof s)[] }>()
  const change = (v: Partial<typeof o>) => {
    set({ ...o, ...v })
    show(undefined)
  }
  return (
    <>
      <h4>{t('Generate Harmony', '배색 생성')}</h4>
      <small>
        {t(
          'Uses current rule, count, wheel and locks. Contrast against the base.',
          '현재 규칙, 개수, 색상환과 잠금을 사용합니다. 기준색과의 대비를 검사합니다.',
        )}
      </small>
      <Options
        label={t('Mood', '분위기')}
        value={o.mood}
        items={moods}
        display={name}
        on={(mood) => change({ mood })}
      />
      {(['seed', 'spread', 'minL', 'maxL', 'minC', 'maxC', 'contrast'] as const).map((k, i) => (
        <Slider
          key={k}
          send={send}
          label={
            ['Seed', 'Δ H °', 'Min L/V', 'Max L/V', 'Min S/C', 'Max S/C', t('Contrast', '대비')][i]!
          }
          n={o[k]}
          min={i === 6 ? 1 : 0}
          max={i === 0 ? 999999 : i === 1 ? 180 : i === 6 ? 21 : 1}
          step={i <= 1 ? 1 : 0.01}
          on={(v) => change({ [k]: v })}
        />
      ))}
      <label>
        <input type="checkbox" checked={o.lock} onChange={() => change({ lock: !o.lock })} />
        {t('Lock base', '기준색 잠금')}
      </label>
      <button onClick={() => show({ s, rows: candidates(s, o) })}>
        {t('Generate Harmony', '배색 생성')}
      </button>
      {list?.s === s &&
        (!list.rows.length ? (
          <p>
            {t(
              'No match. Review ranges, locks and contrast.',
              '조건에 맞는 배색이 없습니다. 범위, 잠금과 대비를 확인하세요.',
            )}
          </p>
        ) : (
          list.rows.map((x, i) => (
            <button key={i} className="hm-choice" onClick={() => send(x)}>
              {i + 1}
              <Strip s={x} equal />
            </button>
          ))
        ))}
    </>
  )
}
export function download(name: string, data: string | Uint8Array) {
  const a = document.createElement('a')
  a.download = name.replace(/[^\p{L}\d._ -]/gu, '_')
  a.href = URL.createObjectURL(new Blob([typeof data === 'string' ? data : Uint8Array.from(data)]))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function Export({ s, notice }: Edit) {
  const t = useT(),
    [format, set] = useState<Format>('CSS')
  const text = format === 'PNG' ? '' : exportText(s, format)
  return (
    <>
      <h4>{t('Export harmony', '배색 출력')}</h4>
      <Options label={t('Format', '형식')} items={formats} value={format} on={set} />
      {text && <textarea value={text} readOnly rows={10} />}
      <Strip s={s} equal />
      <small>
        {t(
          'Mapped to sRGB. HEX, PNG and SVG use 8 bits. JSON includes normalized and linear channels. Engine interchange is proposed.',
          'sRGB로 변환합니다. HEX, PNG, SVG는 8비트이며 JSON에는 정규화 및 선형 채널이 포함됩니다. 외부 엔진용 제안 형식입니다.',
        )}
      </small>
      <button
        onClick={() =>
          download(
            s.name +
              '.' +
              (['HEX', 'rgb', 'hsl', 'oklch'].includes(format) ? 'txt' : format.toLowerCase()),
            format === 'PNG' ? paletteImage(s) : text,
          )
        }
      >
        {t('Download', '다운로드')}
      </button>
      {text && (
        <button
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => notice(t('Copied', '복사됨')),
              () => notice(t('Copy failed', '복사 실패')),
            )
          }
        >
          {t('Copy', '복사')}
        </button>
      )}
    </>
  )
}
