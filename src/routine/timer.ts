const AFTER_SECOND_MS = 5;

export const nextTickDelay = (target: number, now: number) => {
  const rest = (((target - now) % 1000) + 1000) % 1000;
  return (rest || 1000) + AFTER_SECOND_MS;
};
