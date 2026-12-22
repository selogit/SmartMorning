import { nextTickDelay } from '../../src/routine/timer';

describe('nextTickDelay', () => {
  it('trafia tuż po zmianie wyświetlanej sekundy', () => {
    expect(nextTickDelay(10_000, 8_300)).toBe(705);
    expect(nextTickDelay(10_000, 9_000)).toBe(1005);
  });
  it('po czasie dalej odlicza co sekundę', () => {
    expect(nextTickDelay(10_000, 10_005)).toBe(1000);
    expect(nextTickDelay(10_000, 12_400)).toBe(605);
  });
});
