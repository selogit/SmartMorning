import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, AppState, Modal } from 'react-native';
import notifee, { EventType } from '@notifee/react-native';
import { router } from 'expo-router';
import { allowOverLockScreen, startAlarmSound, stopAlarmSound } from '../../modules/alarm-channel';
import { orderedChain } from '../routine/chain';
import { useRoutine } from '../routine/RoutineProvider';
import { planForDate } from '../routine/storage';
import { SNOOZE_MINUTES, createAlarmEngine } from './engine';
import { ALARM_SOUND, migrateChannel } from './schedule';
import { Alarm, AlarmDraft } from './types';
import WakeScreen from './WakeScreen';

interface AlarmContextValue {
  alarms: Alarm[];
  loaded: boolean;
  addAlarm: (draft: AlarmDraft) => Promise<string>;
  updateAlarm: (id: string, draft: AlarmDraft) => Promise<void>;
  deleteAlarm: (id: string) => Promise<void>;
  toggleAlarm: (id: string) => Promise<void>;
}

const AlarmContext = createContext<AlarmContextValue | null>(null);

export function useAlarms() {
  const ctx = useContext(AlarmContext);
  if (!ctx) throw new Error('useAlarms musi być użyte wewnątrz <AlarmProvider>');
  return ctx;
}

function reportScheduleError(error: unknown) {
  if (error instanceof Error && error.message.includes('exact_alarm_not_permitted')) {
    Alert.alert(
      'Wymagane uprawnienia',
      'Aby budzik wybudzał ekran punktualnie, musisz zezwolić aplikacji na "Ustawianie dokładnych alarmów" w ustawieniach systemu.',
      [
        { text: 'Anuluj' },
        { text: 'Otwórz Ustawienia', onPress: async () => await notifee.openAlarmPermissionSettings() },
      ]
    );
  } else {
    console.error('Błąd tworzenia alarmu:', error);
  }
}

export function AlarmProvider({ children }: { children: React.ReactNode }) {
  const { plans, updateAllPlans, loaded: routineLoaded } = useRoutine();
  const plansRef = useRef(plans);
  useEffect(() => {
    plansRef.current = plans;
  }, [plans]);

  const [engine] = useState(() =>
    createAlarmEngine({
      startSound: () => startAlarmSound(ALARM_SOUND),
      stopSound: stopAlarmSound,
      showOverLockScreen: allowOverLockScreen,
      onScheduleError: reportScheduleError,
      onFinished: alarmIds => {
        const all = plansRef.current;
        const plan = all.find(p => alarmIds.includes(orderedChain(p)[0]?.alarmId ?? '')) ?? planForDate(all);
        const chain = plan ? orderedChain(plan) : [];
        if (plan?.startAfterAlarm && chain[0]?.kind === 'alarm' && chain.length > 1) {
          router.push(`/plan-run?afterAlarm=1&plan=${plan.id}`);
        }
      },
    })
  );
  const { alarms, ringing, loaded } = useSyncExternalStore(engine.subscribe, engine.getState);

  useEffect(() => {
    (async () => {
      try {
        await engine.load();
        const initial = await notifee.getInitialNotification();
        const alarmId = initial?.notification.data?.alarmId;
        if (typeof alarmId === 'string') engine.ring(alarmId);
        await notifee.requestPermission();
        if (engine.getState().loaded) await migrateChannel(engine.getState().alarms);
        await engine.sync();
      } catch (e) {
        reportScheduleError(e);
      }
    })();

    const appStateSub = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      engine
        .load()
        .then(engine.sync)
        .catch(e => console.warn('Nie udało się sprawdzić zaplanowanych alarmów', e));
    });

    const unsubscribe = notifee.onForegroundEvent(({ type, detail }) => {
      const alarmId = detail.notification?.data?.alarmId;
      if (typeof alarmId !== 'string') return;
      if (type === EventType.DELIVERED && detail.notification?.id) engine.delivered(alarmId, detail.notification.id);
      else if (type === EventType.ACTION_PRESS) engine.ring(alarmId);
    });

    return () => {
      appStateSub.remove();
      unsubscribe();
    };
  }, [engine]);

  useEffect(() => {
    if (!loaded || !routineLoaded) return;
    updateAllPlans(r => {
      let changed = false;
      const tiles = r.tiles.map(t => {
        if (t.kind !== 'alarm' || !t.alarmId) return t;
        const a = alarms.find(x => x.id === t.alarmId);
        if (!a) {
          changed = true;
          return { ...t, alarmId: undefined };
        }
        if (t.time === a.time && t.title === a.label) return t;
        changed = true;
        return { ...t, time: a.time, title: a.label };
      });
      return changed ? { ...r, tiles } : r;
    });
  }, [alarms, loaded, routineLoaded]);

  const value = useMemo(
    () => ({
      alarms,
      loaded,
      addAlarm: engine.add,
      updateAlarm: engine.update,
      deleteAlarm: engine.remove,
      toggleAlarm: engine.toggle,
    }),
    [alarms, loaded, engine]
  );
  const active = ringing[0];

  return (
    <AlarmContext.Provider value={value}>
      {children}
      <Modal visible={!!active} animationType="fade" onRequestClose={() => {}}>
        {active && (
          <WakeScreen
            key={active.id}
            alarm={active}
            snoozeMinutes={SNOOZE_MINUTES}
            onSnooze={engine.snooze}
            onStop={engine.turnOff}
          />
        )}
      </Modal>
    </AlarmContext.Provider>
  );
}
