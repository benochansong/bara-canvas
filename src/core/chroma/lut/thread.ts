import { Preview, type Request } from './preview'
import { eligible } from './gpu'
import { Compute } from './compute'
const engine = new Preview(),
  compute = new Compute()
let prior: ArrayBuffer | undefined
self.onmessage = async (e: MessageEvent<Request & { webgpu: boolean }>) => {
  const job = e.data,
    table = job.s.stack[0]!.table
  if (!table.data.byteLength && prior) table.data = prior
  prior = table.data
  if (job.webgpu && eligible(job.s)) {
    try {
      const data = await compute.run(job.image, job.s)
      self.postMessage({ data, engine: 'WebGPU', warn: false }, { transfer: [data.buffer] })
      return
    } catch {
      compute.dispose()
    }
  }
  const out = engine.run(job)
  self.postMessage(out, { transfer: [out.data.buffer] })
}
