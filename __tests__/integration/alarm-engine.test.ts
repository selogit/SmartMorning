import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Alarm } from '../../src/alarm/types';

const triggers = new Map<string, { timestamp: number; alarmId: string }>();
const displayed = new Map<string, string>();

jest.mock(
  '@notifee/react-native',
  () => ({
    __esModule: true,
    default: {
      createChannel: async ({ id }: { id: string }) => id,
      createTriggerNotification: async (n: any, t: any) => {
        triggers.set(n.id, { timestamp: t.timestamp, alarmId: n.data.alarmId });
        return n.id;
      },
      displayNotification: async (n: any) => {
        displayed.set(n.id, n.data.alarmId);
        return n.id;
      },
      getTriggerNotificationIds: async () => [...triggers.keys()],
      getTriggerNotifications: async () =>
        [...triggers].map(([id, t]) => ({ notification: { id, data: { alarmId: t.alarmId } }, trigger: { type: 0, timestamp: t.timestamp } })),
      getDisplayedNotifications: async () => [...displayed].map(([id, alarmId]) => ({ id, notification: { id, data: { alarmId } } })),
      cancelNotification: async (id: string) => {
        triggers.delete(id);
        displayed.delete(id);
      },
      cancelTriggerNotification: async (id: string) => {
        triggers.delete(id);
      },
      cancelDisplayedNotification: async (id: string) => {
        displayed.delete(id);
      },
    },
    TriggerType: { TIMESTAMP: 0 },
    AndroidImportance: { HIGH: 4 },
    AndroidVisibility: { PUBLIC: 1 },
    AndroidCategory: { ALARM: 'alarm' },
  }),
  { virtual: true }
);
jest.mock('../../modules/alarm-channel', () => ({ createAlarmChannel: () => true, createSilentChannel: () => true }));

import { createAlarmEngine, SNOOZE_MINUTES } from '../../src/alarm/engine';
import { nextSlotId, snoozeId, STORAGE_KEY } from '../../src/alarm/schedule';

const storage = AsyncStorage as any;
const at = (day: number, h: number, m = 0, s = 0) => new Date(2026, 11, day, h, m, s).getTime();

const once: Alarm = { id: 'raz', time: '07:00', label: 'Raz', enabled: true, days: [] };
const daily: Alarm = { id: 'co', time: '07:00', label: 'Codziennie', enabled: true };
const second: Alarm = { id: 'drugi', time: '07:01', label: 'Drugi', enabled: true };

let sound: string[];
let screen: boolean[];
let finished: string[][];

const make = () =>
  createAlarmEngine({
    startSound: () => {
      sound.push('start');
      return true;
    },
    stopSound: () => {
      sound.push('stop');
    },
    showOverLockScreen: on => {
      screen.push(on);
    },
    onFinished: ids => {
      finished.push(ids);
    },
    onScheduleError: () => {},
  });

const started = async (alarms: Alarm[]) => {
  await storage.setItem(STORAGE_KEY, JSON.stringify(alarms));
  const engine = make();
  await engine.load();
  await engine.sync();
  return engine;
};

const fire = async (engine: ReturnType<typeof make>, id: string) => {
  const trigger = triggers.get(id)!;
  triggers.delete(id);
  jest.setSystemTime(trigger.timestamp + 1000);
  displayed.set(id, trigger.alarmId);
  await engine.delivered(trigger.alarmId, id);
};

const saved = async (): Promise<Alarm[]> => JSON.parse(await storage.getItem(STORAGE_KEY));
const ringingIds = (engine: ReturnType<typeof make>) => engine.getState().ringing.map(a => a.id);

beforeEach(() => {
  storage.__reset();
  triggers.clear();
  displayed.clear();
  sound = [];
  screen = [];
  finished = [];
  jest.useFakeTimers({ now: at(8, 6), doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('alarm jednorazowy', () => {
  it('ponowne uruchomienie w trakcie drzemki nie planuje dzwonienia na jutro', async () => {
    const engine = await started([once]);
    await fire(engine, once.id);
    await engine.snooze();
    const again = make();
    await again.load();
    await again.sync();
    expect([...triggers.keys()]).toEqual([snoozeId(once.id)]);
    expect(triggers.get(snoozeId(once.id))!.timestamp).toBe(at(8, 7, 0, 1) + SNOOZE_MINUTES * 60000);
  });

  it('po wyłączeniu nie zostaje żadne zaplanowane dzwonienie', async () => {
    const engine = await started([once]);
    await fire(engine, once.id);
    triggers.set(nextSlotId(once.id), { timestamp: at(9, 7), alarmId: once.id });
    await engine.turnOff();
    expect(triggers.size).toBe(0);
    expect(displayed.size).toBe(0);
    expect((await saved())[0].enabled).toBe(false);
  });
});

describe('alarm powtarzany', () => {
  it('po zadzwonieniu, drzemce i wyłączeniu jest zaplanowany na jutro', async () => {
    const engine = await started([daily]);
    await fire(engine, daily.id);
    await engine.snooze();
    await fire(engine, snoozeId(daily.id));
    await engine.turnOff();
    expect([...triggers.values()]).toEqual([{ timestamp: at(9, 7), alarmId: daily.id }]);
    expect((await saved())[0].enabled).toBe(true);
  });
});

describe('dwa alarmy naraz', () => {
  it('drugi czeka w kolejce i dzwoni po wyłączeniu pierwszego', async () => {
    const engine = await started([daily, second]);
    await fire(engine, daily.id);
    await fire(engine, second.id);
    expect(ringingIds(engine)).toEqual([daily.id, second.id]);
    expect(sound).toEqual(['start']);
    await engine.turnOff();
    expect(ringingIds(engine)).toEqual([second.id]);
    expect(sound).toEqual(['start', 'stop', 'start']);
    expect(finished).toEqual([]);
    await engine.turnOff();
    expect(ringingIds(engine)).toEqual([]);
    expect(finished).toEqual([[daily.id, second.id]]);
  });

  it('drzemka pierwszego nie ucisza drugiego', async () => {
    const engine = await started([daily, second]);
    await fire(engine, daily.id);
    await fire(engine, second.id);
    await engine.snooze();
    expect(ringingIds(engine)).toEqual([second.id]);
    expect(sound[sound.length - 1]).toBe('start');
    expect(triggers.has(snoozeId(daily.id))).toBe(true);
  });

  it('ten sam alarm zgłoszony dwa razy jest w kolejce raz', async () => {
    const engine = await started([daily]);
    await fire(engine, daily.id);
    engine.ring(daily.id);
    await engine.sync();
    expect(ringingIds(engine)).toEqual([daily.id]);
  });
});

describe('synchronizacja z systemem', () => {
  it('zmiana strefy czasowej: dzwonienie o złej godzinie jest planowane od nowa', async () => {
    const engine = await started([daily]);
    triggers.set(daily.id, { timestamp: at(8, 9), alarmId: daily.id });
    await engine.sync();
    expect([...triggers.values()]).toEqual([{ timestamp: at(8, 7), alarmId: daily.id }]);
  });

  it('dzwonienie w drugim slocie o właściwej godzinie zostaje', async () => {
    const engine = await started([daily]);
    await fire(engine, daily.id);
    await engine.turnOff();
    await engine.sync();
    expect([...triggers.keys()]).toEqual([nextSlotId(daily.id)]);
  });

  it('nie rusza dzwonienia, które właśnie powinno się odezwać', async () => {
    const engine = await started([daily]);
    jest.setSystemTime(at(8, 7, 0, 20));
    await engine.sync();
    expect(triggers.get(daily.id)!.timestamp).toBe(at(8, 7));
  });

  it('alarm widoczny w powiadomieniach dzwoni po otwarciu aplikacji', async () => {
    displayed.set(daily.id, daily.id);
    const engine = await started([daily]);
    expect(ringingIds(engine)).toEqual([daily.id]);
  });

  it('wyłączone alarmy nie są planowane', async () => {
    await started([{ ...daily, enabled: false }]);
    expect(triggers.size).toBe(0);
  });
});

describe('zapis alarmów', () => {
  it('po nieudanym odczycie nowy alarm nie kasuje zapisanych', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await storage.setItem(STORAGE_KEY, JSON.stringify([daily]));
    const read = jest.spyOn(storage, 'getItem').mockRejectedValue(new Error('dysk'));
    const engine = make();
    await engine.load();
    expect(engine.getState().loaded).toBe(false);
    read.mockRestore();
    await engine.add({ time: '08:00', label: 'Nowy', challenge: undefined as any, days: [] });
    expect((await saved()).map(a => a.label)).toEqual(['Codziennie', 'Nowy']);
  });

  it('edycja, wyłączenie i usunięcie zmieniają plan dzwonienia', async () => {
    const engine = await started([daily]);
    await engine.update(daily.id, { time: '08:30', label: 'Później', challenge: undefined as any, days: [] });
    expect(triggers.get(daily.id)!.timestamp).toBe(at(8, 8, 30));
    await engine.toggle(daily.id);
    expect(triggers.size).toBe(0);
    await engine.toggle(daily.id);
    expect(triggers.size).toBe(1);
    await engine.remove(daily.id);
    expect(triggers.size).toBe(0);
    expect(await saved()).toEqual([]);
  });
});

describe('ekran blokady', () => {
  it('aplikacja jest nad blokadą tylko wtedy, gdy coś dzwoni', async () => {
    const engine = await started([daily]);
    expect(screen[screen.length - 1]).toBe(false);
    await fire(engine, daily.id);
    expect(screen[screen.length - 1]).toBe(true);
    await engine.turnOff();
    expect(screen[screen.length - 1]).toBe(false);
  });
});
