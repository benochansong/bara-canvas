import { useEffect, useRef } from 'react'
import { targets, type Links } from '../../core/chroma/harmony/recolor'
import { simulate, type Vision } from '../../core/chroma/harmony/analysis'
import { output } from '../../core/chroma/harmony/rules'
import { bytes, normalized } from '../../core/chroma/math'
import { hex } from '../../core/chroma/text'
import type { RasterDocument } from '../../core/document/model'
import { composite } from '../../engines/render/compositor'
import type { Tab } from '../../stores/workspace'
import { Options, useT } from '../chroma/controls'
import { type Edit } from './controls'
function Thumbnail({ doc, m }: { doc: RasterDocument; m: Vision }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const t = useT()
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const el = ref.current!,
        scale = Math.min(480 / doc.width, 280 / doc.height)
      el.width = Math.max(1, Math.round(doc.width * scale))
      el.height = Math.max(1, Math.round(doc.height * scale))
      const ctx = el.getContext('2d')!
      try {
        ctx.scale(scale, scale)
        composite(ctx, doc)
        if (m !== 'normal') {
          const pixels = ctx.getImageData(0, 0, el.width, el.height),
            d = pixels.data
          for (let i = 0; i < d.length; i += 4)
            d.set(bytes(simulate(normalized([d[i]!, d[i + 1]!, d[i + 2]!]), m)), i)
          ctx.putImageData(pixels, 0, 0)
        }
        el.title = ''
      } catch {
        el.width = 1
        el.title = t('Preview unavailable', '미리보기 불가')
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [doc, m, t])
  return <canvas ref={ref} />
}
export function Recolor({
  s,
  tab,
  draft,
  m,
  links,
  set,
  selection,
  mask,
}: Edit & {
  tab?: Tab
  draft?: RasterDocument
  m: Vision
  links: Links
  set: (l: Links) => void
  selection: boolean
  mask: (b: boolean) => void
}) {
  const t = useT()
  if (!tab) return <p>{t('Open a document first.', '문서를 먼저 여세요.')}</p>
  const list = targets(tab.doc, tab.selected)
  return (
    <>
      <h4>{t('Recolor selected layers', '선택한 레이어 색상 변경')}</h4>
      {list.map((x) => (
        <label key={x}>
          <i style={{ background: x }} />
          {x}
          <Options
            label={x}
            items={['', ...s.colors.map((c) => c.id)]}
            value={links[x] ?? ''}
            on={(id) => set({ ...links, [x]: id })}
            display={(id) => {
              const c = s.colors.find((c) => c.id === id)
              return c ? c.name + ' ' + hex(output(s, c)) : t('Keep', '유지')
            }}
          />
        </label>
      ))}
      {!list.length && (
        <small>
          {t(
            'No editable colors in the unlocked selection. Select a style or gradient map.',
            '잠금 해제된 편집 색상이 없습니다. 스타일 또는 그라디언트 맵을 선택하세요.',
          )}
        </small>
      )}
      <label>
        <input
          type="checkbox"
          checked={selection}
          disabled={!tab.doc.marquee?.active}
          onChange={() => mask(!selection)}
        />
        {t('Gradient Map on pixel selection', '픽셀 선택 영역에 그라디언트 맵')}
      </label>
      <small>
        {t(
          'Maps RGB only. Existing opacity is preserved.',
          'RGB만 변경하고 기존 불투명도를 유지합니다.',
        )}
      </small>
      <div className="hm-preview">
        <h4>{t('Before', '적용 전')}</h4>
        <Thumbnail doc={tab.doc} m="normal" />
        <h4>{t('After', '적용 후')}</h4>
        {draft ? (
          <Thumbnail doc={draft} m={m} />
        ) : (
          t('Protected selection or size limit', '잠긴 대상 또는 크기 제한')
        )}
      </div>
    </>
  )
}
