import { analyzer } from './engine'
import { locate, type Target } from './map'
import type { Source, Sample, Settings } from './settings'
export type Job = { id: string; source: Source; o: Settings; target?: Target }
let job: Job, engine: ReturnType<typeof analyzer>
self.onmessage = ({ data }: { data: Job | Sample | 'end' }) => {
  try {
    if (data === 'end') postMessage({ id: job.id, value: job.target ? null : engine.finish() })
    else if ('source' in data) {
      job = data
      if (!job.target) engine = analyzer(job.source, job.o)
      postMessage({ id: job.id })
    } else if (job.target) {
      const value = locate(data, job.source.width, job.o, job.target)
      postMessage({ id: job.id, value }, { transfer: [value.buffer] })
    } else {
      engine.consume(data)
      postMessage({ id: job.id })
    }
  } catch (e) {
    postMessage({ id: job?.id, error: e instanceof Error ? e.message : 'worker' })
  }
}
