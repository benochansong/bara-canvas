import { analyze, type Ticket } from './analysis'
self.onmessage = ({ data }: { data: { ticket: Ticket; pixels: Uint8ClampedArray } }) => {
  const pixels = analyze(data.ticket, data.pixels)
  self.postMessage({ ticket: data.ticket, pixels }, { transfer: [pixels.buffer] })
}
