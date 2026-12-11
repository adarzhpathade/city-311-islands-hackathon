import {useEffect} from "react";

export function Toast({message, onDone}: {message: string | null; onDone: () => void}) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onDone, 3200);
    return () => window.clearTimeout(timer);
  }, [message, onDone]);

  return (
    <div className="toast-pill" role="status" aria-live="polite" hidden={!message}>
      {message}
    </div>
  );
}
