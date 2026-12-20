interface Job {
  priority: number
  run: (timestamp: number) => void
}
export class RenderScheduler {
  private jobs = new Map<object, Job>()
  private frame?: number
  constructor(
    private request = (run: FrameRequestCallback) => requestAnimationFrame(run),
    private cancelFrame = (id: number) => cancelAnimationFrame(id),
  ) {}
  get pending() {
    return this.jobs.size
  }
  schedule(owner: object, priority: number, run: Job['run']) {
    this.jobs.set(owner, { priority, run })
    this.frame ??= this.request((time) => this.flush(time))
  }
  private flush(time: number) {
    this.frame = undefined
    const batch = [...this.jobs].sort((a, b) => b[1].priority - a[1].priority)
    for (const [owner, job] of batch) {
      if (this.jobs.get(owner) !== job) continue
      this.jobs.delete(owner)
      job.run(time)
    }
  }
  cancel(owner: object) {
    this.jobs.delete(owner)
    if (!this.jobs.size && this.frame !== undefined) {
      this.cancelFrame(this.frame)
      this.frame = undefined
    }
  }
  dispose() {
    this.jobs.clear()
    if (this.frame !== undefined) this.cancelFrame(this.frame)
    this.frame = undefined
  }
}
export const scheduler = new RenderScheduler()
