export function workerTask<T>(
  worker: Worker,
  job: unknown,
  signal: AbortSignal,
  transfer: Transferable[] = [],
) {
  return new Promise<T>((resolve, reject) => {
    function cleanup() {
      worker.terminate()
      signal.removeEventListener('abort', abort)
    }
    function abort() {
      cleanup()
      reject(signal.reason)
    }
    if (signal.aborted) {
      abort()
      return
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.onmessage = (e) => {
      cleanup()
      resolve(e.data)
    }
    worker.onerror = worker.onmessageerror = () => {
      cleanup()
      reject(new Error('workerError'))
    }
    try {
      worker.postMessage(job, transfer)
    } catch (error) {
      cleanup()
      reject(error)
    }
  })
}
