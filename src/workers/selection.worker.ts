import { processSelection, type Job } from '../engines/selection/job'
self.onmessage = (e: MessageEvent<Job>) => {
  try {
    const result = processSelection(e.data)
    self.postMessage(result, {
      transfer: [
        ...new Set(
          Object.values(result.tiles).flatMap((t) =>
            typeof t === 'number' ? [] : [t.buffer as ArrayBuffer],
          ),
        ),
      ],
    })
  } catch {
    self.postMessage(null)
  }
}
