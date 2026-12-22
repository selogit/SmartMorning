import { Alarm, AlarmDraft } from './types';
import {
  alarmsStore,
  cancelAlarmNotifications,
  cancelDisplayedAlarm,
  displayedAlarmIds,
  hasPendingRing,
  isRepeating,
  loadStoredAlarms,
  rescheduleAfterRing,
  scheduleAt,
  scheduleNotification,
  showRingingNotification,
  snoozeId,
  syncSchedule,
} from './schedule';

export const SNOOZE_MINUTES = 5;

export interface AlarmState {
  alarms: Alarm[];
  ringing: Alarm[];
  loaded: boolean;
}

interface AlarmEngineDeps {
  startSound: () => boolean;
  stopSound: () => void;
  showOverLockScreen: (on: boolean) => void;
  onFinished: (alarmIds: string[]) => void;
  onScheduleError: (error: unknown) => void;
}

const unknownAlarm = (id: string): Alarm => ({ id, time: '??:??', enabled: true, label: 'Pobudka!' });

export function createAlarmEngine(deps: AlarmEngineDeps) {
  let alarms: Alarm[] = [];
  let loaded = false;
  let queue: string[] = [];
  let finished: string[] = [];
  let state: AlarmState = { alarms, ringing: [], loaded };
  let tail: Promise<unknown> = Promise.resolve();
  let playing = false;
  const closing = new Set<string>();
  const listeners = new Set<() => void>();

  const find = (id: string) => alarms.find(a => a.id === id);

  const emit = () => {
    state = { alarms, ringing: queue.map(id => find(id) ?? unknownAlarm(id)), loaded };
    listeners.forEach(l => l());
  };

  const inOrder = <T>(job: () => Promise<T>): Promise<T> => {
    const result = tail.then(job);
    tail = result.catch(() => {});
    return result;
  };

  const tryToSchedule = async (job: () => Promise<unknown>) => {
    try {
      await job();
    } catch (e) {
      deps.onScheduleError(e);
    }
  };

  const save = async (next: Alarm[]) => {
    alarms = next;
    emit();
    if (loaded) await alarmsStore.save(next);
  };

  const readAlarms = async () => {
    if (loaded) return;
    try {
      const stored = await loadStoredAlarms();
      alarms = [...stored, ...alarms];
      loaded = true;
    } catch {
      loaded = false;
    }
    emit();
  };

  const silence = (id: string) =>
    inOrder(async () => {
      const alarm = state.ringing.find(a => a.id === id);
      if (alarm) await showRingingNotification(alarm);
    }).catch(e => console.warn('Nie udało się wyciszyć powiadomienia alarmu', e));

  const play = () => {
    playing = playing || deps.startSound();
    return playing;
  };

  const ring = (id: string) => {
    if (queue.includes(id) || closing.has(id)) return;
    queue = [...queue, id];
    emit();
    deps.showOverLockScreen(true);
    if (play()) silence(id);
  };

  const close = async (afterwards: (alarm: Alarm) => Promise<void>, done: boolean) => {
    const alarm = state.ringing[0];
    if (!alarm) return;
    deps.stopSound();
    playing = false;
    closing.add(alarm.id);
    queue = queue.slice(1);
    if (done) finished = [...finished, alarm.id];
    emit();
    if (queue.length > 0) play();
    try {
      await inOrder(async () => {
        await cancelDisplayedAlarm(alarm.id);
        await afterwards(alarm);
      });
    } catch (e) {
      console.warn('Nie udało się zamknąć alarmu', e);
    }
    closing.delete(alarm.id);
    if (queue.length > 0) return;
    deps.showOverLockScreen(false);
    if (finished.length === 0) return;
    const ids = finished;
    finished = [];
    deps.onFinished(ids);
  };

  const turnOff = () =>
    close(async ({ id }) => {
      const alarm = find(id);
      if (!alarm || !isRepeating(alarm)) {
        await cancelAlarmNotifications(id);
        if (alarm?.enabled) await save(alarms.map(a => (a.id === id ? { ...a, enabled: false } : a)));
      } else if (alarm.enabled && !(await hasPendingRing(id))) {
        await tryToSchedule(() => scheduleNotification(alarm.time, alarm.label, id, alarm.days));
      }
    }, true);

  const snooze = () =>
    close(
      ({ id, label }) => tryToSchedule(() => scheduleAt(Date.now() + SNOOZE_MINUTES * 60000, label, id, snoozeId(id))),
      false
    );

  const delivered = async (alarmId: string, notificationId: string) => {
    ring(alarmId);
    await tryToSchedule(() => inOrder(() => rescheduleAfterRing(alarmId, notificationId)));
  };

  const sync = async () => {
    (await displayedAlarmIds()).forEach(ring);
    deps.showOverLockScreen(queue.length > 0);
    if (!loaded) return;
    await inOrder(() => syncSchedule(alarms.filter(a => !queue.includes(a.id))));
  };

  const add = (draft: AlarmDraft) =>
    inOrder(async () => {
      await readAlarms();
      const alarm: Alarm = { ...draft, id: Date.now().toString(), enabled: true };
      await tryToSchedule(() => scheduleNotification(alarm.time, alarm.label, alarm.id, alarm.days));
      await save([...alarms, alarm]);
      return alarm.id;
    });

  const update = (id: string, draft: AlarmDraft) =>
    inOrder(async () => {
      await cancelAlarmNotifications(id);
      await tryToSchedule(() => scheduleNotification(draft.time, draft.label, id, draft.days));
      await save(alarms.map(a => (a.id === id ? { ...a, ...draft, enabled: true } : a)));
    });

  const remove = (id: string) =>
    inOrder(async () => {
      await cancelAlarmNotifications(id);
      await save(alarms.filter(a => a.id !== id));
    });

  const toggle = (id: string) =>
    inOrder(async () => {
      const alarm = find(id);
      if (!alarm) return;
      const enabled = !alarm.enabled;
      if (enabled) await tryToSchedule(() => scheduleNotification(alarm.time, alarm.label, id, alarm.days));
      else await cancelAlarmNotifications(id);
      await save(alarms.map(a => (a.id === id ? { ...a, enabled } : a)));
    });

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load: () => inOrder(readAlarms),
    ring,
    turnOff,
    snooze,
    delivered,
    sync,
    add,
    update,
    remove,
    toggle,
  };
}
