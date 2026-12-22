import { useState, useMemo, useEffect } from 'react'
import { type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { Dialog } from '../../components/Dialog'
import { useTask, useLang, Num, Source, download } from '../channels/ui'
import { close } from './state'
import { View } from './View'
import { job } from '../../engines/channels/jobs'
import { baseline, identity, type Move, type Exposure as Values } from '../../engines/luma/exposure'
import { key } from '../../services/channels'
import { check } from '../../engines/file/project/limits'
import { errorMessage } from '../../services/lifecycle'
import { blendGroup, readGroup, group, input, toSize, restrict } from '../../services/luma'
import type { Image } from '../../engines/channels/png'

export function Exposure({ tab: t }: { tab: Tab }) {
  const d = t.doc,
    l = useLang(),
    tr = useText(),
    task = useTask(t, close),
    id = key(t)
  const old = useMemo(() => blendGroup(d), [d])
  const [edit, editing] = useState(!!old),
    [v, set] = useState(old?.value ?? baseline())
  const [refs, change] = useState(() => {
    const a = d.layers.filter((r) => r.resourceId && r.visible).slice(-3)
    return [0, 1, 2].map((i) => (a[i] ? 'layer:' + a[i]!.id : 'merged'))
  })
  const [files, load] = useState<Record<number, Image>>({}),
    [protection, protect] = useState(old ? 'saved' : 'none')
  const [active, select] = useState(0),
    [error, warn] = useState(''),
    [status, tell] = useState(''),
    [image, show] = useState<Image>()
  const roles = ['dark', 'normal', 'bright'] as const,
    names = [
      l('Dark exposure', '저노출'),
      l('Normal exposure', '표준 노출'),
      l('Bright exposure', '고노출'),
    ]
  const modes = ['composite', 'original', 'split', 'weights', 'difference', ...roles] as const
  const [mode, view] = useState<(typeof modes)[number]>('composite')
  const sources = useMemo(() => {
    try {
      const data =
        edit && old
          ? readGroup(d, old)
          : {
              images: refs.map((r, i) => toSize(r === 'file' ? files[i]! : input(d, r), d)),
              protect: undefined,
            }
      return { ...data, protect: protection === 'saved' ? data.protect : restrict(d, protection) }
    } catch {
      return
    }
  }, [edit, old, refs, d, files, protection])
  useEffect(() => {
    const c = new AbortController(),
      signal = c.signal
    const timer = setTimeout(async () => {
      try {
        check(sources, 'chMissing')
        const { images, protect } = sources
        const picture = await job(
          id,
          'blend',
          [images, v, protect, 840, mode === 'split' ? 'composite' : mode],
          signal,
        )
        if (mode === 'split') {
          const original = await job(id, 'blend', [images, v, protect, 840, 'original'], signal)
          const stride = picture.width * 4
          for (let i = 0; i < picture.data.length; i += stride)
            picture.data.set(original.data.subarray(i, i + Math.floor(picture.width / 2) * 4), i)
        }
        if (!signal.aborted) {
          show(picture)
          warn('')
        }
      } catch (e) {
        if (!signal.aborted) {
          show(undefined)
          warn(errorMessage(e, 'chError'))
        }
      }
    }, 110)
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [id, sources, v, mode])
  function align() {
    task.run(async (signal, guard) => {
      check(sources, 'chMissing')
      const moves: Values['moves'] = [...v.moves],
        list: string[] = []
      for (let k = 0; k < 3; k++) {
        if (k === v.reference) {
          moves[k] = identity()
          continue
        }
        const a = await job(id, 'align', [sources.images[v.reference]!, sources.images[k]!], signal)
        if (a.reliable) moves[k] = { ...identity(), x: a.x, y: a.y }
        list.push(
          names[k] +
            ' · ' +
            Math.round(a.confidence * 100) +
            '% ' +
            (a.reliable ? a.x + ', ' + a.y : l('Check manually', '수동 확인 필요')),
        )
      }
      guard()
      set({ ...v, moves })
      tell(list.join(' / '))
      view('difference')
    })
  }
  function output(file: boolean) {
    task.run(async (signal, guard) => {
      check(sources, 'chMissing')
      const { images, protect } = sources,
        pixels = await job(id, 'blend', [images, v, protect], signal)
      guard()
      if (file) {
        const bytes = await job(id, 'encode', [pixels], signal)
        guard()
        download(bytes, 'Exposure.png')
      } else {
        await group(t, images, pixels, v, protect, edit, signal)
        close()
      }
    })
  }
  const changeRef = (k: number, r: string) => change(refs.map((s, i) => (i === k ? r : s)))
  const move = (m: Partial<Move>) => {
    const moves: Values['moves'] = [...v.moves]
    moves[active] = { ...moves[active]!, ...m }
    set({ ...v, moves })
  }
  function control(
    k: keyof Omit<Values, 'moves' | 'reference' | 'version'>,
    name: string,
    min = 0,
    max = 4,
    step = 0.01,
  ) {
    return (
      <Num
        key={k}
        label={name}
        n={v[k]}
        min={min}
        max={max}
        step={step}
        range
        on={(n) => set({ ...v, [k]: n })}
      />
    )
  }
  return (
    <Dialog
      className="ch ch-dialog lu"
      title={tr.luExposure + ' · ' + d.name}
      dismiss={task.dismiss}
    >
      <div className="ch-columns" inert={task.busy}>
        <aside>
          <h3>{l('Exposures', '노출 소스')}</h3>
          {edit ? (
            <>
              <p>
                {l('Editing saved sources', '저장한 소스 재편집')} · {old?.g.name}
              </p>
              <button
                onClick={() => {
                  editing(false)
                  protect('none')
                  set(baseline())
                }}
              >
                {l('New group', '새 그룹')}
              </button>
            </>
          ) : (
            <>
              {roles.map((r, i) => (
                <section key={r}>
                  <Source
                    doc={d}
                    label={names[i]!}
                    value={refs[i]!}
                    on={(x) => changeRef(i, x)}
                    extra={files[i] ? [['file', 'PNG']] : []}
                  />
                  <label className="lu-file">
                    {l('Import PNG', 'PNG 가져오기')}
                    <input
                      hidden
                      type="file"
                      accept=".png"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        e.target.value = ''
                        if (f)
                          task.run(async (signal, guard) => {
                            check(f.size < 320 * 1024 ** 2, 'tooLarge')
                            const p = await job(
                              id,
                              'decode',
                              [new Uint8Array(await f.arrayBuffer())],
                              signal,
                            )
                            guard()
                            load({ ...files, [i]: p })
                            changeRef(i, 'file')
                          })
                      }}
                    />
                  </label>
                </section>
              ))}
              <p>{l('Images are fitted to the canvas.', '캔버스 크기에 맞게 조절합니다.')}</p>
            </>
          )}
          <label>
            {l('Reference', '기준')}
            <select
              value={v.reference}
              onChange={(e) => {
                set({ ...v, reference: +e.target.value, moves: baseline().moves })
                tell('')
              }}
            >
              {names.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button onClick={align}>{l('Auto align · translation', '자동 정렬 · 평행 이동')}</button>
          <p>{status}</p>
          <h4>{l('Manual alignment', '수동 정렬')}</h4>
          <select
            aria-label={l('Transform', '변형')}
            value={active}
            onChange={(e) => select(+e.target.value)}
          >
            {names.map((n, i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
          <div className="ch-grid">
            {(['x', 'y', 'angle', 'scale'] as const).map((k) => (
              <Num
                key={k}
                label={
                  k === 'angle'
                    ? l('Rotation °', '회전 °')
                    : k === 'scale'
                      ? l('Scale', '배율')
                      : k.toUpperCase()
                }
                n={v.moves[active]![k]}
                min={k === 'scale' ? 0.1 : k === 'angle' ? -180 : -8192}
                max={k === 'scale' ? 10 : k === 'angle' ? 180 : 8192}
                step={0.01}
                on={(n) => move({ [k]: n })}
              />
            ))}
          </div>
          <button onClick={() => move(identity())}>{l('Reset transform', '변형 초기화')}</button>
        </aside>
        <div className="ch-center">
          <div className="ch-row">
            {modes.map((m, i) => (
              <button key={m} aria-pressed={mode === m} onClick={() => view(m)}>
                {
                  [
                    l('Composite', '합성'),
                    l('Reference', '기준'),
                    l('Split', '분할'),
                    l('Weights', '가중치'),
                    l('Difference', '차이'),
                    ...names,
                  ][i]
                }
              </button>
            ))}
          </div>
          <View image={image} size={d} pan />
          <div className="lu-status">
            {mode === 'weights'
              ? l(
                  'Red · dark  /  Green · normal  /  Blue · bright',
                  '빨강 · 저노출 / 녹색 · 표준 / 파랑 · 고노출',
                )
              : l('Linear RGB blend · SDR preview', '선형 RGB 합성 · SDR 미리보기')}
          </div>
        </div>
        <aside>
          <h3>{l('Blend weights', '합성 가중치')}</h3>
          {roles.map((k, i) => control(k, names[i]!))}
          {control('high', l('Highlight selectivity', '하이라이트 선택도'), 0.1, 8)}
          {control('low', l('Shadow selectivity', '섀도 선택도'), 0.1, 8)}
          {control('smooth', l('Transition contrast', '전환 대비'), 0.1, 8)}
          {control('feather', l('Feather · px', '페더 · px'), 0, 100, 1)}
          {control('balance', l('Cool / Warm', '차갑게 / 따뜻하게'), -1, 1)}
          <h4>{l('Manual ghost reduction', '수동 잔상 완화')}</h4>
          <Source
            doc={d}
            label={l('Protect reference', '기준 보호')}
            value={protection}
            on={protect}
            extra={
              edit
                ? [
                    ['saved', l('Saved mask', '저장한 마스크')],
                    ['none', l('none')],
                  ]
                : [['none', l('none')]]
            }
          />
          {control('deghost', l('Reference priority', '기준 우선도'), 0, 1)}
          <p>
            {l(
              'White restores the reference. Check moving details in Difference.',
              '흰색은 기준 사진을 복원합니다. 차이 보기로 움직인 부분을 확인하세요.',
            )}
          </p>
        </aside>
      </div>
      <footer>
        <span role="alert">{task.busy ? tr.sfWait : task.error || error}</span>
        <button
          disabled={task.busy}
          onClick={() => {
            set(baseline())
            tell('')
          }}
        >
          {l('Reset', '초기화')}
        </button>
        <button onClick={task.dismiss}>{tr.cancel}</button>
        <button disabled={task.busy || !sources} onClick={() => output(true)}>
          PNG
        </button>
        <button
          disabled={task.busy || !sources}
          className="ch-primary"
          onClick={() => output(false)}
        >
          {edit ? l('Update group', '그룹 갱신') : l('Create group', '그룹 만들기')}
        </button>
      </footer>
    </Dialog>
  )
}
