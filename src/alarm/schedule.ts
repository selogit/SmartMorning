import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, {
  TriggerType,
  AndroidImportance,
  AndroidVisibility,
  TimestampTrigger,
  AndroidCategory,
} from '@notifee/react-native';
import { Alarm } from './types';
import { nextAlarmDate } from './time';
import { createAlarmChannel } from '../../modules/alarm-channel';

/**
 * Planowanie powiadomień alarmu bez Reacta — używane przez AlarmProvider
 * i przez handler zdarzeń w tle (index.ts), gdy aplikacja jest zamknięta.
 */

export const STORAGE_KEY = 'alarms';
export const ALARM_SOUND = 'wake_alarm';
/** Kanał na strumieniu alarmu (modules/alarm-channel). */
export const ALARM_CHANNEL = 'wake_alarm_v3';
/** Stary kanał notifee — cichnie w trybie cichym. */
export const LEGACY_CHANNEL = 'wake_alarm_v2';

/**
 * Id powiadomień jednego alarmu. Następne dzwonienie planowane w chwili dzwonienia idzie
 * do drugiego slotu (`-next`): notifee po wyświetleniu usuwa wpis wyzwalacza o tym samym id,
 * więc ponowne użycie id dzwoniącego powiadomienia mogłoby skasować nowy wyzwalacz.
 * Drzemka ma własne id, żeby nie nadpisać następnego dzwonienia.
 */
export const nextSlotId = (alarmId: string) => `${alarmId}-next`;
export const snoozeId = (alarmId: string) => `${alarmId}-snooze`;
export const ringIds = (alarmId: string) => [alarmId, nextSlotId(alarmId)];
export const allNotificationIds = (alarmId: string) => [...ringIds(alarmId), snoozeId(alarmId)];

/** Kanał natywny; w starym buildzie bez modułu — kanał notifee. */
export async function ensureAlarmChannel(): Promise<string> {
  if (createAlarmChannel(ALARM_CHANNEL, 'Budzik', ALARM_SOUND)) return ALARM_CHANNEL;
  return notifee.createChannel({
    id: LEGACY_CHANNEL,
    name: 'Budzik',
    importance: AndroidImportance.HIGH,
    sound: ALARM_SOUND,
    vibration: true,
    vibrationPattern: [400, 600, 400, 600],
    bypassDnd: true,
    visibility: AndroidVisibility.PUBLIC,
  });
}

/**
 * Planuje dzwonienie alarmu `alarmId` o `timestamp`.
 * `notificationId` domyślnie = alarmId (drzemka podaje snoozeId).
 * Rzuca błąd (np. exact_alarm_not_permitted) — wyświetla go wywołujący.
 */
export async function scheduleAt(timestamp: number, label: string, alarmId: string, notificationId = alarmId) {
  const channelId = await ensureAlarmChannel();

  const trigger: TimestampTrigger = {
    type: TriggerType.TIMESTAMP,
    timestamp,
    alarmManager: { allowWhileIdle: true },
  };

  await notifee.createTriggerNotification(
    {
      id: notificationId,
      title: label || 'Pobudka!',
      body: 'Kliknij, aby wyłączyć',
      data: { alarmId },
      android: {
        channelId,
        category: AndroidCategory.ALARM,
        autoCancel: false,
        ongoing: true,
        loopSound: true,
        lightUpScreen: true,
        fullScreenAction: { id: 'default', launchActivity: 'default' },
        pressAction: { id: 'default' },
      },
    },
    trigger
  );
}

export const scheduleNotification = (
  time: string,
  label: string,
  alarmId: string,
  days?: number[],
  notificationId = alarmId
) => scheduleAt(nextAlarmDate(time, days).getTime(), label, alarmId, notificationId);

export async function loadStoredAlarms(): Promise<Alarm[]> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  return stored ? (JSON.parse(stored) as Alarm[]) : [];
}

/** Alarm powtarzany: brak dni = codziennie, niepusta lista = wybrane dni; [] = jednorazowy. */
export const isRepeating = (alarm: Alarm) => !alarm.days || alarm.days.length > 0;

/** Czy alarm ma zaplanowane następne dzwonienie (drzemka się nie liczy). */
export async function hasPendingRing(alarmId: string): Promise<boolean> {
  const pending = new Set(await notifee.getTriggerNotificationIds());
  return ringIds(alarmId).some(id => pending.has(id));
}

/**
 * Wywoływane, gdy dzwonienie zostało dostarczone — także w tle (aplikacja zamknięta).
 * Dla włączonego alarmu powtarzanego planuje następne dzwonienie w drugim slocie.
 * Pomija drzemkę (następne dzwonienie zaplanowano już przy pierwszym dzwonieniu),
 * alarmy jednorazowe i wyłączone. Zwraca, czy zaplanowano.
 */
export async function rescheduleAfterRing(alarmId: string, deliveredId: string): Promise<boolean> {
  if (deliveredId === snoozeId(alarmId)) return false;
  const alarm = (await loadStoredAlarms()).find(a => a.id === alarmId);
  if (!alarm || !alarm.enabled || !isRepeating(alarm)) return false;
  const slot = deliveredId === alarmId ? nextSlotId(alarmId) : alarmId;
  await scheduleNotification(alarm.time, alarm.label, alarm.id, alarm.days, slot);
  return true;
}

/** Usuwa zaplanowane i wyświetlone powiadomienia alarmu (oba sloty i drzemkę). */
export async function cancelAlarmNotifications(alarmId: string) {
  for (const id of allNotificationIds(alarmId)) await notifee.cancelNotification(id);
}

/** Usuwa tylko wyświetlone powiadomienia alarmu — zaplanowane zostają. */
export async function cancelDisplayedAlarm(alarmId: string) {
  for (const id of allNotificationIds(alarmId)) await notifee.cancelDisplayedNotification(id);
}
