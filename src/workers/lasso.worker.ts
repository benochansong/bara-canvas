import { solve, type Job } from '../engines/lasso/raster'
self.onmessage = ({ data }: { data: { id: number; job: Job } }) => {
  try {
    self.postMessage({ id: data.id, result: solve(data.job) })
  } catch (e) {
    self.postMessage({ id: data.id, error: e instanceof Error ? e.message : 'lpInvalid' })
  }
}
