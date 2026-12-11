// Main-thread side of the load: starts the worker and falls back to running the same
// pipeline on the main thread if the worker cannot start (or dies before it reports).
import {runLoad, type LoadEvent} from "./loadRun";

export type CancelLoad = () => void;

export function startLoad(file: File, name: string, onEvent: (event: LoadEvent) => void, options: {rulesOnly?: boolean} = {}): CancelLoad {
  let active = true;
  let worker: Worker | null = null;
  let reported = false;

  const emit = (event: LoadEvent) => {
    if (active) onEvent(event);
  };
  const runHere = () => {
    worker?.terminate();
    worker = null;
    void runLoad(file, name, emit, {rulesOnly: options.rulesOnly === true});
  };

  try {
    worker = new Worker(new URL("./load.worker.ts", import.meta.url), {type: "module"});
  } catch {
    worker = null;
  }
  if (!worker) {
    queueMicrotask(runHere);
    return () => {
      active = false;
    };
  }

  worker.onmessage = (event: MessageEvent<LoadEvent>) => {
    reported = true;
    emit(event.data);
    if (event.data.type === "done" || event.data.type === "error") {
      worker?.terminate();
      worker = null;
    }
  };
  worker.onerror = () => {
    if (!reported) {
      runHere();
      return;
    }
    worker?.terminate();
    worker = null;
    emit({type: "error", problem: {code: "other", message: "The file could not be read in the background."}});
  };
  worker.postMessage({file, name, rulesOnly: options.rulesOnly === true});

  return () => {
    active = false;
    worker?.terminate();
    worker = null;
  };
}
