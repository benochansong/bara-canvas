import { runRegion, type Work, type Reply } from '../engines/healing/engine'
self.onmessage = ({ data: { ticket, region } }: MessageEvent<Work>) => {
  const taskId = ticket.taskId
  const send = (v: Reply) => self.postMessage(v)
  void runRegion(region, (stage) => send({ taskId, stage }), new AbortController().signal, true)
    .then((result) => send({ taskId, result }))
    .catch((e) => send({ taskId, error: e instanceof Error ? e.message : 'hlFailed' }))
}
