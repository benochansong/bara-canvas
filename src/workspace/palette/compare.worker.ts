import { compare } from '../../core/chroma/palette/search'
self.onmessage = ({ data }) => {
  const scores = compare(data.colors, data.ref, data.metric, data.ground)
  self.postMessage(scores, { transfer: [scores.buffer] })
}
