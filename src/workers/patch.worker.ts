import type { Reply, Task } from '../engines/patch/model'
import { execute } from '../engines/patch/engine'
self.onmessage = ({ data: { input, taskId, revision } }: MessageEvent<Task>) => {
  const send = (msg: Partial<Reply>) => self.postMessage({ taskId, revision, ...msg })
  void execute(input, (progress) => send({ progress }))
    .then((result) => send({ result }))
    .catch((e) => send({ error: e instanceof Error ? e.message : 'hlFailed' }))
}
