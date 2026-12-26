import { renderer } from './render'
import { schema, type Definition } from './model'
import type { Size } from '../../types/geometry'
let run: ReturnType<typeof renderer>
self.onmessage = ({
  data,
}: {
  data: { g?: Definition; size: Size; y: number; height: number; buffer?: ArrayBuffer; aa: boolean }
}) => {
  try {
    if (data.g) run = renderer(schema.parse(data.g), data.size, data.aa)
    const pixels = run(data.y, data.height, data.buffer)
    postMessage({ pixels }, { transfer: [pixels.buffer] })
  } catch (e) {
    postMessage({ error: e instanceof Error ? e.message.slice(0, 128) : 'worker' })
  }
}
