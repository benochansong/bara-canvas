import { compute, type Job } from '../engines/vector/jobs'
self.onmessage = ({ data }: MessageEvent<{ job: Job; token: string }>) => {
  const { job, token } = data
  try {
    self.postMessage({ token, result: compute(job) })
  } catch (e) {
    self.postMessage({ token, failure: e instanceof Error ? e.message : 'vxFailed' })
  }
}
