import {
  active,
  axes,
  links,
  modes,
  rules,
  scales,
  snaps,
  update,
  type Harmony,
} from '../../core/chroma/harmony/model'
import { degree, generate, mixes, move, range, rotate } from '../../core/chroma/harmony/rules'
import { mappings } from '../../core/chroma/math'
import { Options, useT } from '../chroma/controls'
import { Slider, toggle, useNames, type Edit } from './controls'
export function Rules({ s, send }: Edit) {
  const t = useT(),
    name = useNames(),
    r = s.rule,
    [min, max] = range(r)
  const set = (p: Partial<Harmony>) => send(update(s, p))
  const apply = (p: Partial<Harmony>) => send(generate(s, r, undefined, p))
  const base = active(s, s.base),
    mix = mixes(r),
    ok = s.mode === 'oklch'
  const sat = ok ? name('chroma') : name('saturation')
  return (
    <>
      <h4>{t('Color Wheel', '색상환')}</h4>
      <div className="hm-row hm-modes">
        {modes.map((mode) => (
          <button key={mode} aria-pressed={s.mode === mode} onClick={() => set({ mode })}>
            {mode.toUpperCase()}
          </button>
        ))}
      </div>
      <div className="hm-row">
        <Options
          label={t('Gamut', '색역')}
          value={s.space}
          items={['srgb', 'display-p3'] as const}
          on={(space) => set({ space })}
          display={(v) => (v === 'srgb' ? 'sRGB' : 'Display P3')}
        />
        <Options
          label={t('Gamut mapping', '색역 매핑')}
          value={s.mapping}
          items={mappings}
          on={(mapping) => set({ mapping })}
          display={name}
        />
      </div>
      {ok && (
        <label>
          <input
            type="checkbox"
            checked={s.relative}
            onChange={() => set({ relative: !s.relative })}
          />
          {t('Relative chroma', '상대 크로마')}
        </label>
      )}
      <h4>{t('Harmony Rules', '배색 규칙')}</h4>
      <div className="hm-rules">
        {rules.map((rule) => (
          <button key={rule} aria-pressed={rule === r} onClick={() => send(generate(s, rule))}>
            {name(rule)}
          </button>
        ))}
      </div>
      {min > 0 && (
        <Slider
          send={send}
          label={t('Count', '색상 수')}
          n={s.colors.length}
          min={min}
          max={max}
          on={(n) => send(generate(s, r, Math.round(n)))}
        />
      )}
      {['tetradic', 'analogous', 'split', 'double', 'compound'].includes(r) && (
        <Slider
          send={send}
          label={t('Angle °', '배색 각도 °')}
          n={s.angle}
          min={1}
          max={179}
          step={0.1}
          on={(angle) => apply({ angle })}
        />
      )}
      {r === 'compound' && (
        <>
          <Slider
            send={send}
            label={name('secondary')}
            n={s.secondary}
            max={180}
            on={(secondary) => apply({ secondary })}
          />
          <Slider
            send={send}
            label={t('Offset', '기준각')}
            n={s.opposite}
            max={360}
            on={(opposite) => apply({ opposite })}
          />
        </>
      )}
      {r === 'mono' && (
        <Options
          label={t('Scale', '단계')}
          value={s.scale}
          items={scales}
          display={name}
          on={(scale) => apply({ scale })}
        />
      )}
      {mix ? (
        <>
          <Options
            label={t('Mix', '혼합')}
            value={s.mix}
            items={['rgb', 'linear', 'lab', 'oklab'] as const}
            display={name}
            on={(mix) => apply({ mix })}
          />
          <Slider
            send={send}
            label={t('Min %', '최소 %')}
            n={s.min * 100}
            max={s.max * 100}
            on={(v) => apply({ min: v / 100 })}
          />
          <Slider
            send={send}
            label={t('Max %', '최대 %')}
            n={s.max * 100}
            min={s.min * 100}
            on={(v) => apply({ max: v / 100 })}
          />
          <button aria-pressed={s.include} onClick={() => apply({ include: !s.include })}>
            {t('Include base', '기준색 포함')}
          </button>
          <button
            aria-pressed={s.preserveAlpha}
            onClick={() => apply({ preserveAlpha: !s.preserveAlpha })}
          >
            {t('Keep alpha', '알파 유지')}
          </button>
        </>
      ) : (
        r !== 'custom' &&
        r !== 'mono' && (
          <>
            <Slider
              send={send}
              label="Δ L / V"
              n={s.variation * 100}
              min={-100}
              on={(v) => apply({ variation: v / 100 })}
            />
            <Slider
              send={send}
              label="Δ S / C"
              n={s.strength * 100}
              min={-100}
              on={(v) => apply({ strength: v / 100 })}
            />
          </>
        )
      )}
      {r === 'analogous' && (
        <button aria-pressed={s.symmetric} onClick={() => apply({ symmetric: !s.symmetric })}>
          {t('Symmetric', '대칭')}
        </button>
      )}
      <button
        onClick={() =>
          mix || r === 'analogous' || r === 'split'
            ? apply({ reverse: !s.reverse })
            : set({ colors: [...s.colors].reverse() })
        }
      >
        {t('Reverse', '순서 반전')}
      </button>
      {r !== 'custom' && (
        <button
          onClick={() =>
            apply({
              angle: degree(r),
              strength: 0,
              variation: 0,
              secondary: 20,
              opposite: 180,
              reverse: false,
            })
          }
        >
          {t('Reset rule', '규칙 초기화')}
        </button>
      )}
      <h4>{t('Rotation & links', '회전 및 연결')}</h4>
      <div className="hm-row">
        <Options
          label={t('Link', '연결')}
          value={s.link}
          items={links}
          on={(link) => set({ link })}
          display={name}
        />
        <select
          aria-label={t('Snap', '각도 스냅')}
          value={s.snap}
          onChange={(e) => set({ snap: +e.target.value as Harmony['snap'] })}
        >
          {snaps.map((n) => (
            <option key={n} value={n}>
              ⇧ {n}°
            </option>
          ))}
        </select>
      </div>
      <Slider
        send={send}
        label={t('View °', '화면 °')}
        n={s.rotation}
        max={360}
        on={(rotation) => set({ rotation })}
      />
      <Slider
        send={send}
        label={t('All °', '전체 °')}
        n={base.angle}
        max={360}
        step={0.1}
        on={(h) => send(rotate(s, h - base.angle))}
      />
      {r === 'double' && (
        <>
          {[1, 2].map((g) => {
            const c = s.colors.find((c) => c.group === g)
            if (!c) return null
            const v = axes(s, c.color, c.angle)
            return (
              <div key={g}>
                <h4>{g === 1 ? 'A' : 'B'}</h4>
                <Slider
                  send={send}
                  label="H °"
                  n={v.h}
                  max={360}
                  on={(h) => send(rotate(s, h - v.h, g))}
                />
                {(['l', 'r'] as const).map((k) => (
                  <Slider
                    key={k}
                    send={send}
                    label={k === 'l' ? 'L / V' : sat}
                    n={v[k]}
                    max={1}
                    step={0.001}
                    on={(n) =>
                      send({
                        ...move({ ...s, sync: ['light', 'chroma'] }, c.id, { [k]: n }, 'group'),
                        sync: s.sync,
                      })
                    }
                  />
                ))}
              </div>
            )
          })}
          <button
            onClick={() =>
              set({ colors: s.colors.map((c) => ({ ...c, group: c.group === 1 ? 2 : 1 })) })
            }
          >
            {t('Swap pairs', '쌍 교환')}
          </button>
        </>
      )}
      <h4>{t('Synchronize', '동기화')}</h4>
      {(['light', 'chroma', 'alpha'] as const).map((k) => (
        <button
          key={k}
          aria-pressed={s.sync.includes(k)}
          onClick={() => set({ sync: toggle(s.sync, k) })}
        >
          {k === 'chroma' ? sat : name(k)}
        </button>
      ))}
      <label>
        <input
          type="checkbox"
          checked={s.absolute}
          onChange={() => set({ absolute: !s.absolute })}
        />
        {t('Equalize values', '절대값 일치')}
      </label>
      <small>
        {t('Shift · snap   /   Alt · independent', 'Shift · 스냅   /   Alt · 독립 편집')}
      </small>
    </>
  )
}
