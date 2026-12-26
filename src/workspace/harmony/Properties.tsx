import { useState } from 'react'
import { active, axes, locks, roles, update, type Harmony } from '../../core/chroma/harmony/model'
import {
  add,
  remove,
  reorder,
  distribute,
  patch,
  selectBase,
  setColor,
  move,
  output,
} from '../../core/chroma/harmony/rules'
import { fromHex, hex, parse } from '../../core/chroma/text'
import { inside, type Color } from '../../core/chroma/math'
import { choose, ink } from '../../stores/brush'
import { Options, useT } from '../chroma/controls'
import { Editor } from '../chroma/Picker'
import { Slider, toggle, useNames, Field, type Edit } from './controls'
export function Properties({ s, send, notice, initial }: Edit & { initial: Harmony }) {
  const t = useT(),
    name = useNames(),
    [picker, open] = useState(false),
    c = active(s),
    v = axes(s, c.color, c.angle),
    i = s.colors.indexOf(c)
  const change = (x: Partial<typeof c>) => send(patch(s, c.id, x))
  const color = (next: Color) => send(setColor(s, c.id, next))
  const ok = s.mode === 'oklch',
    full = c.locks.includes('full')
  const sat = ok ? name('chroma') : name('saturation')
  const code = hex(output(s, c), v.a !== 1)
  return (
    <>
      <div className="hm-row">
        <Field
          label={t('Color value', '색상값')}
          max={300}
          value={code}
          on={(x) => {
            try {
              color(parse(x))
            } catch {
              notice(t('Invalid color', '잘못된 색상'))
            }
          }}
        />
        <button onClick={() => open(true)}>{t('Color Picker', '색상 선택기')}</button>
        <button
          onClick={() =>
            void navigator.clipboard
              .writeText(code)
              .catch(() => notice(t('Copy failed', '복사 실패')))
          }
        >
          HEX
        </button>
      </div>
      {picker && (
        <Editor
          studio
          slot="foreground"
          seed={c.color}
          onChoose={(x) => {
            if (x) color(x)
            open(false)
          }}
        />
      )}
      {(!inside(c.color, s.space) || !inside(c.color)) && (
        <strong>
          {t('Outside gamut', '색역 초과')} · {inside(c.color, s.space) ? 'sRGB' : s.space} → {code}
        </strong>
      )}
      <Slider
        send={send}
        label={name('hue') + ' °'}
        n={v.h}
        max={360}
        step={0.1}
        disabled={full || c.locks.includes('hue') || c.locks.includes('position')}
        on={(h) => send(move(s, c.id, { h }))}
      />
      <Slider
        send={send}
        label={sat}
        n={ok ? v.r : v.r * 100}
        max={ok ? 1 : 100}
        step={ok ? 0.0001 : 0.1}
        disabled={full || c.locks.includes('chroma') || c.locks.includes('position')}
        on={(r) => send(move(s, c.id, { r: ok ? r : r / 100 }))}
      />
      <Slider
        send={send}
        label={ok || s.mode === 'hsl' ? name('light') : t('Value', '밝기')}
        n={v.l * 100}
        step={0.1}
        disabled={full || c.locks.includes('light')}
        on={(l) => send(move(s, c.id, { l: l / 100 }))}
      />
      <Slider
        send={send}
        label={name('alpha')}
        n={v.a * 100}
        step={0.1}
        disabled={full || c.locks.includes('alpha')}
        on={(a) => send(move(s, c.id, { a: a / 100 }))}
      />
      <h4>
        {t('Color Locks', '색상 잠금')} · Δ {+c.offset.toFixed(2)}°
      </h4>
      <div className="hm-locks">
        {locks.map((k) => (
          <button
            key={k}
            aria-pressed={c.locks.includes(k)}
            onClick={() => change({ locks: toggle(c.locks, k) })}
          >
            {k === 'chroma' ? sat : name(k)}
          </button>
        ))}
      </div>
      <h4>{t('Color Roles', '색상 역할')}</h4>
      <div className="hm-row">
        <Field label={t('Name', '이름')} value={c.name} on={(name) => change({ name })} />
        <Options
          label={t('Role', '역할')}
          items={roles}
          value={c.role}
          display={name}
          on={(role) => change({ role })}
        />
      </div>
      <Slider
        send={send}
        label={t('Weight', '가중치')}
        n={c.weight}
        max={Math.max(c.weight, 100)}
        on={(weight) => change({ weight })}
      />
      <div className="hm-row">
        {[[60, 30, 10], [70, 20, 10], [50, 30, 20], []].map((w) => (
          <button key={w.join()} onClick={() => send(distribute(s, w))}>
            {w.join('·') || t('Equal', '균등')}
          </button>
        ))}
      </div>
      <Slider
        send={send}
        label={name('group')}
        n={c.group}
        max={16}
        on={(group) => change({ group: Math.round(group) })}
      />
      <h4>{t('Base Color', '기준 색상')}</h4>
      <button onClick={() => send(selectBase(s, c.id))}>{t('Set as base', '기준색 지정')}</button>
      <button onClick={() => send(selectBase(s, c.id, true))}>
        {t('Rebuild from here', '기준색으로 재생성')}
      </button>
      <button onClick={() => send(setColor(s, s.base, active(initial, initial.base).color))}>
        {t('Reset base', '기준색 초기화')}
      </button>
      <div>
        <button
          onClick={() => color(fromHex(ink('foreground').hex, ink('foreground').alpha / 100))}
        >
          {t('Use foreground', '전경색 가져오기')}
        </button>
        <button
          onClick={() =>
            choose('foreground', { hex: hex(output(s, c)), alpha: v.a * 100 }, c.color)
          }
        >
          {t('Set foreground', '전경색 지정')}
        </button>
      </div>
      <h4>{t('Custom Harmony', '사용자 지정 배색')}</h4>
      <button disabled={s.colors.length >= 16} onClick={() => send(add(s, parse('#888')))}>
        + {t('Add', '추가')}
      </button>
      <button disabled={s.colors.length >= 16} onClick={() => send(add(s))}>
        {t('Duplicate', '복제')}
      </button>
      <button
        disabled={s.colors.length <= 2 || !!c.locks.length}
        onClick={() => send(remove(s, c.id))}
      >
        {t('Remove', '삭제')}
      </button>
      <button disabled={!i} onClick={() => send(reorder(s, i, i - 1))}>
        ↑
      </button>
      <button disabled={i === s.colors.length - 1} onClick={() => send(reorder(s, i, i + 1))}>
        ↓
      </button>
      <button onClick={() => send(update(s, { rule: 'custom', link: 'independent' }))}>
        {name('custom')}
      </button>
    </>
  )
}
