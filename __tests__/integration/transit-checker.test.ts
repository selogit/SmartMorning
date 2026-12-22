import { createTransitChecker } from '../../src/transit/checker';
import { Trip } from '../../src/transit/types';

const ztm = (id: string, line: string): Trip => ({
  id,
  kind: 'ztm',
  stopId: '7001',
  stopNr: '01',
  stopName: 'Centrum',
  line,
  time: '07:30',
} as Trip);

const departuresBody = [{ values: [{ key: 'czas', value: '07:30:00' }, { key: 'kierunek', value: 'X' }, { key: 'brygada', value: '1' }] }];
const now = new Date(2026, 11, 8, 7, 0);

let calls: string[];
let departures: unknown;
const realFetch = global.fetch;

beforeEach(() => {
  calls = [];
  departures = departuresBody;
  global.fetch = (async (url: string, init: RequestInit) => {
    const action = url.split('/').pop()!;
    calls.push(`${action} ${init.body ?? ''}`);
    return { ok: true, status: 200, json: async () => (action.includes('lokalizacja') ? [] : departures) };
  }) as any;
});
afterEach(() => {
  global.fetch = realFetch;
});

const count = (part: string) => calls.filter(c => c.includes(part)).length;

describe('sprawdzanie dojazdu', () => {
  it('pozycje pojazdów pobiera raz na rodzaj, nie raz na linię', async () => {
    const checker = createTransitChecker(() => {});
    await checker.check({ trips: [ztm('a', '17'), ztm('b', '33'), ztm('c', '180'), ztm('d', '509')], ztmKey: 'k', force: false, now });
    expect(count('lokalizacja')).toBe(2);
  });

  it('pusty rozkład nie jest zapamiętywany', async () => {
    const checker = createTransitChecker(() => {});
    departures = [];
    await checker.check({ trips: [ztm('a', '17')], ztmKey: 'k', force: false, now });
    departures = departuresBody;
    await checker.check({ trips: [ztm('a', '17')], ztmKey: 'k', force: false, now });
    expect(count('odjazdy')).toBe(2);
    await checker.check({ trips: [ztm('a', '17')], ztmKey: 'k', force: false, now });
    expect(count('odjazdy')).toBe(2);
  });

  it('rozkład z pamięci zapisanej innego dnia jest pomijany', async () => {
    const checker = createTransitChecker(() => {});
    checker.restore({ date: '2026-12-07', trains: {}, ztm: { '7001-01-17': [{ time: '07:30:00', direction: '', brigade: '1' }] } }, now);
    await checker.check({ trips: [ztm('a', '17')], ztmKey: 'k', force: false, now });
    expect(count('odjazdy')).toBe(1);
  });

  it('bez klucza podpowiada, gdzie go dodać', async () => {
    const out = await createTransitChecker(() => {}).check({ trips: [ztm('a', '17')], force: false, now });
    expect(out.a.error).toContain('Dodaj klucz ZTM');
    expect(calls).toEqual([]);
  });
});
