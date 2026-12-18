import { type Job, Locked, type Output, type Reply } from "./types";

/** One worker per job: terminating it cancels the job and gives all of its WASM memory back. */
export function runJob(
  job: Job,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
): Promise<Output[]> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const finish = () => {
      worker.terminate();
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      finish();
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort);
    worker.onerror = () => {
      finish();
      reject(
        new Error(
          "The PDF engine stopped unexpectedly. The file may be too large for this device.",
        ),
      );
    };
    worker.onmessage = (e: MessageEvent<Reply>) => {
      if (e.data.type === "progress") return onProgress(e.data.done, e.data.total);
      finish();
      if (e.data.type === "done") resolve(e.data.outputs);
      else
        reject(
          e.data.locked === undefined
            ? new Error(e.data.message)
            : new Locked(e.data.message, e.data.locked),
        );
    };
    worker.postMessage(job);
  });
}
