import { debounced } from '../../src/shared/debounce';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('debounced', () => {
  it('seria wywołań kończy się jednym, z ostatnią wartością', () => {
    const seen: string[] = [];
    const save = debounced((v: string) => seen.push(v), 400);
    save.call('a');
    jest.advanceTimersByTime(300);
    save.call('ab');
    jest.advanceTimersByTime(399);
    expect(seen).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(seen).toEqual(['ab']);
  });

  it('flush wykonuje oczekujące wywołanie od razu i tylko raz', () => {
    const seen: string[] = [];
    const save = debounced((v: string) => seen.push(v), 400);
    save.call('a');
    save.flush();
    save.flush();
    jest.advanceTimersByTime(1000);
    expect(seen).toEqual(['a']);
  });

  it('cancel porzuca oczekujące wywołanie', () => {
    const seen: string[] = [];
    const save = debounced((v: string) => seen.push(v), 400);
    save.call('a');
    save.cancel();
    save.flush();
    jest.advanceTimersByTime(1000);
    expect(seen).toEqual([]);
  });
});
