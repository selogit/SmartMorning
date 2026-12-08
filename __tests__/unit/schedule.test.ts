/** Testy jednostkowe: src/alarm/schedule.ts (planowanie następnego dzwonienia, także w tle). */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Alarm } from '../../src/alarm/types';

const triggers = new Map<string, { timestamp: number; alarmId: string }>();
const displayed = new Set<string>();

jest.mock(
  '@notifee/react-native',
  () => ({
    __esModule: true,
    default: {
      createChannel: jest.fn(async ({ id }: { id: string }) => id),
      createTriggerNotification: jest.fn(async (n: any, t: any) => {
        triggers.set(n.id, { timestamp: t.timestamp, alarmId: n.data.alarmId });
        return n.id;
      }),
      getTriggerNotificationIds: jest.fn(async () => [...triggers.keys()]),
      cancelNotification: jest.fn(async (id: string) => {
        triggers.delete(id);
        displayed.delete(id);
      }),
      cancelDisplayedNotification: jest.fn(async (id: string) => {
        displayed.delete(id);
      }),
    },
    TriggerType: { TIMESTAMP: 0 },
    AndroidImportance: { HIGH: 4 },
    AndroidVisibility: { PUBLIC: 1 },
    AndroidCategory: { ALARM: 'alarm' },
  }),
  { virtual: true }
);

jest.mock('../../modules/alarm-channel', () => ({ createAlarmChannel: () => true }));

import {
  rescheduleAfterRing,
  hasPendingRing,
  cancelAlarmNotifications,
  cancelDisplayedAlarm,
  nextSlotId,
  snoozeId,
  isRepeating,
  STORAGE_KEY,
} from '../../src/alarm/schedule';

const storage = AsyncStorage as unknown as { __reset: () => void };

const alarm = (over: Partial<Alarm> = {}): Alarm => ({
  id: '1700000000000',
  time: '07:00',
  label: 'Pobudka',
  enabled: true,
  ...over,
});

const saveAlarms = (alarms: Alarm[]) => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(alarms));

beforeEach(() => {
  storage.__reset();
  triggers.clear();
  displayed.clear();
  jest.useFakeTimers({ now: new Date(2026, 11, 8, 7, 0, 5) }); // wtorek 07:00:05 — alarm właśnie zadzwonił
});

afterEach(() => jest.useRealTimers());

describe('isRepeating', () => {
  it('brak dni = codziennie, lista dni = powtarzany, [] = jednorazowy', () => {
    expect(isRepeating(alarm())).toBe(true);
    expect(isRepeating(alarm({ days: [1, 2] }))).toBe(true);
    expect(isRepeating(alarm({ days: [] }))).toBe(false);
  });
});

describe('rescheduleAfterRing', () => {
  it('alarm codzienny: planuje jutrzejsze dzwonienie w drugim slocie', async () => {
    const a = alarm();
    await saveAlarms([a]);
    expect(await rescheduleAfterRing(a.id, a.id)).toBe(true);
    const next = triggers.get(nextSlotId(a.id));
    expect(next?.alarmId).toBe(a.id);
    expect(new Date(next!.timestamp)).toEqual(new Date(2026, 11, 9, 7, 0, 0, 0));
    expect(triggers.has(a.id)).toBe(false); // nie rusza wyzwalacza, który właśnie się wyświetlił
  });

  it('dzwonienie z drugiego slotu planuje następne w pierwszym', async () => {
    const a = alarm();
    await saveAlarms([a]);
    expect(await rescheduleAfterRing(a.id, nextSlotId(a.id))).toBe(true);
    expect(triggers.has(a.id)).toBe(true);
    expect(triggers.has(nextSlotId(a.id))).toBe(false);
  });

  it('alarm na wybrane dni: wtorek → następny czwartek', async () => {
    const a = alarm({ days: [2, 4] });
    await saveAlarms([a]);
    await rescheduleAfterRing(a.id, a.id);
    expect(new Date(triggers.get(nextSlotId(a.id))!.timestamp)).toEqual(new Date(2026, 11, 10, 7, 0, 0, 0));
  });

  it('pomija alarm jednorazowy', async () => {
    const a = alarm({ days: [] });
    await saveAlarms([a]);
    expect(await rescheduleAfterRing(a.id, a.id)).toBe(false);
    expect(triggers.size).toBe(0);
  });

  it('pomija alarm wyłączony', async () => {
    const a = alarm({ enabled: false });
    await saveAlarms([a]);
    expect(await rescheduleAfterRing(a.id, a.id)).toBe(false);
    expect(triggers.size).toBe(0);
  });

  it('pomija nieznany alarm i brak zapisanych alarmów', async () => {
    expect(await rescheduleAfterRing('nie-ma', 'nie-ma')).toBe(false);
    await saveAlarms([alarm()]);
    expect(await rescheduleAfterRing('nie-ma', 'nie-ma')).toBe(false);
    expect(triggers.size).toBe(0);
  });

  it('drzemka nie planuje drugi raz (następne dzwonienie już jest)', async () => {
    const a = alarm();
    await saveAlarms([a]);
    await rescheduleAfterRing(a.id, a.id);
    expect(await rescheduleAfterRing(a.id, snoozeId(a.id))).toBe(false);
    expect([...triggers.keys()]).toEqual([nextSlotId(a.id)]);
  });
});

describe('hasPendingRing / anulowanie', () => {
  it('liczy oba sloty, ale nie drzemkę', async () => {
    const id = alarm().id;
    triggers.set(snoozeId(id), { timestamp: 0, alarmId: id });
    expect(await hasPendingRing(id)).toBe(false);
    triggers.set(nextSlotId(id), { timestamp: 0, alarmId: id });
    expect(await hasPendingRing(id)).toBe(true);
  });

  it('cancelAlarmNotifications usuwa oba sloty i drzemkę', async () => {
    const id = alarm().id;
    for (const n of [id, nextSlotId(id), snoozeId(id)]) triggers.set(n, { timestamp: 0, alarmId: id });
    await cancelAlarmNotifications(id);
    expect(triggers.size).toBe(0);
  });

  it('cancelDisplayedAlarm zostawia zaplanowane dzwonienie', async () => {
    const id = alarm().id;
    triggers.set(nextSlotId(id), { timestamp: 0, alarmId: id });
    displayed.add(id);
    await cancelDisplayedAlarm(id);
    expect(displayed.size).toBe(0);
    expect(triggers.has(nextSlotId(id))).toBe(true);
  });
});
