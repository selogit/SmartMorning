// Musi być pierwszy: zapamiętuje style tworzone przez ekrany (zmiana koloru akcentu).
import './src/themeRuntime';
import notifee, { EventType } from '@notifee/react-native';
import 'expo-router/entry';
import { allowOverLockScreen } from './modules/alarm-channel';
import { rescheduleAfterRing } from './src/alarm/schedule';

// Musi być zarejestrowane przy starcie aplikacji, poza drzewem Reacta.
// Działa też przy zamkniętej aplikacji: po zadzwonieniu alarmu powtarzanego planuje następne dzwonienie.
notifee.onBackgroundEvent(async ({ type, detail }) => {
  const alarmId = detail.notification?.data?.alarmId;
  const deliveredId = detail.notification?.id;
  if (type !== EventType.DELIVERED || typeof alarmId !== 'string' || !deliveredId) return;
  allowOverLockScreen(true);
  try {
    await rescheduleAfterRing(alarmId, deliveredId);
  } catch (e) {
    console.error('Nie udało się zaplanować następnego dzwonienia', e);
  }
});
