import { Engine } from '../engines/magnetic/engine'
import type { In, Out } from '../engines/magnetic/client'
import type { Pixels } from '../engines/magnetic/edges'
const engine = new Engine()
let accept: ((v: Pixels) => void) | undefined,
  current = 0
function send(message: Out) {
  const pixels = message.result?.frame?.pixels
  self.postMessage(message, { transfer: pixels ? [pixels.buffer] : [] })
}
self.onmessage = async ({ data }: MessageEvent<In>) => {
  const { id, job, pixels } = data
  if (pixels && id === current) {
    accept?.(pixels)
    accept = undefined
  }
  if (!job) return
  current = id
  try {
    const result = await engine.run(
      job,
      (box, scale) =>
        new Promise((resolve) => {
          accept = resolve
          send({ id, ask: { box, scale } })
        }),
      new AbortController().signal,
    )
    send({ id, result })
  } catch {
    send({ id, error: true })
  }
}
