export function Wordmark({ compact = false }: { compact?: boolean }) {
  return <span className="wordmark">{compact && <b aria-hidden="true">B</b>}BARA CANVAS</span>
}
