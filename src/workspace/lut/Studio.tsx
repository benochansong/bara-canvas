import { useEffect, useMemo, useRef, useState } from 'react'
import { Boxes, X as Close } from 'lucide-react'
import { type Tab } from '../../stores/workspace'
import { useT } from '../chroma/controls'
import { setLanguage, useLocale } from '../../i18n'
import { source, target, thumbnail } from '../../services/grading'
import { useLut, applyLut, closeLut } from '../../services/luts'
import {
  type Step,
  type Stack,
  uuid,
  stack,
  requireValue,
  count,
  fork,
} from '../../core/chroma/lut/model'
import { presets, preset } from '../../core/chroma/lut/collection'
import { convert, transform } from '../../core/chroma/lut/sample'
import { spaces, type V } from '../../core/chroma/math'
import { type Library, empty, persist } from '../../core/chroma/lut/library'
import { maxBytes, importFile } from '../../core/chroma/lut/file'
import { looks } from '../../core/chroma/grade/looks'
import { deserialize } from '../../core/chroma/grade/files'
import { currentInput } from '../../core/chroma/extract/source'
import { defaults } from '../../core/chroma/extract/settings'
import { type X, type Page, type Choice, titles, tabs, initial, chart, Select, id, rgb } from './ui'
import { Inspector, Creator, Editor, Files, Stats, Mixer } from './Panels'
import { Browser, Strip } from './Library'
import { Monitor } from './Monitor'
import { Cube } from './Cube'
import '../grade/style.css'
import './style.css'
export default function Studio({ tab: active }: { tab: Tab }) {
  const tr = useT(),
    lang = useLocale((s) => s.language)
  const [tab] = useState(active),
    [key] = useState(useLut.getState().id),
    [layer] = useState(() => target(tab, key))
  const [original] = useState(() =>
    layer?.type === 'adjustment' && layer.adjustment.kind === 'lut' ? layer.adjustment : initial(),
  )
  const [base] = useState(() => {
    try {
      return source(tab, key, 680, 'lut')
    } catch {
      return undefined
    }
  })
  const [fallback] = useState(() => chart('Test'))
  const [input, inputMode] = useState(base ? 'Document' : 'Test'),
    [image, preview] = useState(base?.image ?? fallback),
    [sample, setSample] = useState<V>([0.5, 0.5, 0.5])
  const [value, set] = useState(original),
    [index, pick] = useState(0),
    idx = Math.min(index, value.stack.length - 1),
    step = value.stack[idx]!,
    t = step.table
  const [page, go] = useState<Page>('Inspector'),
    [lib, store] = useState(empty),
    [warning, msg] = useState(''),
    [point, select] = useState(0),
    [ids, choose] = useState<string[]>([]),
    [folder, setFolder] = useState(''),
    [refImage, reference] = useState<ImageData>()
  const [depth, bits] = useState(12),
    [mode, view] = useState('Preview'),
    [cut, split] = useState(0.5),
    [backend, chooseBackend] = useState('WebGL2')
  const [grades, addGrade] = useState(() =>
    tab.doc.layers
      .flatMap((l) =>
        l.type === 'adjustment' && l.adjustment.kind === 'grade' ? [l.adjustment] : [],
      )
      .reverse(),
  )
  const [grade, setGrade] = useState(grades[0] ?? looks[0])
  const [hover, over] = useState<Choice>(),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const modal = useRef<HTMLDialogElement>(null),
    file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const d = modal.current!
    d.showModal()
    persist()
      .then(store)
      .catch(() => msg('IndexedDB ⚠'))
    return () => {
      clearTimeout(timer.current)
      d.close()
    }
  }, [])
  const built = useMemo<Choice[]>(
    () => [
      ...presets.map((p) => ({
        id: 'preset/' + p.name,
        name: p.name,
        category: p.category,
        keywords: 'sRGB · ' + Math.round(p.strength * 100) + '%',
        value: () => stack(preset(p)),
      })),
      ...spaces.flatMap((a) =>
        spaces
          .filter((b) => b !== a)
          .map((b) => ({
            id: 'tech/' + a + b,
            name: a + ' → ' + b,
            category: 'Technical',
            value: () => stack(convert(a + ' → ' + b, 33, a, b)),
          })),
      ),
    ],
    [],
  )
  const project = useMemo<Choice[]>(
    () =>
      tab.doc.layers.flatMap((l) => {
        if (l.type !== 'adjustment' || l.adjustment.kind !== 'lut') return []
        const s = l.adjustment
        return [
          {
            id: 'project/' + l.id,
            category: 'Project',
            name: l.name + ' · ' + id(s).name,
            value: () => s,
          },
        ]
      }),
    [tab],
  )
  const list = useMemo<Choice[]>(
    () => [
      ...lib.items.map((k) => ({
        id: k.id,
        name: id(k.value).name,
        category: id(k.value).category,
        keywords: id(k.value).tags,
        deleted: k.deleted,
        user: true,
        folder: k.folder,
        value: () => k.value,
      })),
      ...project,
      ...built,
    ],
    [built, lib.items, project],
  )
  const checks = useMemo(() => list.filter((k) => ids.includes(k.id)), [ids, list])
  const save = async (part: Partial<Library>) => {
    store(await persist({ ...lib, ...part }))
  }
  async function guard(fn: () => unknown) {
    msg('')
    try {
      await fn()
    } catch {
      msg(
        tr(
          'Check format, size, domain, permissions or library revision.',
          '파일 형식, 크기, 범위, 잠금과 라이브러리 버전을 확인하세요.',
        ),
      )
    }
  }
  const update = (part: Partial<Step>) =>
    set({ ...value, stack: value.stack.map((s, i) => (i === idx ? { ...s, ...part } : s)) })
  const load = (s: Stack) => {
    over(undefined)
    set(s)
    pick(0)
    select(0)
  }
  function hoverItem(item?: Choice) {
    clearTimeout(timer.current)
    if (!item) {
      over(undefined)
      return
    }
    timer.current = setTimeout(() => over(item), 205)
  }
  const x: X = {
    tab,
    value,
    step,
    t,
    idx,
    pick,
    load,
    set,
    replace: (table) => {
      select(0)
      update({ table: fork(table) })
    },
    update,
    page,
    go,
    lib,
    save,
    list,
    checks,
    choose,
    guard,
    msg,
    image,
    refImage,
    reference,
    grade,
    grades,
    setGrade,
    point: Math.min(point, count(t.type, t.size) - 1),
    select,
    sample,
    mode,
    view,
    backend,
    cut,
    split,
  }
  const imports = async (files: File[]) => {
    requireValue(
      files.length && files.length <= 128 && files.reduce((a, b) => a + b.size, 0) <= maxBytes,
    )
    const result: Stack[] = [],
      gradesIn = []
    for (const f of files) {
      if (/\.(bgrade|blook|blookpack)$/i.test(f.name)) {
        gradesIn.push(...deserialize(await f.text()))
        continue
      }
      const items = importFile(f.name, new Uint8Array(await f.arrayBuffer()), depth)
      result.push(...items)
    }
    if (result.length) {
      const items = result.map((v) => ({
        id: 'import/' + uuid(),
        deleted: false,
        folder,
        value: v,
      }))
      await save({ items: [...items, ...lib.items] })
      load(result[0]!)
      go('Inspector')
      msg(
        tr('Imported · verify color space', '가져옴 · 색상 공간을 확인하세요') +
          ' × ' +
          items.length,
      )
    }
    if (gradesIn.length) {
      addGrade([...gradesIn, ...grades])
      setGrade(gradesIn[0])
      go('Creator')
    }
  }
  const apply = (duplicate = false) =>
    guard(() => {
      applyLut(tab, key, value, duplicate)
      closeLut()
    })
  const output = useMemo(() => {
    try {
      return rgb(transform(value)(sample))
    } catch {
      return '—'
    }
  }, [value, sample])
  return (
    <dialog
      ref={modal}
      className="cg lt"
      onCancel={(e) => {
        e.preventDefault()
        closeLut()
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        if (e.dataTransfer.files.length) guard(() => imports(Array.from(e.dataTransfer.files)))
      }}
    >
      <header>
        <Boxes size={19} />
        <b>BARA CHROMA</b>
        <strong>{tr('LUT Studio', 'LUT 스튜디오')}</strong>
        <span style={{ flex: 1 }} />
        <button
          aria-pressed={!value.enabled}
          onClick={() => set({ ...value, enabled: !value.enabled })}
        >
          {tr('Bypass', '효과 일시 해제')}
        </button>
        <button
          onClick={() => {
            view(mode === 'Vertical' ? 'Preview' : 'Vertical')
            if (page === 'Cube') go('Inspector')
          }}
        >
          {tr('Before and after', '보정 전후')}
        </button>
        <input
          hidden
          ref={file}
          type="file"
          multiple
          accept=".cube,.spi1d,.spi3d,.3dl,.blut,.blutpack,.blutstack,.bgrade,.blook,.blookpack"
          onChange={(e) => {
            const a = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (a.length) guard(() => imports(a))
          }}
        />
        <button onClick={() => file.current?.click()}>{tr('Import LUT', 'LUT 가져오기')}</button>
        <button
          onClick={() =>
            guard(async () => {
              await save({ items: [{ id: uuid(), value, folder, deleted: false }, ...lib.items] })
              msg(tr('Saved in library', '라이브러리에 저장됨'))
            })
          }
        >
          {tr('Save LUT', 'LUT 저장')}
        </button>
        <button onClick={() => setLanguage(lang === 'en' ? 'ko' : 'en')}>
          {lang === 'en' ? '한국어' : 'English'}
        </button>
        <button aria-label={tr('Close', '닫기')} onClick={closeLut}>
          <Close size={15} />
        </button>
      </header>
      <nav>
        {tabs.map((k) => (
          <button
            key={k}
            aria-pressed={page === k}
            onClick={() => {
              go(k)
              if (k === 'Comparison') view('Side by side')
            }}
          >
            {tr(k, titles[k]!)}
          </button>
        ))}
      </nav>
      <main>
        <Browser x={x} hover={hoverItem} folder={folder} setFolder={setFolder} />
        <section className="cg-center">
          {page === 'Cube' ? (
            <Cube x={x} />
          ) : (
            <>
              <div className="cg-row">
                <Select
                  label={tr('Preview source', '미리보기 원본')}
                  v={input}
                  list={['Document', 'Layer', 'Selection', 'Reference', 'Chart', 'Gray', 'Test']}
                  on={(k) =>
                    guard(() => {
                      let img: ImageData | undefined
                      if (k === 'Document') img = base?.image
                      else if (k === 'Reference') img = refImage
                      else if (k === 'Layer' || k === 'Selection')
                        img = thumbnail(
                          currentInput(tab, k, defaults, undefined, tab.doc.activeLayerId),
                        )
                      else img = chart(k)
                      requireValue(img)
                      preview(img)
                      inputMode(k)
                    })
                  }
                />
                <small>
                  {t.name} · {t.size}
                  {t.type === '3D' ? '³' : ''} · {t.method}
                </small>
                <Select
                  label={tr('Renderer', '렌더러')}
                  v={backend}
                  list={['WebGL2', 'WebGPU', 'CPU']}
                  on={chooseBackend}
                />
              </div>
              <Monitor
                x={x}
                hover={hover}
                mask={image === base?.image ? base?.mask : undefined}
                opacity={base?.opacity ?? 1}
                on={(r, g) => {
                  const j =
                    4 * (Math.floor(r * image.width) + Math.floor(g * image.height) * image.width)
                  setSample([
                    image.data[j]! / 255,
                    image.data[j + 1]! / 255,
                    image.data[j + 2]! / 255,
                  ])
                }}
              />
              <div className="lt-rgb">
                {rgb(sample)} → {output}
              </div>
            </>
          )}
          <Strip x={x} />
        </section>
        <aside key={page}>
          <strong>{tr(page, titles[page]!)}</strong>
          {page === 'Inspector' ? (
            <Inspector x={x} />
          ) : page === 'Creator' ? (
            <Creator x={x} />
          ) : page === 'Editor' || page === 'Cube' ? (
            <Editor x={x} />
          ) : page === 'Mixer' ? (
            <Mixer x={x} />
          ) : page === 'Files' ? (
            <Files x={x} depth={depth} bits={bits} />
          ) : (
            <Stats x={x} />
          )}
        </aside>
      </main>
      <footer>
        <span role="status">{warning || t.name + ' · ' + t.input + ' → ' + t.output}</span>
        <button onClick={() => load(original)}>{tr('Revert', '되돌리기')}</button>
        <button onClick={() => load(initial())}>{tr('Reset', '초기화')}</button>
        <button onClick={closeLut}>{tr('Cancel', '취소')}</button>
        <button onClick={() => apply(true)}>{tr('New layer', '새 레이어')}</button>
        <button className="cg-primary" onClick={() => apply()}>
          {tr('Apply', '적용')}
        </button>
      </footer>
    </dialog>
  )
}
