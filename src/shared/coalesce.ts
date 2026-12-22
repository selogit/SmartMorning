export function coalesced(run: (force: boolean) => Promise<void>) {
  let running: Promise<void> | null = null;
  let queued: { force: boolean } | null = null;

  const drain = async (force: boolean) => {
    let next: { force: boolean } | null = { force };
    while (next) {
      queued = null;
      await run(next.force);
      next = queued;
    }
  };

  return (force = false): Promise<void> => {
    if (running) {
      queued = { force: force || !!(queued as { force: boolean } | null)?.force };
      return running;
    }
    running = drain(force).finally(() => {
      running = null;
      queued = null;
    });
    return running;
  };
}
