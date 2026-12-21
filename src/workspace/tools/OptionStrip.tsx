import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useText } from '../../i18n'

export function OptionStrip({ children }: { children: ReactNode }) {
  const t = useText(),
    ref = useRef<HTMLDivElement>(null)
  const [edges, set] = useState(0)
  useLayoutEffect(() => {
    const box = ref.current!
    const measure = () =>
      set(
        (box.scrollLeft > 1 ? 1 : 0) |
          (box.scrollLeft + box.clientWidth < box.scrollWidth - 1 ? 2 : 0),
      )
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    for (const child of box.children) observer.observe(child)
    box.addEventListener('scroll', measure)
    measure()
    return () => {
      observer.disconnect()
      box.removeEventListener('scroll', measure)
    }
  }, [children])
  const scroll = (direction: number) => {
    const box = ref.current!
    box.scrollBy({ left: direction * Math.max(100, box.clientWidth * 0.65) })
  }
  return (
    <>
      {edges !== 0 && (
        <button
          type="button"
          title={t.optionsLeft}
          aria-label={t.optionsLeft}
          disabled={!(edges & 1)}
          onClick={() => scroll(-1)}
        >
          <ChevronLeft size={15} />
        </button>
      )}
      <div className="cl-scroll" ref={ref}>
        {children}
      </div>
      {edges !== 0 && (
        <button
          type="button"
          title={t.optionsRight}
          aria-label={t.optionsRight}
          disabled={!(edges & 2)}
          onClick={() => scroll(1)}
        >
          <ChevronRight size={15} />
        </button>
      )}
    </>
  )
}
