import { useRef, useState } from 'react'
import { Eye, EyeOff, SlidersHorizontal, GripVertical } from 'lucide-react'
import type { Layer } from '../../core/layer/model'
import type { Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { open, publish, useFilterUI, set, label, select, append } from './state'
import { editable } from '../../services/filters'
import {
  type Filter,
  type Stack,
  order,
  change,
  copyStack,
  duplicate,
  create,
  empty,
} from '../../engines/filters/model'
import { coverage } from '../../engines/clipboard/mask'
import { Controls } from './Controls'
import { Presets } from './Presets'
import type { MenuItem } from '../menus/MenuBar'
type Props = { tab: Tab; l: Layer }
export function filterMenu(tab?: Tab): MenuItem[] {
  const l = tab?.doc.layers.find((p) => p.id === tab.doc.activeLayerId)
  const disabled = !tab || !l || !editable(tab, l)
  const s = l?.filterStack,
    clip = useFilterUI.getState()
  return [
    {
      key: 'sfGallery',
      run: () => tab && open(tab),
      disabled,
      hint: l?.composition === 'passThrough' ? 'sfIsolate' : 'sfPick',
    },
    { key: 'gaussian', run: () => tab && open(tab, 'gaussianBlur'), disabled },
    { key: 'sfCopyStack', disabled: !s?.filters.length, run: () => set({ stack: s }) },
    {
      key: 'sfPasteStack',
      disabled: disabled || !clip.stack,
      run: () => tab && l && clip.stack && publish(tab, l, copyStack(clip.stack)),
    },
    {
      key: 'sfPaste',
      disabled: disabled || !clip.one,
      run: () =>
        tab &&
        l &&
        clip.one &&
        publish(tab, l, append(tab, l, s ?? empty(), [duplicate(clip.one)])),
    },
    { key: 'sfClear', disabled: disabled || !s, run: () => tab && l && publish(tab, l, empty()) },
  ]
}
function Thumb({ mask }: { mask?: Filter['mask'] }) {
  return mask ? (
    <canvas
      width={22}
      height={16}
      ref={(c) => {
        if (!c) return
        const ctx = c.getContext('2d')!,
          data = ctx.createImageData(22, 16),
          read = coverage(mask)
        for (let i = 0; i < 352; i++) {
          const a =
            255 *
            read(
              (((i % 22) + 0.5) * mask.width) / 22,
              ((Math.floor(i / 22) + 0.5) * mask.height) / 16,
            )
          data.data.set([a, a, a, 255], i * 4)
        }
        ctx.putImageData(data, 0, 0)
      }}
    />
  ) : null
}
export function FilterRows({ tab, l }: Props) {
  const s = l.filterStack!,
    t = useText(),
    [context, menu] = useState(''),
    one = useFilterUI((st) => st.one)
  const drag = useRef(-1)
  const send = (value: Stack) => {
    menu('')
    publish(tab, l, value)
  }
  const eye = (enabled: boolean, fn: () => void) => (
    <button title={enabled ? t.sfDisable : t.sfEnable} onClick={fn}>
      {enabled ? <Eye size={13} /> : <EyeOff size={13} />}
    </button>
  )
  return (
    <div className="sf sf-list">
      <div className="sf-row">
        {eye(s.enabled, () => send({ ...s, enabled: !s.enabled, revision: s.revision + 1 }))}
        <button onClick={() => open(tab)}>
          {t.sfStack} · {s.filters.length}
        </button>
        <button title={t.sfStackMask} onClick={() => open(tab, undefined, 'stack', true)}>
          {s.mask ? <Thumb mask={s.mask} /> : s.vector ? '◇' : '+ ◇'}
        </button>
      </div>
      {!!s.unavailable?.length && <p>{t.sfUnavailable}</p>}
      {s.filters.map((f, i) => {
        const edit = () => open(tab, undefined, f.id)
        const remove = () => send({ ...s, filters: s.filters.filter((v) => v !== f) })
        return (
          <div key={f.id}>
            <div
              className="sf-row sf-item"
              draggable
              onDragStart={(e) => {
                e.stopPropagation()
                drag.current = i
                e.dataTransfer.effectAllowed = 'copyMove'
                e.dataTransfer.setData('text/plain', f.id)
              }}
              onDragEnd={() => (drag.current = -1)}
              onDragOver={(e) => {
                if (drag.current >= 0) {
                  e.preventDefault()
                  e.stopPropagation()
                  e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move'
                }
              }}
              onDrop={(e) => {
                e.stopPropagation()
                e.preventDefault()
                if (drag.current >= 0) send(order(s, drag.current, i, e.altKey))
                drag.current = -1
              }}
              onContextMenu={(e) => {
                e.stopPropagation()
                e.preventDefault()
                menu(context === f.id ? '' : f.id)
              }}
            >
              <GripVertical size={12} />
              {eye(f.enabled, () => send(change(s, i, { enabled: !f.enabled })))}
              <button
                className="sf-name"
                title={label(f.parameters.type)}
                onClick={() => menu(f.id === context ? '' : f.id)}
                onDoubleClick={edit}
              >
                {label(f.parameters.type)}
              </button>
              {f.mask && (
                <button title={t.sfmask} onClick={() => open(tab, undefined, f.id, true)}>
                  <Thumb mask={f.mask} />
                </button>
              )}
              <button title={t.sfBlend} onClick={() => select(tab, f.id)}>
                <SlidersHorizontal size={13} />
              </button>
            </div>
            {context === f.id && (
              <div className="sf-grid">
                <button onClick={edit}>{t.sfEdit}</button>
                <button onClick={() => send(change(s, i, { enabled: !f.enabled }))}>
                  {f.enabled ? t.sfDisable : t.sfEnable}
                </button>
                <button onClick={() => select(tab, f.id)}>{t.sfBlend}</button>
                <button onClick={() => open(tab, undefined, f.id, true)}>{t.sfMaskEdit}</button>
                <button onClick={() => send(order(s, i, i + 1, true))}>{t.sfDuplicate}</button>
                <button
                  onClick={() => {
                    set({ one: f })
                    menu('')
                  }}
                >
                  {t.sfCopy}
                </button>
                <button
                  disabled={!one}
                  onClick={() => one && send(append(tab, l, s, [duplicate(one)]))}
                >
                  {t.sfPaste}
                </button>
                <button
                  onClick={() =>
                    send(
                      change(s, i, {
                        parameters: create(f.parameters.type).parameters,
                        opacity: 100,
                        blendMode: 'normal',
                      }),
                    )
                  }
                >
                  {t.sfReset}
                </button>
                <button onClick={() => select(tab, f.id)}>{t.ajSave}</button>
                <button onClick={remove}>{t.sfDelete}</button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
export function FilterProperties({ tab, l }: Props) {
  const id = useFilterUI((s) => s.selected),
    t = useText(),
    s = l.filterStack
  const i = s?.filters.findIndex((f) => f.id === id) ?? -1,
    f = s?.filters[i]
  const [draft, show] = useState<{ source: Filter; current: Filter }>()
  const latest = useRef<Filter | undefined>(undefined)
  if (!s || !f) return null
  function finish() {
    const value = latest.current
    latest.current = undefined
    if (!value || !f || !s) return
    show(undefined)
    if (JSON.stringify({ ...value, revision: f.revision }) !== JSON.stringify(f))
      publish(tab, l, change(s, i, value))
  }
  return (
    <div
      className="sf sf-props"
      onKeyDownCapture={(e) => {
        if (e.key === 'Escape') {
          latest.current = undefined
          show(undefined)
          ;(e.target as HTMLElement).blur()
        }
      }}
    >
      <Controls
        key={id}
        filter={draft?.source === f ? draft.current : f}
        update={(current, now) => {
          show({ source: f, current })
          latest.current = current
          if (now) finish()
        }}
        finish={finish}
      />
      <div className="sf-grid">
        <button onClick={() => open(tab, undefined, id)}>{t.sfGallery}</button>
        <button
          onClick={() =>
            publish(
              tab,
              l,
              change(s, i, {
                parameters: create(f.parameters.type).parameters,
                opacity: 100,
                blendMode: 'normal',
              }),
            )
          }
        >
          {t.sfReset}
        </button>
        <button onClick={() => open(tab, undefined, id, true)}>{t.sfMaskEdit}</button>
        <button onClick={() => set({ selected: undefined })}>{t.close}</button>
      </div>
      <Presets
        filters={s.filters}
        at={i}
        add={(items) => publish(tab, l, append(tab, l, s, items))}
      />
    </div>
  )
}
