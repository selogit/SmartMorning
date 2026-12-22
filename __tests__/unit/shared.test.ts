import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDaysKey, dayKey, pad } from '../../src/shared/dates';
import { request } from '../../src/shared/http';
import { createStore, onStoreProblem } from '../../src/shared/store';

const storage = AsyncStorage as any;
const isList = (v: unknown): v is string[] => Array.isArray(v);

let warn: jest.SpyInstance;
beforeEach(() => {
  storage.__reset();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('daty', () => {
  it('klucz dnia jest liczony w czasie lokalnym', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(pad(7)).toBe('07');
  });

  it('dodawanie dni przechodzi przez koniec roku', () => {
    expect(addDaysKey(1, new Date(2026, 11, 31, 12))).toBe('2027-01-01');
    expect(addDaysKey(-1, new Date(2026, 0, 1, 12))).toBe('2025-12-31');
  });
});

describe('zapis i odczyt danych', () => {
  it('zapisane dane wracają, brak danych to null', async () => {
    const store = createStore<string[]>('x', 'test', isList);
    expect(await store.load()).toBeNull();
    await store.save(['a']);
    expect(await store.load()).toEqual(['a']);
  });

  it('po nieudanym odczycie zapis nie nadpisuje danych', async () => {
    await storage.setItem('x', '["ważne"]');
    const read = jest.spyOn(storage, 'getItem').mockRejectedValue(new Error('dysk'));
    const store = createStore<string[]>('x', 'test', isList);
    await expect(store.load()).rejects.toThrow('dysk');
    expect(await store.save([])).toBe(false);
    read.mockRestore();
    expect(await storage.getItem('x')).toBe('["ważne"]');
  });

  it('ponowny udany odczyt znów pozwala zapisywać', async () => {
    await storage.setItem('x', '["ważne"]');
    const read = jest.spyOn(storage, 'getItem').mockRejectedValue(new Error('dysk'));
    const store = createStore<string[]>('x', 'test', isList);
    await store.load().catch(() => {});
    read.mockRestore();
    expect(await store.load()).toEqual(['ważne']);
    expect(await store.save(['b'])).toBe(true);
  });

  it('nieudany odczyt po wcześniejszym udanym nie wstrzymuje zapisu', async () => {
    const store = createStore<string[]>('x', 'test', isList);
    await store.load();
    const read = jest.spyOn(storage, 'getItem').mockRejectedValue(new Error('dysk'));
    await store.loadOrNull();
    read.mockRestore();
    expect(await store.save(['a'])).toBe(true);
  });

  it('nieczytelne dane trafiają do kopii, zanim cokolwiek je nadpisze', async () => {
    await storage.setItem('x', '["ucięte');
    const store = createStore<string[]>('x', 'test', isList);
    expect(await store.load()).toBeNull();
    await store.save(['nowe']);
    expect(await storage.getItem('x-backup')).toBe('["ucięte');
    expect(await storage.getItem('x')).toBe('["nowe"]');
  });

  it('dane o złym kształcie są traktowane jak nieczytelne', async () => {
    await storage.setItem('x', '{"a":1}');
    expect(await createStore<string[]>('x', 'test', isList).load()).toBeNull();
    expect(await storage.getItem('x-backup')).toBe('{"a":1}');
  });

  it('gdy nie da się zrobić kopii, zapis jest wstrzymany', async () => {
    await storage.setItem('x', 'zepsute');
    const write = jest.spyOn(storage, 'setItem').mockRejectedValue(new Error('pełny dysk'));
    const store = createStore<string[]>('x', 'test', isList);
    await expect(store.load()).rejects.toThrow('pełny dysk');
    write.mockRestore();
    expect(await store.save([])).toBe(false);
    expect(await storage.getItem('x')).toBe('zepsute');
  });

  it('zgłasza problem z odczytem z nazwą danych', async () => {
    const seen: string[] = [];
    const off = onStoreProblem(p => seen.push(`${p.label}:${p.kind}`));
    jest.spyOn(storage, 'getItem').mockRejectedValue(new Error('dysk'));
    await createStore('x', 'notatki').load().catch(() => {});
    off();
    expect(seen).toEqual(['notatki:unavailable']);
  });

  it('nieudany zapis nie rzuca wyjątku', async () => {
    jest.spyOn(storage, 'setItem').mockRejectedValue(new Error('pełny dysk'));
    expect(await createStore('x', 'test').save([])).toBe(false);
    expect(warn).toHaveBeenCalled();
  });
});

describe('zapytania sieciowe', () => {
  const hanging = ((_url: string, init: RequestInit) =>
    new Promise((_, reject) => {
      init.signal!.addEventListener('abort', () => reject(Object.assign(new Error('x'), { name: 'AbortError' })));
    })) as unknown as typeof fetch;

  it('po przekroczeniu czasu rzuca podany błąd', async () => {
    const run = request('u', { timeoutMs: 5, onTimeout: () => new Error('nie odpowiada'), fetchImpl: hanging }, async r => r);
    await expect(run).rejects.toThrow('nie odpowiada');
  });

  it('limit czasu obejmuje też czytanie treści', async () => {
    const slowBody = (async (_u: string, init: RequestInit) => ({ text: () => (hanging as any)('', init) })) as any;
    const run = request('u', { timeoutMs: 5, onTimeout: () => new Error('nie odpowiada'), fetchImpl: slowBody }, r => r.text());
    await expect(run).rejects.toThrow('nie odpowiada');
  });

  it('przekazuje opcje i zwraca przeczytaną treść', async () => {
    const calls: any[] = [];
    const ok = (async (u: string, init: RequestInit) => {
      calls.push([u, init.method]);
      return { text: async () => 'treść' };
    }) as any;
    const out = await request('u', { timeoutMs: 1000, onTimeout: () => new Error('t'), fetchImpl: ok, method: 'POST' }, r => r.text());
    expect(out).toBe('treść');
    expect(calls).toEqual([['u', 'POST']]);
  });

  it('inne błędy przechodzą bez zmian', async () => {
    const broken = (async () => {
      throw new TypeError('Network request failed');
    }) as any;
    await expect(request('u', { timeoutMs: 1000, onTimeout: () => new Error('t'), fetchImpl: broken }, async r => r)).rejects.toThrow('Network request failed');
  });
});
