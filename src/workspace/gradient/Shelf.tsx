import { useEffect, useRef, useState } from 'react'
import { type Definition, uid } from '../../core/chroma/gradient/model'
import { presets } from '../../core/chroma/gradient/presets'
import { persist, empty, type Library } from '../../core/chroma/gradient/library'
import { duplicate, native, css, svg, ggr, parse } from '../../core/chroma/gradient/files'
import { image } from '../../core/chroma/gradient/worker'
import { fromRows, line, orders, paths } from '../../core/chroma/gradient/bridge'
import { rules } from '../../core/chroma/harmony/model'
import { createHarmony } from '../../core/chroma/harmony/rules'
import { visible } from '../../core/chroma/palette/model'
import { collections } from '../../core/chroma/palette/collections'
import { currentInput, external } from '../../core/chroma/extract/source'
import { processInput } from '../../core/chroma/extract/runner'
import { defaults } from '../../core/chroma/extract/settings'
import { hex } from '../../core/chroma/text'
import { usePalettes } from '../../stores/palette'
import { projectBook } from '../../services/gradients'
import { download } from '../harmony/Tools'
import { Options, useT } from '../chroma/controls'
import { Swath } from './Canvas'
import { Num, type Props } from './Options'
type Panel = Pick<Props, 'e' | 'tab' | 'guard'> & {
  notice: (s: string) => void
  signal: AbortSignal
}
const groups = [
  'All Gradients',
  'Favorites',
  'Recent',
  'My Gradients',
  'Project Gradients',
  'Built-in',
  'Imported',
  'Trash',
] as const
export function Shelf({ e, tab, guard, notice }: Panel) {
  const t = useT(),
    { g } = e
  const [lib, set] = useState(empty),
    [mode, view] = useState<(typeof groups)[number]>('Built-in')
  const [q, search] = useState(''),
    [category, filter] = useState('All'),
    [compare, pin] = useState<Definition>(),
    [large, scale] = useState(false)
  const [tags, tag] = useState(g.tags.join(', ')),
    [folder, group] = useState('')
  useEffect(() => {
    tag(g.tags.join(', '))
  }, [g.id, g.tags])
  useEffect(() => {
    let live = true
    persist()
      .then((v) => {
        if (live) set(v)
      })
      .catch(() => notice('IndexedDB unavailable'))
    return () => {
      live = false
    }
  }, [notice])
  const project = tab.doc.gradients ?? []
  const mine = lib.items.filter((p) => !lib.trash.includes(p.id))
  const all = [...mine, ...project, ...presets]
  const lists = {
    'All Gradients': all,
    'My Gradients': mine,
    'Project Gradients': project,
    'Built-in': presets,
    Trash: lib.items.filter((v) => lib.trash.includes(v.id)),
    Imported: mine.filter((v) => lib.imported.includes(v.id)),
    Recent: lib.recent
      .map((id) => all.find((v) => v.id === id))
      .filter((g): g is Definition => !!g),
    Favorites: all.filter((v) => lib.favorites.includes(v.id)),
  }
  const list = lists[mode]
  const folders = ['All', ...new Set(list.map((p) => p.folder).filter(Boolean))].filter(
    (x, i, a) => i === a.indexOf(x),
  )
  const results = list.filter(
    (p) =>
      (category === 'All' || p.folder === category) &&
      [p.name, p.folder, ...p.tags].join(' ').toLowerCase().includes(q.toLowerCase()),
  )
  const user = mine.some((p) => p.id === g.id),
    local = project.some((p) => p.id === g.id),
    star = lib.favorites.includes(g.id)
  function update(p: Partial<Library>, next?: Definition, group?: typeof mode) {
    guard(async () => {
      const result = await persist({ ...lib, ...p })
      set(result)
      if (next) e.load(next)
      if (group) reset(group)
    })
  }
  function reset(k: typeof mode) {
    view(k)
    filter('All')
    search('')
  }
  function load(p: Definition) {
    e.load(p)
    update({ recent: [p.id, ...lib.recent.filter((id) => id !== p.id)].slice(0, 24) })
  }
  const save = (copy = false) => {
    const next = copy ? duplicate(g) : { ...g, id: user ? g.id : uid() }
    update(
      {
        items:
          user && !copy ? lib.items.map((p) => (p.id === g.id ? next : p)) : [next, ...lib.items],
      },
      next,
      'My Gradients',
    )
  }
  const trash = lib.trash.includes(g.id)
  return (
    <>
      <strong>
        {t('Gradient Library', '그라디언트 라이브러리')} · {results.length}
      </strong>
      <Options
        label="Library view"
        value={mode}
        items={groups}
        on={reset}
        display={(v) =>
          t(
            v,
            [
              '전체',
              '즐겨찾기',
              '최근 사용',
              '내 그라디언트',
              '프로젝트',
              '기본 제공',
              '가져온 항목',
              '휴지통',
            ][groups.indexOf(v)]!,
          )
        }
      />
      <div className="gd-row">
        <Options label="Category" value={category} items={folders} on={filter} />
        <button onClick={() => scale(!large)}>{large ? 'S' : 'L'}</button>
      </div>
      <input
        type="search"
        placeholder={t('Search name, folder, tags', '이름, 폴더, 태그 검색')}
        value={q}
        onChange={(ev) => search(ev.target.value)}
      />
      <div className={'gd-list' + (large ? ' large' : '')}>
        {results.map((p) => (
          <button
            key={p.id}
            title={p.name + ' · ' + p.folder}
            draggable
            onDragStart={(v) =>
              v.dataTransfer.setData('application/x-bara-gradient', JSON.stringify(p))
            }
            aria-pressed={g.id === p.id}
            onClick={() => load(p)}
          >
            <Swath g={p} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      <div className="gd-actions">
        <button onClick={() => save()}>
          {user ? t('Update preset', '저장') : t('Save preset', '프리셋 저장')}
        </button>
        <button onClick={() => save(true)}>{t('Save copy', '복제 저장')}</button>
        <button
          aria-pressed={star}
          disabled={!all.some((p) => p.id === g.id)}
          onClick={() =>
            update({
              favorites: star ? lib.favorites.filter((v) => v !== g.id) : [g.id, ...lib.favorites],
            })
          }
        >
          ★ {t('Favorite', '즐겨찾기')}
        </button>
        <button onClick={() => pin(compare ? undefined : g)}>{t('Compare', '비교')}</button>
        <button
          onClick={() =>
            guard(() => {
              const next = local ? g : { ...g, id: uid() }
              projectBook(
                tab,
                local ? project.map((v) => (v.id === g.id ? next : v)) : [...project, next],
              )
              e.load(next)
              reset('Project Gradients')
            })
          }
        >
          {t('Save to project', '프로젝트 저장')}
        </button>
        <button
          disabled={!local && !user && !trash}
          onClick={() =>
            local
              ? guard(() =>
                  projectBook(
                    tab,
                    project.filter((v) => v.id !== g.id),
                  ),
                )
              : update({
                  trash: trash ? lib.trash.filter((v) => v !== g.id) : [g.id, ...lib.trash],
                })
          }
        >
          {trash ? t('Restore', '복원') : t('Remove', '제거')}
        </button>
      </div>
      {compare && (
        <>
          <small>
            {compare.name} / {g.name}
          </small>
          <Swath g={compare} />
          <Swath g={g} />
        </>
      )}
      <small>
        {g.folder} · {g.origin}
      </small>
      <input
        aria-label="Gradient tags"
        value={tags}
        placeholder="Tags"
        onChange={(ev) => tag(ev.target.value)}
        onBlur={() =>
          e.edit({
            tags: tags
              .split(',')
              .map((a) => a.trim())
              .filter(Boolean),
          })
        }
      />
      <input
        aria-label="Description"
        maxLength={2048}
        value={g.description}
        placeholder={t('Description', '설명')}
        onChange={(ev) => e.edit({ description: ev.target.value })}
      />
      <input
        aria-label="Notes"
        maxLength={2048}
        value={g.notes}
        placeholder={t('Notes', '메모')}
        onChange={(ev) => e.edit({ notes: ev.target.value })}
      />
      <Options
        label="Folder"
        items={Array.from(new Set(['', g.folder, ...lib.folders, ...mine.map((z) => z.folder)]))}
        value={g.folder}
        on={(folder) => e.edit({ folder })}
        display={(s) => s || t('No folder', '폴더 없음')}
      />
      <div className="gd-row">
        <input
          placeholder={t('New folder', '새 폴더')}
          maxLength={96}
          value={folder}
          onChange={(ev) => group(ev.target.value)}
        />
        <button
          disabled={!folder.trim()}
          onClick={() => {
            update({ folders: Array.from(new Set([...lib.folders, folder.trim()])) })
            e.edit({ folder: folder.trim() })
            group('')
          }}
        >
          +
        </button>
        <button
          disabled={!lib.folders.includes(g.folder)}
          onClick={() => {
            update({
              folders: lib.folders.filter((f) => f !== g.folder),
              items: lib.items.map((p) => (p.folder === g.folder ? { ...p, folder: '' } : p)),
            })
            e.edit({ folder: '' })
          }}
        >
          −
        </button>
      </div>
    </>
  )
}
export function Generate({
  e,
  source,
  tab,
  guard,
  notice,
  signal,
}: Panel & { source?: ImageData }) {
  const t = useT(),
    { g } = e,
    stored = usePalettes((s) => s.history.now.user)
  const palettes = [
    ...(tab.doc.palettes ?? []),
    ...stored.filter((v) => !v.deleted),
    ...collections,
  ]
  const [path, route] = useState<(typeof paths)[number]>('Horizontal'),
    [order, sort] = useState<(typeof orders)[number]>('Original')
  const [index, select] = useState('0'),
    [ids, choose] = useState<string[]>([]),
    [rule, set] = useState<(typeof rules)[number]>('triadic'),
    [tol, limit] = useState(0.02)
  const p = palettes[Number(index)] ?? palettes[0]!,
    rows = visible(p)
  function applyLine() {
    if (source) {
      const v = line(source, path, g, tol)
      e.load(v.g)
      notice('256 → ' + v.g.colorStops.length + '  ·  max Δ OK + α ' + v.worst.toFixed(5))
    }
  }
  return (
    <>
      <strong>
        {t('Image sampling', '이미지 샘플링')} · {source?.width} × {source?.height}
      </strong>
      <Options label="Sample path" items={paths} value={path} on={route} />
      <Num label={t('Tolerance', '허용 오차')} value={tol} max={1} step={0.005} on={limit} />
      <button disabled={!source} onClick={() => guard(applyLine)}>
        {t('Sample path', '경로 추출')}
      </button>
      <small>
        {t(
          'Custom uses the start and end handles drawn over Source.',
          '사용자 지정은 원본 위에 그린 시작점과 끝점을 사용합니다.',
        )}
      </small>
      <strong>{t('Color order', '색상 순서')}</strong>
      <Options label="Order" items={orders} value={order} on={sort} />
      <button
        onClick={() =>
          guard(async () => {
            const { result } = await processInput(
              currentInput(tab, 'Composite', defaults),
              defaults,
              signal,
              () => {},
            )
            signal.throwIfAborted()
            if (!result) throw Error('No colors')
            e.load(
              fromRows(
                'Image colors',
                result.r.extractedColors.map((p) => ({ ...p, weight: p.percentage })),
                order,
              ),
            )
          })
        }
      >
        {t('Extract dominant colors', '대표색 분석')}
      </button>
      <Options
        label="Palette"
        items={palettes.map((_, i) => String(i))}
        value={index}
        display={(v) => palettes[+v]!.name}
        on={(k) => {
          select(k)
          choose([])
        }}
      />
      <div className="gd-chips">
        {rows.map((c) => (
          <button
            key={c.id}
            title={c.name}
            aria-pressed={ids.includes(c.id)}
            style={{ background: hex(c.color) }}
            onClick={() =>
              choose(ids.includes(c.id) ? ids.filter((v) => v !== c.id) : [...ids, c.id])
            }
          />
        ))}
      </div>
      <button
        onClick={() =>
          guard(() =>
            e.load(
              fromRows(p.name, ids.length ? rows.filter((v) => ids.includes(v.id)) : rows, order),
            ),
          )
        }
      >
        {t('From palette', '팔레트에서 생성')} · {Math.min(256, ids.length || rows.length)}
      </button>
      <Options label="Harmony" items={rules} value={rule} on={set} />
      <div className="gd-row">
        <button
          onClick={() =>
            guard(() =>
              e.load(fromRows(rule, createHarmony(g.colorStops[0]!.color, rule).colors, order)),
            )
          }
        >
          {t('Harmony', '색상 조화')}
        </button>
        <button
          disabled={!tab.doc.harmony}
          onClick={() => guard(() => e.load(fromRows('Harmony', tab.doc.harmony!.colors, order)))}
        >
          {t('Project harmony', '프로젝트 조화')}
        </button>
      </div>
      {(['rgb', 'linear', 'oklab', 'oklch'] as const).map((space) => (
        <button key={space} className="gd-compare" onClick={() => e.edit({ space })}>
          {space}
          <Swath g={{ ...g, space }} />
        </button>
      ))}
    </>
  )
}
const formats = ['bgradient', 'bgradientpack', 'json', 'css', 'svg', 'ggr', 'png'] as const
export function Transfer({ e, tab, guard, notice, signal }: Panel) {
  const t = useT(),
    { g } = e,
    file = useRef<HTMLInputElement>(null)
  const [format, set] = useState<(typeof formats)[number]>('bgradient'),
    [pack, source] = useState('User')
  async function read(f: File) {
    const ext = f.name.split('.').at(-1)!.toLowerCase()
    let list: Definition[]
    if (ext === 'png') {
      const input = await external(f, signal)
      try {
        const { width, height } = input.source
        const row = input.read(Math.floor(height / 2), 1)
        list = [
          line(new ImageData(Uint8ClampedArray.from(row.data), width, 1), 'Horizontal', g, 0.02).g,
        ]
      } finally {
        input.dispose?.()
      }
    } else {
      if (f.size > 8 * 1024 ** 2) throw Error('8 MiB')
      list = parse(await f.text(), ext)
    }
    if (!list.length) throw Error('Empty file')
    const lib = await persist(),
      fresh = list.map((v) => ({ ...v, id: uid() }))
    signal.throwIfAborted()
    await persist({
      ...lib,
      items: [...fresh, ...lib.items],
      imported: [...fresh.map((v) => v.id), ...lib.imported],
    })
    e.load(fresh[0]!)
    notice(t('Imported', '가져옴') + ' · ' + fresh.length)
  }
  async function save() {
    let data: string | Uint8Array
    if (format === 'png') {
      const c = await image(g, tab.doc, signal)
      try {
        const blob = await new Promise<Blob>((resolve, reject) =>
          c.toBlob((v) => (v ? resolve(v) : reject(Error('PNG')))),
        )
        data = new Uint8Array(await blob.arrayBuffer())
      } finally {
        c.width = 0
      }
    } else if (format === 'bgradientpack') {
      const lib = await persist(),
        items =
          pack === 'User'
            ? lib.items.filter((v) => !lib.trash.includes(v.id))
            : (tab.doc.gradients ?? [])
      if (!items.length) throw Error('Empty collection')
      data = native(items)
    } else
      data =
        format === 'css'
          ? css(g)
          : format === 'svg'
            ? svg(g)
            : format === 'ggr'
              ? ggr(g)
              : native(g)
    signal.throwIfAborted()
    download(g.name + '.' + format, data)
  }
  return (
    <>
      <strong>{t('Exchange', '파일 교환')}</strong>
      <input
        hidden
        aria-label="Import gradient"
        ref={file}
        type="file"
        accept={formats.map((s) => '.' + s).join(',')}
        onChange={(ev) => {
          const f = ev.target.files?.[0]
          ev.target.value = ''
          if (f) guard(() => read(f))
        }}
      />
      <button onClick={() => file.current?.click()}>{t('Import as copy', '사본 가져오기')}</button>
      <small>
        {t(
          'PNG reads one horizontal row through the center. CSS and SVG accept HEX stops.',
          'PNG는 중앙 가로줄을 추출합니다. CSS와 SVG는 HEX 포인트를 읽습니다.',
        )}
      </small>
      <strong>{t('Export', '내보내기')}</strong>
      <Options label="Export format" items={formats} value={format} on={set} />
      {format === 'bgradientpack' && (
        <Options label="Pack" items={['User', 'Project']} value={pack} on={source} />
      )}
      {['css', 'svg', 'ggr'].includes(format) && (
        <small>
          {t(
            'Approximation only · 65 samples of the stop ramp. Spatial fields and complex transforms need PNG. GGR uses centered fixed linear RGB segments.',
            '포인트 곡선의 표본 65개로 근사합니다. 공간 혼합과 복잡한 변형은 PNG를 사용하세요. GGR은 고정색 선형 RGB 가운데 중간점만 지원합니다.',
          )}
        </small>
      )}
      <button
        disabled={
          (format === 'css' && !['Linear', 'Radial', 'Conic', 'Angular'].includes(g.type)) ||
          (format === 'svg' && !['Linear', 'Radial'].includes(g.type)) ||
          (format === 'ggr' && ['Mesh', 'Freeform', 'Noise'].includes(g.type))
        }
        onClick={() => guard(save)}
      >
        {t('Export', '내보내기')} .{format}
      </button>
    </>
  )
}
