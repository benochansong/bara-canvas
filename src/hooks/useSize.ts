import { useLayoutEffect, useState, type RefObject } from 'react'
export function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0, dpr: 1 })
  useLayoutEffect(() => {
    const node = ref.current!
    let media: MediaQueryList
    function measure() {
      const dpr = window.devicePixelRatio || 1
      media?.removeEventListener('change', measure)
      media = matchMedia('(resolution: ' + dpr + 'dppx)')
      media.addEventListener('change', measure)
      const width = node.clientWidth,
        height = node.clientHeight
      setSize((old) =>
        old.width === width && old.height === height && old.dpr === dpr
          ? old
          : { width, height, dpr },
      )
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    measure()
    return () => {
      observer.disconnect()
      media.removeEventListener('change', measure)
    }
  }, [ref])
  return size
}
