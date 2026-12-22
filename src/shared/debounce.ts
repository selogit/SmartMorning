export function debounced<A extends unknown[]>(fn: (...args: A) => void, delayMs: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let waiting: A | null = null;

  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    waiting = null;
  };

  const flush = () => {
    const args = waiting;
    cancel();
    if (args) fn(...args);
  };

  const call = (...args: A) => {
    cancel();
    waiting = args;
    timer = setTimeout(flush, delayMs);
  };

  return { call, flush, cancel };
}
