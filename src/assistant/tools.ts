import { Forecast, WeatherPlace } from '../weather/types';
import { adviceFor, morningWindow } from '../weather/advice';
import { codeInfo } from '../weather/codes';
import { Routine } from '../routine/types';
import { orderedChain, scheduleTimes } from '../routine/chain';
import { planForDate } from '../routine/storage';
import { kindInfo } from '../routine/tileKinds';

export type ToolDay = 'today' | 'tomorrow';

export interface ToolContext {
  now: Date;
  plans: Routine[];
  place: WeatherPlace | null;
  loadForecast: (place: WeatherPlace) => Promise<Forecast>;
}

export type ToolResult = Record<string, unknown>;

const DAY_PARAM = {
  type: 'string',
  enum: ['today', 'tomorrow'],
  description: 'Dzień: today = dziś, tomorrow = jutro.',
};

export const TOOL_DECLARATIONS = [
  {
    name: 'get_weather',
    description:
      'Pobiera aktualną prognozę pogody dla miasta zapisanego w aplikacji: temperatury, opady i porady na poranek. ' +
      'Użyj, gdy pytanie dotyczy pogody, ubioru, parasola, dojazdu albo wyjścia z domu.',
    parameters: { type: 'object', properties: { day: DAY_PARAM }, required: ['day'] },
  },
  {
    name: 'get_day_plan',
    description:
      'Zwraca plan dnia (poranną rutynę) użytkownika: kolejne kroki z godzinami i czasem trwania. ' +
      'Użyj, gdy pytanie dotyczy planu, budzika, godzin, tego co jest do zrobienia albo kiedy wyjść.',
    parameters: { type: 'object', properties: { day: DAY_PARAM }, required: ['day'] },
  },
];

export const TOOL_LABELS: Record<string, string> = {
  get_weather: 'pogoda',
  get_day_plan: 'plan dnia',
};

export function describeCalls(calls: { name: string; args: Record<string, unknown>; ok: boolean }[]): string {
  return calls
    .map(c => `${TOOL_LABELS[c.name] ?? c.name}${c.args.day === 'tomorrow' ? ' (jutro)' : ''}${c.ok ? '' : ' ✕'}`)
    .join(', ');
}

const dayArg = (args: Record<string, unknown>): ToolDay => (args?.day === 'tomorrow' ? 'tomorrow' : 'today');
const r1 = (n: number) => Math.round(n * 10) / 10;

export function summarizeWeather(f: Forecast, place: WeatherPlace, day: ToolDay): ToolResult {
  const today = (f.current.time || f.hourly[0]?.time || '').slice(0, 10) || f.daily[0]?.date || '';
  const date = day === 'today' ? today : f.daily.find(d => d.date > today)?.date;
  const daily = f.daily.find(d => d.date === date);
  if (!date || !daily) return { error: 'Brak prognozy na ten dzień' };

  const hours = f.hourly
    .filter(h => h.time.slice(0, 10) === date && Number(h.time.slice(11, 13)) >= 5 && Number(h.time.slice(11, 13)) <= 11)
    .map(h => ({ time: h.time.slice(11, 16), temp: r1(h.temp), precipProbability: h.precipProb, sky: codeInfo(h.code).label }));

  const window = morningWindow(f);
  return {
    place: place.name,
    date,
    ...(day === 'today'
      ? {
          now: {
            temp: r1(f.current.temp),
            feelsLike: r1(f.current.feels),
            sky: codeInfo(f.current.code, f.current.isDay).label,
            windKmh: r1(f.current.wind),
            precipitationMm: r1(f.current.precipitation),
          },
        }
      : {}),
    day: {
      min: r1(daily.min),
      max: r1(daily.max),
      sky: codeInfo(daily.code).label,
      precipProbabilityMax: daily.precipProbMax,
      sunrise: daily.sunrise?.slice(11, 16) ?? null,
      sunset: daily.sunset?.slice(11, 16) ?? null,
    },
    morningHours: hours,
    ...(window.date === date ? { appAdvice: adviceFor(f) } : {}),
  };
}

export function summarizePlan(plans: Routine[], date: Date): ToolResult {
  const plan = planForDate(plans, date);
  if (!plan) return { error: 'Użytkownik nie ma jeszcze żadnego planu dnia' };
  const chain = orderedChain(plan);
  const times = scheduleTimes(chain);
  return {
    planName: plan.name,
    weekday: date.getDay(),
    assignedToThisDay: plan.days.includes(date.getDay()),
    steps: chain.map((t, i) => ({
      order: i + 1,
      title: t.title,
      type: kindInfo(t.kind).label,
      time: times[i],
      ...(t.durationMin ? { durationMin: t.durationMin } : {}),
      ...(t.checklist?.length ? { checklist: t.checklist.slice(0, 15) } : {}),
    })),
  };
}

export async function runTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const day = dayArg(args);
  try {
    if (name === 'get_weather') {
      if (!ctx.place) return { error: 'Nie wybrano miasta — można to zrobić na ekranie Pogoda' };
      const forecast = await ctx.loadForecast(ctx.place);
      return summarizeWeather(forecast, ctx.place, day);
    }
    if (name === 'get_day_plan') {
      const date = new Date(ctx.now);
      if (day === 'tomorrow') date.setDate(date.getDate() + 1);
      return summarizePlan(ctx.plans, date);
    }
    return { error: `Nieznana funkcja: ${name}` };
  } catch (e: any) {
    return { error: String(e?.message ?? e ?? 'Nieznany błąd') };
  }
}
