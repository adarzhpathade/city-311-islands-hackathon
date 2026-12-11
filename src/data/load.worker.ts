// Dedicated worker for parsing and analysing a user-chosen CSV off the main thread.
import {runLoad, type LoadEvent} from "./loadRun";

interface StartMessage {
  file: File;
  name: string;
  rulesOnly?: boolean;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<StartMessage>) => void) | null;
  postMessage: (message: LoadEvent) => void;
};

scope.onmessage = event => {
  void runLoad(event.data.file, event.data.name, message => scope.postMessage(message), {rulesOnly: event.data.rulesOnly === true});
};
