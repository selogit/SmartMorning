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
import { createStore, isRecord } from '../shared/store';
import { createAlarmChannel, createSilentChannel, deleteChannel, isAlarmChannelAvailable } from '../../modules/alarm-channel';

export const STORAGE_KEY = 'alarms';
export const ALARM_SOUND = 'wake_alarm';
export const ALARM_CHANNEL = 'wake_alarm_v3';
export const LEGACY_CHANNEL = 'wake_alarm_v2';
const RINGING_CHANNEL = 'wake_alarm_ringing';
const CHANNEL_FLAG_KEY = 'alarmChannel';
const DELIVERY_GRACE_MS = 10 * 60000;

const isAlarmList = (value: unknown) =>
  Array.isArray(value) && value.every(a => isRecord(a) && typeof a.id === 'string' && typeof a.time === 'string');

export const alarmsStore = createStore<Alarm[]>(STORAGE_KEY, 'alarmy', isAlarmList);

export const nextSlotId = (alarmId: string) => `${alarmId}-next`;
export const snoozeId = (alarmId: string) => `${alarmId}-snooze`;
export const ringIds = (alarmId: string) => [alarmId, nextSlotId(alarmId)];
export const allNotificationIds = (alarmId: string) => [...ringIds(alarmId), snoozeId(alarmId)];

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

export const loadStoredAlarms = async (): Promise<Alarm[]> => (await alarmsStore.load()) ?? [];

export const isRepeating = (alarm: Alarm) => !alarm.days || alarm.days.length > 0;

export async function hasPendingRing(alarmId: string): Promise<boolean> {
  const pending = new Set(await notifee.getTriggerNotificationIds());
  return ringIds(alarmId).some(id => pending.has(id));
}

export async function rescheduleAfterRing(alarmId: string, deliveredId: string): Promise<boolean> {
  if (deliveredId === snoozeId(alarmId)) return false;
  const alarm = (await loadStoredAlarms()).find(a => a.id === alarmId);
  if (!alarm || !alarm.enabled || !isRepeating(alarm)) return false;
  const slot = deliveredId === alarmId ? nextSlotId(alarmId) : alarmId;
  await scheduleNotification(alarm.time, alarm.label, alarm.id, alarm.days, slot);
  return true;
}

export async function cancelAlarmNotifications(alarmId: string) {
  for (const id of allNotificationIds(alarmId)) await notifee.cancelNotification(id);
}

export async function cancelDisplayedAlarm(alarmId: string) {
  for (const id of allNotificationIds(alarmId)) await notifee.cancelDisplayedNotification(id);
}

export async function displayedAlarmIds(): Promise<string[]> {
  const displayed = await notifee.getDisplayedNotifications();
  const ids = displayed.map(n => n.notification.data?.alarmId).filter((id): id is string => typeof id === 'string');
  return [...new Set(ids)];
}

export async function syncSchedule(alarms: Alarm[], now: Date = new Date()) {
  const pending = new Map<string, number>();
  for (const { notification, trigger } of await notifee.getTriggerNotifications()) {
    if (notification.id && 'timestamp' in trigger) pending.set(notification.id, trigger.timestamp);
  }
  for (const alarm of alarms) {
    if (!alarm.enabled) continue;
    if (!isRepeating(alarm) && pending.has(snoozeId(alarm.id))) continue;
    const slots = ringIds(alarm.id).filter(id => pending.has(id));
    const times = slots.map(id => pending.get(id)!);
    if (times.some(t => t <= now.getTime() && now.getTime() - t < DELIVERY_GRACE_MS)) continue;
    const expected = nextAlarmDate(alarm.time, alarm.days, now).getTime();
    if (times.length === 1 && times[0] === expected) continue;
    await scheduleAt(expected, alarm.label, alarm.id);
    if (pending.has(nextSlotId(alarm.id))) await notifee.cancelTriggerNotification(nextSlotId(alarm.id));
  }
}

export async function migrateChannel(alarms: Alarm[]) {
  if (!isAlarmChannelAvailable) return;
  if ((await AsyncStorage.getItem(CHANNEL_FLAG_KEY)) === ALARM_CHANNEL) return;
  if ((await displayedAlarmIds()).length > 0) return;
  for (const alarm of alarms.filter(a => a.enabled)) {
    await scheduleNotification(alarm.time, alarm.label, alarm.id, alarm.days);
    await notifee.cancelTriggerNotification(nextSlotId(alarm.id));
  }
  deleteChannel(LEGACY_CHANNEL);
  await AsyncStorage.setItem(CHANNEL_FLAG_KEY, ALARM_CHANNEL);
}

export async function showRingingNotification(alarm: Alarm) {
  if (!createSilentChannel(RINGING_CHANNEL, 'Budzik — trwający alarm')) return;
  await cancelDisplayedAlarm(alarm.id);
  await notifee.displayNotification({
    id: alarm.id,
    title: alarm.label || 'Pobudka!',
    body: 'Alarm dzwoni — wykonaj zadania w aplikacji, aby go wyłączyć',
    data: { alarmId: alarm.id },
    android: {
      channelId: RINGING_CHANNEL,
      category: AndroidCategory.ALARM,
      ongoing: true,
      autoCancel: false,
      pressAction: { id: 'default' },
    },
  });
}
