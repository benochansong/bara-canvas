import { tasks } from '../engines/channels/task'
self.onmessage = ({ data: { op, key, args } }) => {
  try {
    if (!Object.hasOwn(tasks, op)) throw Error('chError')
    const fn = tasks[op as keyof typeof tasks] as (...args: unknown[]) => unknown
    const result = fn(...args)
    const transfer = new Set<ArrayBuffer>()
    function collect(o: unknown) {
      if (ArrayBuffer.isView(o)) {
        if (o.buffer instanceof ArrayBuffer) transfer.add(o.buffer)
        return
      }
      if (o && typeof o === 'object') for (const v of Object.values(o)) collect(v)
    }
    collect(result)
    self.postMessage({ key, result }, { transfer: [...transfer] })
  } catch (e) {
    self.postMessage({ key, error: e instanceof Error ? e.message : 'chError' })
  }
}
