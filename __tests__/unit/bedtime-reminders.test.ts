import { currentNight, DEFAULT_BEDTIME, remindersSignature, upcomingNights, wakeDay } from '../../src/sleep/bedtime';
import { Alarm } from '../../src/alarm/types';

const alarm = (over: Partial<Alarm> = {}): Alarm => ({ id: 'a', time: '07:00', label: 'Praca', enabled: true, ...over });
const evening = new Date(2026, 11, 8, 20, 0);
const signature = (a: Alarm, settings = DEFAULT_BEDTIME) => remindersSignature(upcomingNights([a], settings, evening), settings);

describe('notatka „na jutro” trafia na dzień pobudki', () => {
  it('przed północą to następny dzień', () => {
    expect(wakeDay(currentNight([alarm()], DEFAULT_BEDTIME, evening)!)).toBe('2026-12-09');
  });
  it('po północy to ten sam dzień', () => {
    expect(wakeDay(currentNight([alarm()], DEFAULT_BEDTIME, new Date(2026, 11, 9, 0, 30))!)).toBe('2026-12-09');
  });
});

describe('zmiana treści przypomnienia o śnie', () => {
  it('nowa nazwa alarmu wymaga ponownego zaplanowania', () => {
    expect(signature(alarm({ label: 'Basen' }))).not.toBe(signature(alarm()));
  });
  it('dłuższy sen z tą samą godziną przypomnienia też', () => {
    const shifted = { ...DEFAULT_BEDTIME, sleepMinutes: DEFAULT_BEDTIME.sleepMinutes + 15, remindBefore: DEFAULT_BEDTIME.remindBefore - 15 };
    expect(signature(alarm(), shifted)).not.toBe(signature(alarm()));
  });
  it('bez zmian — bez ponownego planowania', () => {
    expect(signature(alarm())).toBe(signature(alarm()));
  });
});
