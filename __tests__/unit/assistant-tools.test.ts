/** Testy jednostkowe: funkcje dla Gemini (pogoda, plan dnia) — co dostaje model jako wynik wywołania. */
import { TOOL_DECLARATIONS, ToolContext, describeCalls, runTool, summarizePlan, summarizeWeather } from '../../src/assistant/tools';
import { Forecast, WeatherPlace } from '../../src/weather/types';
import { Routine } from '../../src/routine/types';
import { makeTile } from '../../src/routine/storage';

const place: WeatherPlace = { name: 'Kraków', latitude: 50.06, longitude: 19.94 };

function forecast(): Forecast {
  const hourly = ['2026-12-08', '2026-12-09'].flatMap(date =>
    Array.from({ length: 24 }, (_, h) => ({
      time: `${date}T${String(h).padStart(2, '0')}:00`,
      temp: date === '2026-12-08' ? 2 + h / 4 : -3,
      precipProb: date === '2026-12-08' && h === 8 ? 80 : 10,
      code: date === '2026-12-08' && h === 8 ? 63 : 3,
    }))
  );
  return {
    timezone: 'Europe/Warsaw',
    current: { time: '2026-12-08T07:00', temp: 3.04, feels: 0.66, code: 3, wind: 12, isDay: true, precipitation: 0 },
    hourly,
    daily: [
      { date: '2026-12-08', min: 1, max: 6, sunrise: '2026-12-08T07:31', sunset: '2026-12-08T15:41', precipProbMax: 80, code: 63 },
      { date: '2026-12-09', min: -4, max: 0, sunrise: '2026-12-09T07:32', sunset: '2026-12-09T15:41', precipProbMax: 10, code: 3 },
    ],
  };
}

const weekdayPlan: Routine = {
  id: 'p1',
  name: 'Dzień roboczy',
  days: [1, 2, 3, 4, 5],
  startAfterAlarm: true,
  tiles: [
    makeTile('alarm', { title: 'Pobudka', time: '06:30', durationMin: 10 }),
    makeTile('task', { title: 'Prysznic', durationMin: 15 }),
    makeTile('checklist', { title: 'Wyjście', checklist: ['klucze', 'portfel'] }),
  ],
};
const weekendPlan: Routine = {
  id: 'p2',
  name: 'Weekend',
  days: [0, 6],
  startAfterAlarm: true,
  tiles: [makeTile('alarm', { title: 'Pobudka', time: '09:00' })],
};

const ctx = (over: Partial<ToolContext> = {}): ToolContext => ({
  now: new Date(2026, 11, 8, 7, 0), // wtorek
  plans: [weekdayPlan, weekendPlan],
  place,
  loadForecast: jest.fn(async () => forecast()),
  ...over,
});

describe('opisy funkcji', () => {
  test('dwie funkcje z parametrem day (today/tomorrow)', () => {
    expect(TOOL_DECLARATIONS.map(d => d.name)).toEqual(['get_weather', 'get_day_plan']);
    for (const d of TOOL_DECLARATIONS) {
      expect(d.parameters.properties.day.enum).toEqual(['today', 'tomorrow']);
      expect(d.description.length).toBeGreaterThan(20);
    }
  });
});

describe('get_weather', () => {
  test('dziś: aktualne warunki, poranne godziny i porady aplikacji', async () => {
    const c = ctx();
    const r: any = await runTool('get_weather', { day: 'today' }, c);
    expect(c.loadForecast).toHaveBeenCalledWith(place);
    expect(r.place).toBe('Kraków');
    expect(r.date).toBe('2026-12-08');
    expect(r.now).toEqual({ temp: 3, feelsLike: 0.7, sky: 'Pochmurno', windKmh: 12, precipitationMm: 0 });
    expect(r.day).toMatchObject({ min: 1, max: 6, precipProbabilityMax: 80, sunrise: '07:31', sunset: '15:41' });
    expect(r.morningHours.map((h: any) => h.time)).toEqual(['05:00', '06:00', '07:00', '08:00', '09:00', '10:00', '11:00']);
    expect(r.morningHours[3]).toEqual({ time: '08:00', temp: 4, precipProbability: 80, sky: 'Deszcz' });
    expect(r.appAdvice[0]).toMatch(/parasol/);
  });

  test('jutro: bez „now” i bez porad liczonych dla dzisiejszego poranka', async () => {
    const r: any = await runTool('get_weather', { day: 'tomorrow' }, ctx());
    expect(r.date).toBe('2026-12-09');
    expect(r.now).toBeUndefined();
    expect(r.appAdvice).toBeUndefined();
    expect(r.day.min).toBe(-4);
    expect(r.morningHours.every((h: any) => h.temp === -3)).toBe(true);
  });

  test('brak miasta → błąd dla modelu, bez pobierania', async () => {
    const c = ctx({ place: null });
    const r = await runTool('get_weather', { day: 'today' }, c);
    expect(r.error).toMatch(/miasta/);
    expect(c.loadForecast).not.toHaveBeenCalled();
  });

  test('błąd API pogody nie rzuca — wraca jako { error }', async () => {
    const r = await runTool('get_weather', { day: 'today' }, ctx({ loadForecast: async () => { throw new Error('Serwer pogody nie odpowiada'); } }));
    expect(r).toEqual({ error: 'Serwer pogody nie odpowiada' });
  });

  test('prognoza bez jutrzejszego dnia → błąd', () => {
    const f = forecast();
    f.daily = f.daily.slice(0, 1);
    expect(summarizeWeather(f, place, 'tomorrow')).toEqual({ error: 'Brak prognozy na ten dzień' });
  });
});

describe('get_day_plan', () => {
  test('dziś (wtorek): plan roboczy z wyliczonymi godzinami kroków', async () => {
    const r: any = await runTool('get_day_plan', { day: 'today' }, ctx());
    expect(r.planName).toBe('Dzień roboczy');
    expect(r.assignedToThisDay).toBe(true);
    expect(r.steps.map((s: any) => [s.order, s.title, s.time])).toEqual([
      [1, 'Pobudka', '06:30'],
      [2, 'Prysznic', '06:40'],
      [3, 'Wyjście', '06:55'],
    ]);
    expect(r.steps[2].checklist).toEqual(['klucze', 'portfel']);
    expect(r.steps[0].durationMin).toBe(10);
  });

  test('jutro z piątku → plan weekendowy', async () => {
    const r: any = await runTool('get_day_plan', { day: 'tomorrow' }, ctx({ now: new Date(2026, 11, 11, 21, 0) }));
    expect(r.planName).toBe('Weekend');
    expect(r.weekday).toBe(6);
    expect(r.steps[0].time).toBe('09:00');
  });

  test('nieznany dzień traktowany jak dziś; brak planów → błąd', async () => {
    const r: any = await runTool('get_day_plan', { day: 'pojutrze' }, ctx());
    expect(r.planName).toBe('Dzień roboczy');
    expect(summarizePlan([], new Date())).toEqual({ error: expect.stringMatching(/planu/) });
  });
});

test('nieznana funkcja → błąd dla modelu', async () => {
  expect(await runTool('send_email', {}, ctx())).toEqual({ error: 'Nieznana funkcja: send_email' });
});

test('describeCalls: etykiety po polsku, jutro i błędy', () => {
  expect(
    describeCalls([
      { name: 'get_weather', args: { day: 'tomorrow' }, ok: true },
      { name: 'get_day_plan', args: { day: 'today' }, ok: false },
    ])
  ).toBe('pogoda (jutro), plan dnia ✕');
});
