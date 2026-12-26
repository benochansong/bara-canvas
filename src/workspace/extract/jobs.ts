import { useState, useRef, useEffect } from 'react'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import { getTab, apply, save } from '../../services/selection'
import { accessMask, replace } from '../../services/masks'
import { createMask } from '../../engines/masks/raster'
import { invert, pixels, type Mode } from '../../engines/selection/mask'
import { currentInput, external, revision, type Region } from '../../core/chroma/extract/source'
import {
  options,
  defaults,
  version,
  type Settings,
  type Source,
} from '../../core/chroma/extract/settings'
import { clearCache, processInput, type Result } from '../../core/chroma/extract/runner'
import { type Target } from '../../core/chroma/extract/map'
import type { Analysis } from '../../core/chroma/extract/engine'
import { useT } from '../chroma/controls'
const key = 'bara.analysis.1'
export type RecordItem = { r: Analysis; star?: boolean }
function restore(): RecordItem[] {
  try {
    const items: RecordItem[] = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(items))
      return items
        .slice(0, 16)
        .filter(
          ({ r }) =>
            r.schemaVersion === version &&
            options.safeParse(r.settings).success &&
            r.source.name.length &&
            r.fingerprint.spatial.length === r.settings.grid ** 2 &&
            r.lightnessStatistics.histogram.length === 256 &&
            r.extractedColors.length <= 64 &&
            r.extractedColors.every((g) => g.color.v.length === 3 && g.percentage >= 0),
        )
  } catch {
    return []
  }
  return []
}
export function isLive(t: Tab | undefined, r: Analysis) {
  return (
    !!t &&
    !t.pending &&
    !t.solo &&
    r.sourceType !== 'External' &&
    t.doc.id === r.sourceId &&
    revision(t) === r.sourceRevision
  )
}
export type Job = { file?: File; type: Source['type']; layer?: string; name: string }
export function useJobs() {
  const t = useT(),
    tab = useWorkspace(current),
    doc = tab?.doc
  const [o, set] = useState(defaults),
    [type, source] = useState<Source['type']>(doc ? 'Composite' : 'External')
  const [box, region] = useState<Region>({
      x: 0,
      y: 0,
      width: doc?.width ?? 1,
      height: doc?.height ?? 1,
    }),
    [label, name] = useState(''),
    [layer, active] = useState(doc?.activeLayerId)
  const [files, queue] = useState<File[]>([]),
    [page, frame] = useState(0),
    [format, info] = useState({ pages: 1, label: '' })
  const [a, display] = useState<Result>(),
    [b, reference] = useState<Result>(),
    [list, results] = useState<Result[]>([]),
    [history, update] = useState(restore)
  const [status, notice] = useState(''),
    [busy, working] = useState(''),
    [progress, step] = useState(0),
    [errors, fail] = useState<string[]>([]),
    [storage, warning] = useState(false)
  const task = useRef<AbortController | undefined>(undefined),
    sequence = useRef(0),
    records = useRef(history)
  function cancel() {
    sequence.current++
    task.current?.abort()
    working('')
    step(0)
  }
  useEffect(
    () => () => {
      sequence.current++
      task.current?.abort()
      clearCache()
    },
    [],
  )
  const stamp = tab && revision(tab)
  useEffect(() => {
    cancel()
    clearCache()
  }, [stamp])
  function edit(p: Partial<Settings>) {
    cancel()
    set((v) => ({ ...v, ...p }))
  }
  function add(batch: File[]) {
    if (!batch.length) return
    cancel()
    source('External')
    frame(0)
    info({ pages: 1, label: '' })
    queue((old) => [...batch, ...old].slice(0, 16))
    if (batch.length + files.length > 16)
      notice(t('Queue limited to 16 files', '대기열은 파일 16개까지입니다'))
  }
  function remember(rows: RecordItem[]) {
    const saved = [...rows.filter((x) => x.star), ...rows.filter((x) => !x.star)].slice(0, 16)
    records.current = saved
    update(saved)
    try {
      localStorage.setItem(key, JSON.stringify(saved))
      warning(false)
    } catch {
      warning(true)
    }
  }
  function show(r: Result) {
    if (r.r.id !== a?.r.id) notice('')
    display(r)
  }
  function guard(f: () => unknown) {
    void Promise.resolve()
      .then(f)
      .catch((e) =>
        notice(
          t('Could not complete', '처리 실패') + ' · ' + String(e?.message || e).slice(0, 120),
        ),
      )
  }
  async function run(jobs: Job[]) {
    cancel()
    const id = sequence.current
    fail([])
    notice('')
    let done = 0
    for (const [i, job] of jobs.entries()) {
      if (id !== sequence.current) break
      const c = (task.current = new AbortController())
      const signal = c.signal
      working(i + 1 + ' / ' + jobs.length + ' · ' + job.name)
      step(0)
      try {
        if (!options.safeParse(o).success)
          throw Error(
            t('Check numeric limits and tone boundaries', '수치 범위와 명도 경계를 확인하세요'),
          )
        const input = job.file
          ? await external(job.file, signal, jobs.length === 1 ? page : 0, (pages, label) => {
              if (!i && !signal.aborted) info({ pages, label })
            })
          : tab && job.type !== 'External' && !tab.pending
            ? currentInput(tab, job.type, o, box, job.layer, jobs.length === 1 ? label : '')
            : undefined
        if (!input) throw Error(t('Choose an image', '이미지를 선택하세요'))
        const { result, hit } = await processInput(input, o, signal, step)
        if (id !== sequence.current || signal.aborted || !result) continue
        if (!job.file && !isLive(getTab(), result.r)) throw Error('stale')
        const { r } = result
        show(result)
        step(1)
        done++
        results((prev) =>
          [result, ...prev.filter((x) => x.r.id !== r.id)]
            .slice(0, 16)
            .map((v, i) => (i < 5 ? v : { r: v.r, thumbnail: v.thumbnail })),
        )
        remember([
          { r, star: records.current.find((x) => x.r.id === r.id)?.star },
          ...records.current.filter((x) => x.r.id !== r.id),
        ])
        notice(hit ? t('Cached result', '캐시 결과') : t('Analysis complete', '분석 완료'))
      } catch (e) {
        if (id !== sequence.current) break
        const reason = signal.aborted
          ? t('Canceled', '취소됨')
          : e instanceof Error
            ? e.message
            : String(e)
        fail((prev) => [...prev, job.name + ' · ' + reason.slice(0, 110)])
      }
    }
    if (id === sequence.current) {
      working('')
      if (jobs.length > 1) notice(done + ' / ' + jobs.length + ' ' + t('completed', '완료'))
    }
  }
  function start() {
    return run([
      {
        type,
        file: type === 'External' ? files[0] : undefined,
        name: type === 'External' ? (files[0]?.name ?? 'File') : type,
        layer,
      },
    ])
  }
  async function select(target: Target, mode: Mode | 'save' | 'mask', inverse: boolean) {
    if (!tab || !a || !isLive(tab, a.r)) throw Error('stale')
    cancel()
    const c = (task.current = new AbortController()),
      { r } = a,
      id = sequence.current
    if (!a.preview) throw Error('source')
    working(t('Building selection', '선택 영역 계산 중'))
    try {
      const input = currentInput(tab, r.sourceType, r.settings, r.source.region, r.source.target)
      if (input.source.layers?.map((p) => p.id).join() !== r.source.layers?.map((p) => p.id).join())
        throw Error('stale')
      const { values } = await processInput(input, r.settings, c.signal, step, target)
      if (!values || c.signal.aborted) return
      if (
        !isLive(getTab(), r) ||
        getTab()?.doc !== tab.doc ||
        getTab()?.selected.join() !== tab.selected.join()
      )
        throw Error('stale')
      const region = input.source.region!
      const raw = pixels(
        tab.doc,
        region,
        (x, y) => values[(y - region.y) * region.width + x - region.x]!,
      )
      const result = inverse ? invert(raw) : raw
      if (mode === 'save') save(tab, label.trim().slice(0, 48) || 'Chroma', undefined, result)
      else if (mode === 'mask') {
        const access = accessMask(tab)
        if (!access.create) throw Error('locked')
        replace(tab, 'lmAdd', createMask(access.l, tab.doc, 'lmShowSelection', result), true)
      } else apply(tab, result, mode)
      notice(t('Applied', '적용 완료'))
    } catch (e) {
      if (!c.signal.aborted) throw e
    } finally {
      if (id === sequence.current) working('')
    }
  }
  return {
    tab,
    o,
    type,
    source,
    edit,
    box,
    region,
    label,
    name,
    layer,
    active,
    files,
    add,
    queue,
    page,
    frame,
    format,
    a,
    b,
    reference,
    show,
    list,
    results,
    history,
    remember,
    status,
    notice,
    busy,
    progress,
    errors,
    storage,
    guard,
    run,
    start,
    select,
    cancel,
    skip: () => task.current?.abort(),
  }
}
export type Jobs = ReturnType<typeof useJobs>
