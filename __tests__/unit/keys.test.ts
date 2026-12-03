/** Testy jednostkowe: klucze API — migracja z AsyncStorage do SecureStore, zapis, maskowanie. */
import {
  KeyStore,
  MIGRATED_FLAG,
  cleanKey,
  extractLegacyKeys,
  loadKeys,
  maskKey,
  migrateLegacyKeys,
  saveKey,
  secureName,
  ztmLooksOld,
} from '../../src/settings/keys';

function memoryStore(initial: Record<string, string> = {}): KeyStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: async n => data.get(n) ?? null,
    set: async (n, v) => {
      data.set(n, v);
    },
    remove: async n => {
      data.delete(n);
    },
  };
}

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      data.set(k, v);
    },
  };
}

describe('nazwy i pomocnicze', () => {
  test('nazwa wpisu SecureStore zawiera tylko dozwolone znaki', () => {
    for (const id of ['gemini', 'plk', 'ztm', 'openMeteo'] as const) {
      expect(secureName(id)).toMatch(/^[A-Za-z0-9._-]+$/);
    }
  });

  test('cleanKey przycina i zamienia pusty tekst na brak', () => {
    expect(cleanKey('  abc ')).toBe('abc');
    expect(cleanKey('   ')).toBeUndefined();
    expect(cleanKey(null)).toBeUndefined();
  });

  test('maskKey nie ujawnia klucza', () => {
    expect(maskKey('AIzaSyD-1234567890abcdef')).toBe('AIza…cdef');
    expect(maskKey('krótki')).toBe('••••');
  });

  test('rozpoznaje klucz ZTM ze starego portalu', () => {
    expect(ztmLooksOld('1234-abcd')).toBe(true);
    expect(ztmLooksOld('eyJhbGciOi')).toBe(false);
    expect(ztmLooksOld('')).toBe(false);
  });
});

describe('extractLegacyKeys', () => {
  test('wyciąga klucze i zwraca zapisy bez nich', () => {
    const transit = JSON.stringify({ plkKey: ' plk-1 ', ztmKey: 'eyJ.z', trips: [{ id: 'a' }] });
    const weather = JSON.stringify({ apiKey: 'om-1', place: { name: 'Warszawa' }, forecast: null, fetchedAt: null });
    const r = extractLegacyKeys(transit, weather);
    expect(r.keys).toEqual({ plk: 'plk-1', ztm: 'eyJ.z', openMeteo: 'om-1' });
    expect(JSON.parse(r.transit!)).toEqual({ trips: [{ id: 'a' }] });
    expect(JSON.parse(r.weather!)).toEqual({ place: { name: 'Warszawa' }, forecast: null, fetchedAt: null });
  });

  test('bez kluczy niczego nie przepisuje', () => {
    const r = extractLegacyKeys(JSON.stringify({ trips: [] }), null);
    expect(r).toEqual({ keys: {}, transit: null, weather: null });
  });

  test('uszkodzony JSON nie wywraca migracji', () => {
    expect(extractLegacyKeys('{nie-json', '[]')).toEqual({ keys: {}, transit: null, weather: null });
  });

  test('puste pola kluczy są usuwane, ale nie przenoszone', () => {
    const r = extractLegacyKeys(JSON.stringify({ plkKey: '', trips: [] }), null);
    expect(r.keys).toEqual({});
    expect(JSON.parse(r.transit!)).toEqual({ trips: [] });
  });
});

describe('migrateLegacyKeys', () => {
  test('przenosi klucze do SecureStore, czyści stare zapisy i ustawia znacznik', async () => {
    const store = memoryStore();
    const storage = memoryStorage({
      transit: JSON.stringify({ plkKey: 'plk-1', ztmKey: 'eyJ.z', trips: [] }),
      weather: JSON.stringify({ apiKey: 'om-1', place: null, forecast: null, fetchedAt: null }),
    });
    const moved = await migrateLegacyKeys(store, storage);
    expect(moved).toEqual({ plk: 'plk-1', ztm: 'eyJ.z', openMeteo: 'om-1' });
    expect(await loadKeys(store)).toEqual({ plk: 'plk-1', ztm: 'eyJ.z', openMeteo: 'om-1' });
    expect(storage.data.get('transit')).not.toContain('plk-1');
    expect(storage.data.get('weather')).not.toContain('om-1');
    expect(storage.data.get(MIGRATED_FLAG)).toBe('1');
  });

  test('nie nadpisuje klucza już zapisanego w SecureStore', async () => {
    const store = memoryStore({ [secureName('plk')]: 'nowy' });
    const storage = memoryStorage({ transit: JSON.stringify({ plkKey: 'stary', trips: [] }) });
    await migrateLegacyKeys(store, storage);
    expect(store.data.get(secureName('plk'))).toBe('nowy');
    expect(storage.data.get('transit')).not.toContain('stary');
  });

  test('po migracji drugi raz nic nie robi', async () => {
    const store = memoryStore();
    const storage = memoryStorage({ [MIGRATED_FLAG]: '1', transit: JSON.stringify({ plkKey: 'x', trips: [] }) });
    expect(await migrateLegacyKeys(store, storage)).toEqual({});
    expect(store.data.size).toBe(0);
  });

  test('błąd SecureStore przerywa migrację, zanim stare klucze zostaną usunięte', async () => {
    const store = memoryStore();
    store.set = async () => {
      throw new Error('Keystore niedostępny');
    };
    const storage = memoryStorage({ transit: JSON.stringify({ plkKey: 'plk-1', trips: [] }) });
    await expect(migrateLegacyKeys(store, storage)).rejects.toThrow('Keystore');
    expect(storage.data.get('transit')).toContain('plk-1');
    expect(storage.data.get(MIGRATED_FLAG)).toBeUndefined();
  });
});

describe('saveKey / loadKeys', () => {
  test('zapis przycina, pusta wartość usuwa', async () => {
    const store = memoryStore();
    expect(await saveKey(store, 'gemini', '  AIza123  ')).toBe('AIza123');
    expect(await loadKeys(store)).toEqual({ gemini: 'AIza123' });
    expect(await saveKey(store, 'gemini', '')).toBeUndefined();
    expect(await loadKeys(store)).toEqual({});
  });
});
