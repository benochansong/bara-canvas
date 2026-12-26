import { useState } from 'react'
import { Options, useT } from '../chroma/controls'
import { download } from '../harmony/Tools'
import { spaces } from '../../core/chroma/math'
import {
  native,
  backup,
  output,
  formats,
  type Format,
  defaults,
  loadFile,
} from '../../core/chroma/palette/files'
import { card, designs, options, pngCard } from '../../core/chroma/palette/card'
import { copyPalette, ordered, visible, type Scope } from '../../core/chroma/palette/model'
import { subtree } from '../../core/chroma/palette/commands'
import { transact } from '../../stores/palette'
import { Check, code, Ribbon, type Props, useLabel } from './common'
export function Export({ p, list, selected, group, user, run }: Props) {
  const t = useT(),
    label = useLabel(),
    [type, set] = useState<Format>('bpalette'),
    [o, change] = useState({ ...options, ...defaults }),
    [scope, choose] = useState<'Palette' | 'Selection' | 'Group' | 'List'>('Palette')
  const img = type === 'PNG' || type === 'SVG'
  const items =
    scope === 'Palette'
      ? visible(p)
      : scope === 'Group'
        ? group
          ? subtree(p, group).swatches.filter((s) => !s.deleted)
          : []
        : scope === 'List'
          ? list
          : selected
  const data =
    scope === 'Palette'
      ? p
      : {
          ...p,
          swatches: ordered(items.map((c) => ({ ...c, groupId: null }))),
          groups: [],
          thumbnail: items.slice(0, 8).map((c) => c.color),
        }
  const whole = type === 'bcolorlib'
  const source = () => (whole ? native(user.user) : output(data, type, o))
  return (
    <>
      <h3>{t('Export Palette', '팔레트 내보내기')}</h3>
      <Options label={t('Format', '형식')} value={type} items={formats} on={set} />
      {!whole && (
        <Options
          label={t('Range', '범위')}
          value={scope}
          items={['Palette', 'Selection', 'Group', 'List'] as const}
          display={(x) => (x === 'List' ? t('Sorted view', '화면 정렬 순서') : label(x))}
          on={choose}
        />
      )}
      {whole ? (
        <p>
          {t('All user palettes including trash', '휴지통 포함 모든 사용자 팔레트')} ·{' '}
          {user.user.length}
        </p>
      ) : type === 'bpalette' ? (
        <small>{t('Native precision and metadata', '원본 정밀도 및 메타데이터')}</small>
      ) : (
        <>
          <p>
            {t(
              'Interchange can lose tags and precision. GPL and ASE omit transparency. Card output uses sRGB. ASE writes RGB groups.',
              '교환 형식은 태그와 정밀도가 손실될 수 있습니다. GPL·ASE는 알파를 제외합니다. 카드는 sRGB, ASE는 RGB 그룹으로 출력합니다.',
            )}
          </p>
          {['CSS', 'SCSS', 'TS', 'JS', 'CSV', 'JSON', 'Normalized RGBA'].includes(type) && (
            <Options
              label={label('Space')}
              items={spaces}
              value={o.space}
              on={(space) => change({ ...o, space })}
            />
          )}
          {img && (
            <>
              <Options
                label={t('Template', '템플릿')}
                value={o.design}
                items={designs}
                display={label}
                on={(design) => change({ ...o, design })}
              />
              <select
                aria-label={t('Resolution', '해상도')}
                value={o.width + '×' + o.height}
                onChange={(e) => {
                  const [w, h] = e.target.value.split('×')
                  if (w && h) change({ ...o, width: +w, height: +h })
                }}
              >
                <option value="">{label('Custom')}</option>
                {['1080×1080', '1920×1080', '1080×1920', '2560×1440', '3840×2160'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <div className="pl-row">
                {(['width', 'height'] as const).map((k) => (
                  <input
                    key={k}
                    type="number"
                    aria-label={k === 'width' ? t('Width', '너비') : t('Height', '높이')}
                    value={o[k]}
                    onChange={(e) => change({ ...o, [k]: +e.target.value })}
                  />
                ))}
              </div>
              <Check value={o.codes} on={(codes) => change({ ...o, codes })}>
                {t('Color codes', '색상 코드')}
              </Check>
            </>
          )}
          <Check value={o.names} on={(names) => change({ ...o, names })}>
            {label('Name')}
          </Check>
          {!['ASE', 'GPL', 'Three.js'].includes(type) && (
            <Check value={o.alpha} on={(alpha) => change({ ...o, alpha })}>
              {label('Alpha')}
            </Check>
          )}
          {!img && type !== 'ASE' && items.length > 0 && items.length <= 250 && (
            <textarea rows={8} readOnly value={String(source())} />
          )}
        </>
      )}
      <button
        className="pl-primary"
        disabled={!whole && !items.length}
        onClick={() =>
          run(async () => {
            const svg = img ? card(data, o) : ''
            const dataFile = img
              ? type === 'SVG'
                ? svg
                : await pngCard(svg, o.width, o.height)
              : source()
            download(
              p.name +
                '.' +
                ([
                  'HEX',
                  'RGB',
                  'RGBA',
                  'Normalized RGBA',
                  'OKLCH',
                  'Unity',
                  'Unreal',
                  'Three.js',
                ].includes(type)
                  ? 'txt'
                  : type.toLowerCase()),
              dataFile,
            )
          })
        }
      >
        {t('Download', '다운로드')}
      </button>
      <button onClick={() => download('Chroma-backup.bcolorlib', backup(user))}>
        {t('Backup', '백업')}
      </button>
    </>
  )
}
export function Import({
  items,
  close,
  commit,
  user,
  run,
}: Pick<Props, 'commit' | 'user' | 'run'> & {
  items: ReturnType<typeof loadFile>
  close: () => void
}) {
  const [scope, set] = useState<Scope>(items.items[0]?.scope === 'project' ? 'project' : 'user'),
    t = useT(),
    label = useLabel(),
    [confirm, check] = useState(false)
  const codes = new Set(user.user.flatMap((p) => visible(p).map((s) => code(s.color))))
  let dup = 0,
    count = 0
  for (const p of items.items)
    for (const c of visible(p)) {
      const key = code(c.color)
      if (codes.has(key)) dup++
      codes.add(key)
      count++
    }
  return (
    <div className="pl-popup">
      <h3>{t('Import Palette', '팔레트 가져오기')}</h3>
      <p>
        {count} · {t('Matching RGBA', '동일한 RGBA')} {dup} · {t('Skipped blocks', '건너뛴 블록')}{' '}
        {items.skipped}
      </p>
      {items.items.map((p) => (
        <div key={p.id}>
          {p.name} · {p.swatches.length}
          <Ribbon p={p} />
        </div>
      ))}
      {items.restore ? (
        <Check value={confirm} on={check}>
          {t('Replace user library with backup', '사용자 라이브러리를 백업으로 교체')}
        </Check>
      ) : (
        <Options
          label={t('Destination', '대상')}
          items={['user', 'project'] as const}
          value={scope}
          on={set}
          display={label}
        />
      )}
      <button onClick={close}>{t('Cancel', '취소')}</button>
      <button
        disabled={!!items.restore && !confirm}
        onClick={() =>
          run(async () => {
            if (items.restore) await transact(() => items.restore!)
            else
              commit(
                items.items.map((p) => ({
                  ...copyPalette(p, scope),
                  source: 'Import',
                  locked: p.locked,
                  favorite: p.favorite,
                })),
                scope,
              )
            close()
          })
        }
      >
        {t('Confirm import', '가져오기 확정')}
      </button>
    </div>
  )
}
