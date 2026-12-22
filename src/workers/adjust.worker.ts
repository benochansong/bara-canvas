import { collect, histogram } from '../engines/adjust/histogram'
const state = histogram()
self.onmessage = ({
  data,
}: {
  data: { id: string; revision: number; bytes: Uint8ClampedArray; last: boolean }
}) => {
  collect(state, data.bytes)
  self.postMessage({ id: data.id, revision: data.revision, result: data.last ? state : undefined })
}
