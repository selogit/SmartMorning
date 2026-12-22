import { Alarm } from '../alarm/types';
import { nextAlarmDate, parseTime } from '../alarm/time';
import { dayKey, pad } from '../shared/dates';

export interface BedtimeSettings {
  enabled: boolean;
  sleepMinutes: number;
  remindBefore: number;
}

export const DEFAULT_BEDTIME: BedtimeSettings = { enabled: true, sleepMinutes: 8 * 60, remindBefore: 30 };

export interface Night {
  wake: Date;
  alarm: Alarm;
  bedtime: Date;
  remindAt: Date;
}

export function upcomingWakeTimes(alarms: Alarm[], from: Date = new Date(), count = 7): { wake: Date; alarm: Alarm }[] {
  const out: { wake: Date; alarm: Alarm }[] = [];
  for (let i = 0; i <= count + 7 && out.length < count; i++) {
    const day = new Date(from);
    day.setDate(from.getDate() + i);
    let best: { wake: Date; alarm: Alarm } | null = null;
    for (const a of alarms) {
      if (!a.enabled) continue;
      const [h, m] = parseTime(a.time);
      const at = new Date(day);
      at.setHours(h, m, 0, 0);
      if (at <= from) continue;
      const rings =
        !a.days || a.days.includes(at.getDay())
          ? true
          : a.days.length === 0 && dayKey(nextAlarmDate(a.time, [], from)) === dayKey(at);
      if (rings && (!best || at < best.wake)) best = { wake: at, alarm: a };
    }
    if (best) out.push(best);
  }
  return out;
}

export function upcomingNights(alarms: Alarm[], s: BedtimeSettings, now: Date = new Date(), count = 7): Night[] {
  return upcomingWakeTimes(alarms, now, count + 1)
    .map(({ wake, alarm }) => {
      const bedtime = new Date(wake.getTime() - s.sleepMinutes * 60000);
      const remindAt = new Date(bedtime.getTime() - s.remindBefore * 60000);
      return { wake, alarm, bedtime, remindAt };
    })
    .filter(n => n.remindAt > now)
    .slice(0, count);
}

export function currentNight(alarms: Alarm[], s: BedtimeSettings, now: Date = new Date()): Night | null {
  const first = upcomingWakeTimes(alarms, now, 1)[0];
  if (!first) return null;
  const bedtime = new Date(first.wake.getTime() - s.sleepMinutes * 60000);
  return { ...first, bedtime, remindAt: new Date(bedtime.getTime() - s.remindBefore * 60000) };
}

export const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const sleepLabel = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
};

export const wakeDay = (n: Night) => dayKey(n.wake);

export const nightId = (n: Night) => `bedtime-${wakeDay(n)}`;

export const reminderText = (n: Night, s: BedtimeSettings) => ({
  title: `Pora szykować się do snu — połóż się o ${hm(n.bedtime)}`,
  body: `Pobudka o ${hm(n.wake)} (${n.alarm.label}). Tak prześpisz ${sleepLabel(s.sleepMinutes)}.`,
});

export const remindersSignature = (nights: Night[], s: BedtimeSettings) =>
  JSON.stringify(nights.map(n => [nightId(n), n.remindAt.getTime(), reminderText(n, s)]));
