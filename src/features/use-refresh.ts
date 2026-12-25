import { useEffect, useMemo } from "react";

// A polling tick or a burst of broadcasts during a read needs just one trailing
// read. Let the first result render even when requests take longer than a tick.
type Read = (current: () => boolean) => Promise<void>;
function createRefresh(read: Read) {
  let generation = 0;
  let running: Promise<void> | undefined;
  let queued: Promise<void> | undefined;

  function invalidate() {
    generation++;
    running = queued = undefined;
  }

  function refresh(): Promise<void> {
    const id = generation;
    const current = () => id === generation;
    if (running) {
      queued ??= running.then(() => {
        if (!current()) return;
        queued = undefined;
        return refresh();
      });
      return queued;
    }
    running = read(current).finally(() => {
      if (current()) running = undefined;
    });
    return running;
  }
  return { refresh, invalidate };
}
export function useRefresh(read: Read) {
  const controls = useMemo(() => createRefresh(read), [read]);
  useEffect(() => controls.invalidate, [controls]);
  return controls;
}
