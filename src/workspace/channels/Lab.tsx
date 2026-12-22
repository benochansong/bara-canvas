import { useCallback, useEffect, useRef, useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { errorMessage } from '../../services/lifecycle'
import {
  active,
  asset,
  commit,
  inputs,
  key,
  output,
  thumb,
  rendered,
} from '../../services/channels'
import { job } from '../../engines/channels/jobs'
import {
  layouts,
  methods,
  colors,
  semantics,
  materialKeys,
  parts,
  policies,
  packing,
  type Packing,
  type Slot,
  type Layout,
} from '../../engines/channels/model'
import {
  builtins,
  defaults,
  defaultSlot,
  encodePresets,
  parsePresets,
  preset,
  dimensions,
  type Sources,
} from '../../engines/channels/packing'
import type { produce } from '../../engines/channels/task'
import { check } from '../../engines/file/project/limits'
import { display } from '../../engines/channels/pixels'
import { Material } from './Material'
import {
  useLang,
  useTask,
  Num,
  Toggle,
  Picture,
  Select,
  Source,
  download,
  close,
  useCh,
} from './ui'
const storeKey = 'bara.channel.presets'
function saved() {
  try {
    return parsePresets(localStorage.getItem(storeKey) ?? '')
  } catch {
    return []
  }
}
type Mode = 'chLab' | 'chMerge' | 'chSplit'
export function Lab({ tab: t, mode }: { tab: Tab; mode: Mode }) {
  const tr = useText(),
    l = useLang(),
    d = t.doc,
    c = active(d),
    task = useTask(t),
    s = useCh()
  const tabs = useWorkspace((v) => v.tabs)
  const start = () =>
    mode === 'chLab' && c.lab
      ? c.lab
      : mode === 'chLab'
        ? defaults('ORM', d)
        : preset(23, d, s.session === t.session ? s.source : 'merged').value
  const [p, update] = useState(start),
    [assets, keep] = useState(c.assets),
    [which, pick] = useState(0),
    [scene, show] = useState('rgb'),
    [unpack, split] = useState(mode === 'chSplit')
  const [result, dest] = useState('zip'),
    [include, mark] = useState([true, true, true, true]),
    [preview, view] = useState<ReturnType<typeof produce>>(),
    [error, warn] = useState(''),
    [waiting, wait] = useState(true),
    [resampling, resizeNotice] = useState(false)
  const [noGL, fallback] = useState(false),
    [user, save] = useState(saved),
    [name, rename] = useState(''),
    [index, indexOf] = useState(-1)
  const [action, format] = useState<'png' | 'package' | 'manifest'>('png')
  const cache = useRef<Sources>({}),
    file = useRef<HTMLInputElement>(null),
    presetsFile = useRef<HTMLInputElement>(null)
  const slot = p.slots[which]!
  const patch = (fields: Partial<Packing>) => update({ ...p, ...fields })
  const setSlot = (i: number, v: Partial<Slot>) =>
    update((old) => ({ ...old, slots: old.slots.map((x, j) => (j === i ? { ...x, ...v } : x)) }))
  const set = (v: Partial<Slot>) => setSlot(which, v)
  const swap = (i: number, j: number) => {
    const a = p.slots.slice()
    a[i] = p.slots[j]!
    a[j] = p.slots[i]!
    patch({ slots: a, layout: 'RGBA' })
  }
  const failed = useCallback(() => {
    fallback(true)
    show('rgb')
  }, [])
  const version = key(t)
  const want3D = scene === 'material'
  useEffect(() => {
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      try {
        wait(true)
        const v = packing.parse(p),
          src = inputs(d, v, assets, cache.current)
        const response = await job(
          version,
          'produce',
          [v, src, 'preview', include, 640],
          ctrl.signal,
        )
        if (!ctrl.signal.aborted) {
          resizeNotice(
            Object.values(src).some(
              (x) => x.width !== response.full.width || x.height !== response.full.height,
            ),
          )
          view(response)
          warn('')
        }
      } catch (e) {
        if (!ctrl.signal.aborted) {
          view(undefined)
          warn(errorMessage(e, 'chError'))
        }
      } finally {
        if (!ctrl.signal.aborted) wait(false)
      }
    }, 120)
    return () => {
      ctrl.abort()
      clearTimeout(timer)
    }
  }, [p, assets, version, d, include])
  function append(a: ReturnType<typeof asset>, i?: number) {
    check(
      assets.length < 24 &&
        [...assets, a].reduce(
          (sum, x) => sum + x.planes.reduce((bytes, p) => bytes + p.bytes, 0),
          0,
        ) <=
          512 * 1024 ** 2,
      'tooLarge',
    )
    keep([...assets, a])
    if (i !== undefined) {
      setSlot(i, { source: 'asset:' + a.id, part: 'r' })
      pick(i)
    } else if (unpack) {
      patch({
        slots: p.slots.map((s, k) => ({ ...s, source: 'asset:' + a.id, part: colors[k]! })),
        policy: 'first',
      })
    }
  }
  function load(file: File | undefined, i?: number) {
    if (!file) return
    task.run(async (signal, guard) => {
      check(file.size <= 320 * 1024 ** 2 && assets.length < 24, 'tooLarge')
      const m = await job(version, 'decode', [new Uint8Array(await file.arrayBuffer())], signal)
      guard()
      append(asset(file.name, m), i)
    })
  }
  function layout(layout: Layout) {
    const next = defaults(layout, p)
    pick(0)
    patch({
      layout,
      rgb: next.rgb,
      slots: next.slots.map((v, i) => {
        const old = unpack
          ? p.slots[i]
          : p.slots.find((s) => s.semantic === v.semantic && v.semantic !== 'custom')
        return old ? { ...old, semantic: v.semantic } : v
      }),
      normalize: false,
      blue: false,
    })
  }
  function applyPreset(i: number) {
    indexOf(i)
    if (i < 0) return
    const item =
      i < builtins.length
        ? preset(
            i,
            d,
            p.slots[which]?.source.startsWith('asset:') ? p.slots[which]!.source : 'merged',
          )
        : user[i - builtins.length]
    if (!item) return
    rename(item.name)
    pick(0)
    update(item.value)
    if (i === 22) format('package')
  }
  function store(next: typeof user) {
    try {
      if (next.length) localStorage.setItem(storeKey, encodePresets(next))
      else localStorage.removeItem(storeKey)
      save(next)
      indexOf(-1)
    } catch {
      task.fail(tr.ajInvalid)
    }
  }
  const custom = index - builtins.length
  function execute(a: 'save' | 'export' | 'unpack' | 'layer' | 'document') {
    task.run(async (signal, guard) => {
      const plan = packing.parse(p),
        src = inputs(d, plan, assets, cache.current)
      dimensions(plan, src)
      if (a === 'save') {
        commit(t, { ...c, lab: plan, assets }, 'chLab')
        close()
        return
      }
      const r = await job(
        version,
        'produce',
        [plan, src, a === 'export' ? action : a === 'unpack' ? 'split' : 'merge', include],
        signal,
      )
      guard()
      if (a === 'unpack' && (result === 'files' || result === 'zip')) {
        const files = await job(version, 'splitFiles', [r.split, result === 'zip', p.name], signal)
        guard()
        for (const [name, bytes] of Object.entries(files)) download(bytes, name)
      } else if (a === 'export') {
        for (const [name, bytes] of Object.entries(r.files)) download(bytes, name)
      } else if (a === 'unpack') {
        await output(
          t,
          r.split,
          result === 'alpha' ? 'alpha' : result === 'document' ? 'document' : 'layer',
          'chSplit',
          signal,
        )
        close()
      } else if (r.image) {
        await output(t, [{ name: plan.name, pixels: r.image }], a, 'chMerge', signal)
        close()
      }
    })
  }
  const image = preview?.image
  const full = preview?.full
  const dropping = (i?: number) => ({
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      load(e.dataTransfer.files[0], i)
    },
  })
  return (
    <Dialog
      className="ch ch-dialog ch-lab"
      title={tr.chLab + (mode === 'chLab' ? '' : ' · ' + tr[mode]) + ' / 8 bit'}
      dismiss={task.dismiss}
    >
      <div className="ch-columns" inert={task.busy}>
        <aside>
          <h3>{l('Texture sources', '텍스처 원본')}</h3>
          <button className="ch-drop" {...dropping()} onClick={() => file.current?.click()}>
            ＋ {l('Import data PNG', '데이터 PNG 가져오기')}
          </button>
          <input
            hidden
            type="file"
            accept=".png"
            ref={file}
            onChange={(e) => {
              load(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          {tabs.length > 1 && (
            <label>
              {l('Import document snapshot', '열린 문서 사본 가져오기')}
              <select
                value=""
                onChange={(e) => {
                  const source = tabs.find((v) => v.session === e.target.value)
                  if (source)
                    task.run(async () =>
                      append(asset(source.doc.name, rendered(source.doc)), which),
                    )
                }}
              >
                <option value="">{l('Choose document', '문서 선택')}</option>
                {tabs
                  .filter((v) => v.session !== t.session)
                  .map((v) => (
                    <option key={v.session} value={v.session}>
                      {v.doc.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {assets.map((a) => (
            <div className="ch-row" key={a.id}>
              <button className="ch-name" onClick={() => set({ source: 'asset:' + a.id })}>
                <Picture image={thumb(a.planes[0]!, 'gray')} />
                <span>
                  {a.name}
                  <small>
                    {a.planes[0]!.width}×{a.planes[0]!.height}
                  </small>
                </span>
              </button>
              <button
                disabled={
                  p.slots.some((slot) => slot.source === 'asset:' + a.id) ||
                  materialKeys.some((k) => p[k] === 'asset:' + a.id)
                }
                onClick={() => keep(assets.filter((v) => v !== a))}
              >
                ×
              </button>
            </div>
          ))}
          <h4>{l('Packing', '패킹')}</h4>
          <Select title={l('Layout', '배치')} value={p.layout} on={layout} items={layouts} />
          <Toggle
            title={l('RGB only', 'RGB 전용')}
            value={p.rgb}
            on={(rgb) => {
              patch({ rgb })
              pick(0)
            }}
          />
          <select
            aria-label={tr.ajLooks}
            value={index}
            onChange={(e) => applyPreset(+e.target.value)}
          >
            <option value={-1}>{tr.ajLooks} · 24</option>
            {[...builtins, ...user].map((u, i) => (
              <option key={i} value={i}>
                {i < builtins.length ? l(u.name) : u.name}
              </option>
            ))}
          </select>
          <details>
            <summary>
              {l('My presets', '내 프리셋')} · {user.length}
            </summary>
            <input
              aria-label={tr.ajName}
              placeholder={tr.ajName}
              maxLength={90}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <div className="ch-grid">
              <button disabled={!name.trim()} onClick={() => store([...user, { name, value: p }])}>
                {tr.ajSave}
              </button>
              <button
                disabled={custom < 0 || !name.trim()}
                onClick={() => store(user.map((a, i) => (custom === i ? { ...a, name } : a)))}
              >
                {tr.ajRename}
              </button>
              <button
                disabled={index < 0}
                onClick={() => store([...user, { name: name + ' 2', value: p }])}
              >
                {tr.ajDuplicate}
              </button>
              <button
                disabled={custom < 0}
                onClick={() => store(user.filter((_, i) => i !== custom))}
              >
                {tr.ajDelete}
              </button>
              <button onClick={() => presetsFile.current?.click()}>{tr.ajImport}</button>
              <input
                hidden
                ref={presetsFile}
                type="file"
                accept=".bchannel,.bchannelpack"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (!f) return
                  try {
                    check(f.size < 2097152)
                    store([...user, ...parsePresets(await f.text())])
                  } catch {
                    task.fail(tr.ajInvalid)
                  }
                }}
              />
              <button
                onClick={() => {
                  try {
                    const pack = index < 0 && user.length > 0
                    download(
                      new TextEncoder().encode(
                        encodePresets(pack ? user : [{ name: name || p.name, value: p }]),
                      ),
                      pack ? 'Channels.bchannelpack' : 'Channel.bchannel',
                    )
                  } catch {
                    task.fail(tr.ajInvalid)
                  }
                }}
              >
                {tr.ajExport}
              </button>
              <button
                onClick={() => {
                  if (confirm(tr.ajRestore)) store([])
                }}
              >
                {tr.ajDefaults}
              </button>
            </div>
          </details>
          <p>
            {l(
              'Presets assign channels. Provide the texture maps for your material.',
              '프리셋은 채널을 배치합니다. 재질에 사용할 원본 맵을 지정하세요.',
            )}
          </p>
          <h4>{l('Resolution', '해상도')}</h4>
          {resampling && (
            <p>
              {l(
                'Some inputs will be resampled. Check the size policy and each channel filter.',
                '일부 원본의 해상도가 변경됩니다. 크기 정책과 각 채널의 보간법을 확인하세요.',
              )}
            </p>
          )}
          <Select
            title={l('Size policy', '크기 정책')}
            items={policies}
            value={p.policy}
            on={(policy) => patch({ policy })}
          />
          <div className="ch-row">
            {[256, 512, 1024, 2048, 4096, 8192].map((n) => (
              <button key={n} onClick={() => patch({ width: n, height: n, policy: 'customSize' })}>
                {n}
              </button>
            ))}
          </div>
          <div className="ch-grid">
            {(['width', 'height'] as const).map((k, i) => (
              <Num
                key={k}
                label={i ? 'H' : 'W'}
                n={p[k]}
                on={(v) => patch({ [k]: v, policy: 'customSize' })}
                min={1}
                max={8192}
              />
            ))}
          </div>
          <h4>{l('Material maps', '재질 맵')}</h4>
          {materialKeys.map((k) => (
            <Source
              key={k}
              doc={d}
              assets={assets}
              label={k === 'normal' ? l('Normal Map', '노멀맵') : l(k)}
              constant
              value={p[k]}
              on={(id) => patch({ [k]: id })}
            />
          ))}
          <Toggle
            title={l('Flip normal map G', '노멀맵 G 반전')}
            value={p.flipNormalY}
            on={(flipNormalY) => patch({ flipNormalY })}
          />
          <Select
            title={l('Normal convention', '노멀 방향')}
            items={['opengl', 'directx']}
            value={p.convention}
            on={(convention) => patch({ convention })}
          />
        </aside>
        <div className="ch-center">
          <div className="ch-row">
            {['rgb', ...colors, 'material'].map((k) => (
              <button
                key={k}
                disabled={k === 'material' && noGL}
                onClick={() => show(k)}
                aria-pressed={scene === k}
              >
                {k === 'material'
                  ? '3D · ' + l('Material Preview', '재질 미리보기')
                  : k.toUpperCase()}
              </button>
            ))}
          </div>
          {want3D && image && preview ? (
            <Material image={image} p={p} material={preview.material} fail={failed} />
          ) : (
            <div className="ch-backdrop">
              <Picture
                image={
                  image && display(image, undefined, { show: scene, invert: false, color: false })
                }
              />
            </div>
          )}
          <p role="status">
            {error ||
              (waiting
                ? tr.sfWait
                : full
                  ? full.width +
                    ' × ' +
                    full.height +
                    ' · ' +
                    l('Raw data', '수치 데이터') +
                    ' · ' +
                    (p.rgb ? 'RGB' : 'RGBA') +
                    ' / 8'
                  : '')}
          </p>
          {noGL && (
            <p>
              {l(
                'WebGL 2 unavailable. Use 2D preview.',
                'WebGL 2를 사용할 수 없습니다. 2D 미리보기를 사용하세요.',
              )}
            </p>
          )}
          <div className="ch-slots">
            {p.slots.map((v, i) => (
              <button
                key={i}
                {...dropping(i)}
                disabled={p.rgb && i === 3}
                aria-pressed={i === which}
                onClick={() => pick(i)}
              >
                <b>{colors[i]!.toUpperCase()}</b>
                {image && <Picture image={thumb(image, colors[i]!, 64)} />}
                <span>{l(v.semantic)}</span>
              </button>
            ))}
          </div>
        </div>
        <aside>
          <h3>
            {colors[which]!.toUpperCase()} · {l(slot.semantic)}
          </h3>
          <label className="ch-drop" {...dropping(which)}>
            ＋ {l('Drop or open PNG', 'PNG 놓기 또는 열기')}
            <input
              hidden
              type="file"
              accept=".png"
              onChange={(e) => {
                load(e.target.files?.[0], which)
                e.target.value = ''
              }}
            />
          </label>
          <Source
            doc={d}
            assets={assets}
            value={slot.source}
            on={(source) => set({ source })}
            label={l('Source', '원본')}
            constant
          />
          <Select
            title={l('Semantic', '데이터 의미')}
            value={slot.semantic}
            on={(semantic) => set({ semantic })}
            items={semantics}
          />
          {slot.source === 'constant' ? (
            <Num
              label={l('constant')}
              n={slot.constant}
              on={(constant) => set({ constant })}
              step={0.001}
              max={1}
              range
            />
          ) : (
            <>
              <Select
                title={l('Input channel', '입력 채널')}
                items={parts}
                value={slot.part}
                on={(part) => set({ part })}
              />
              <Select
                title={l('Resampling', '리샘플링')}
                items={methods}
                value={slot.method}
                on={(method) => set({ method })}
              />
              {full &&
                cache.current[slot.source] &&
                (cache.current[slot.source]!.width !== full.width ||
                  cache.current[slot.source]!.height !== full.height) && (
                  <p>
                    {l('Resampling', '리샘플링')} · {cache.current[slot.source]!.width}×
                    {cache.current[slot.source]!.height} → {full.width}×{full.height}
                  </p>
                )}
            </>
          )}
          <div className="ch-row">
            <Toggle
              title={l('Invert', '반전')}
              value={slot.invert}
              on={(invert) => set({ invert })}
            />
            <button onClick={() => set(defaultSlot(slot.semantic, which))}>
              {l('Reset', '초기화')}
            </button>
            <button onClick={() => swap(which, (which + 1) % (p.rgb ? 3 : 4))}>
              ⇄ {colors[(which + 1) % (p.rgb ? 3 : 4)]!.toUpperCase()}
            </button>
          </div>
          <div className="ch-grid">
            {(['gain', 'offset', 'min', 'max', 'gamma', 'contrast'] as const).map((k, i) => (
              <Num
                key={k}
                label={
                  [
                    l('multiply'),
                    l('Offset', '오프셋'),
                    l('minimum'),
                    l('maximum'),
                    l('Gamma', '감마'),
                    l('Contrast', '대비'),
                  ][i]!
                }
                n={slot[k]}
                on={(v) => set({ [k]: v })}
                step={0.01}
                min={[0, -2, 0, slot.min, 0.05, 0][i]}
                max={[16, 2, slot.max, 1, 10, 16][i]}
              />
            ))}
          </div>
          <Toggle
            title={l('Reconstruct blue (+Z)', '파랑 재구성 (+Z)')}
            value={p.blue}
            on={(blue) => patch({ blue })}
          />
          <Toggle
            title={l('Normalize vectors', '벡터 정규화')}
            value={p.normalize}
            on={(normalize) => patch({ normalize })}
          />
          <h4>{l('Export Texture', '텍스처 내보내기')}</h4>
          {!p.rgb && (
            <p>
              {l(
                'Layer and document outputs treat A as transparency. Use PNG or ZIP to preserve all data under zero alpha.',
                '레이어와 문서 출력은 A를 투명도로 사용합니다. 알파가 0인 RGB 보존에는 PNG 또는 ZIP을 사용하세요.',
              )}
            </p>
          )}
          <label>
            {l('File prefix', '파일명 접두어')}
            <input
              maxLength={80}
              value={p.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <Select
            title={l('Format', '형식')}
            value={action}
            items={['png', 'package', 'manifest']}
            on={format}
          />
          <p>
            BARA ENGINE — PBR Material ·{' '}
            {l('Proposed format, loader unverified', '제안 형식 · 로더 미검증')}
          </p>
          {unpack && (
            <>
              <h4>{tr.chSplit}</h4>
              <div className="ch-row">
                {colors.slice(0, p.rgb ? 3 : 4).map((k, i) => (
                  <Toggle
                    key={k}
                    title={k.toUpperCase()}
                    value={include[i]!}
                    on={(v) => mark(include.map((x, j) => (i === j ? v : x)))}
                  />
                ))}
              </div>
              <Select
                title={l('Output', '출력')}
                value={result}
                on={dest}
                items={['zip', 'files', 'alpha', 'layer', 'document']}
              />
              <button className="ch-primary" onClick={() => execute('unpack')}>
                {l('Extract channels', '채널 추출')}
              </button>
            </>
          )}
        </aside>
      </div>
      <footer>
        <span role="alert">{task.busy ? tr.sfWait : task.error}</span>
        <button
          disabled={task.busy}
          onClick={() => {
            update(defaults('ORM', d))
            pick(0)
            indexOf(-1)
            mark([true, true, true, true])
          }}
        >
          {l('Reset', '초기화')}
        </button>
        <button disabled={task.busy} onClick={() => swap(0, 1)}>
          R ⇄ G
        </button>
        <button disabled={task.busy} aria-pressed={unpack} onClick={() => split(!unpack)}>
          {l('Unpack', '채널 분리 추출')}
        </button>
        <button disabled={task.busy} onClick={() => execute('layer')}>
          {l('newLayer')}
        </button>
        <button disabled={task.busy} onClick={() => execute('document')}>
          {l('document')}
        </button>
        <button onClick={task.dismiss}>{tr.cancel}</button>
        <button disabled={task.busy} onClick={() => execute('save')}>
          {l('Apply settings', '설정 적용')}
        </button>
        <button disabled={task.busy} className="ch-primary" onClick={() => execute('export')}>
          {l('Export Texture', '텍스처 내보내기')}
        </button>
      </footer>
    </Dialog>
  )
}
