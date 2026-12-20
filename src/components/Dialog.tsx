import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useText } from '../i18n'
export function Dialog({
  title,
  className,
  children,
  dismiss,
}: {
  className?: string
  title: string
  children: ReactNode
  dismiss?: () => void
}) {
  const t = useText()
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className={className}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        dismiss?.()
      }}
    >
      <header>
        <h2>{title}</h2>
        {dismiss && (
          <button aria-label={t.close} onClick={dismiss}>
            <X />
          </button>
        )}
      </header>
      {children}
    </dialog>
  )
}
