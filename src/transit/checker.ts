import { dayKey } from '../shared/dates';
import { PlannedTrain, PlkDisruption, TrainLive, disruptionsAt, liveAtStation, trainsBetween } from './plk';
import { VehicleType, ZtmDeparture, ZtmVehicle, departures, fleet, vehicleType } from './ztm';
import { pickTrain, trainStatus, ztmStatus } from './status';
import { TrainTrip, Trip, TripStatus, ZtmTrip } from './types';

const LIVE_MIN_MS = 2 * 60 * 1000;
const ALERTS_MIN_MS = 10 * 60 * 1000;

export interface DayCache {
  date: string;
  trains: Record<string, PlannedTrain[]>;
  ztm: Record<string, ZtmDeparture[]>;
}

export interface TransitQuery {
  trips: Trip[];
  plkKey?: string;
  ztmKey?: string;
  force: boolean;
  now?: Date;
}

const emptyCache = (now: Date): DayCache => ({ date: dayKey(now), trains: {}, ztm: {} });

const failed = (trip: Trip, error: string, now: Date): TripStatus => ({
  tripId: trip.id,
  headline: '—',
  tone: 'unknown',
  detail: error,
  error,
  checkedAt: now.getTime(),
});

export function createTransitChecker(saveCache: (cache: DayCache) => void) {
  let cache = emptyCache(new Date());
  let live: { at: number; byStation: Record<number, Map<string, TrainLive>> } = { at: 0, byStation: {} };
  let alerts: { at: number; key: string; list: PlkDisruption[] } = { at: 0, key: '', list: [] };

  const timetable = async <T>(group: Record<string, T[]>, key: string, load: () => Promise<T[]>): Promise<T[]> => {
    if (group[key]?.length) return group[key];
    const rows = await load();
    if (rows.length) {
      group[key] = rows;
      saveCache(cache);
    }
    return rows;
  };

  const refreshAlerts = async (trips: TrainTrip[], key: string, force: boolean, now: number) => {
    const stationIds = [...new Set(trips.flatMap(t => [t.fromId, t.toId]))].sort((a, b) => a - b);
    const alertKey = stationIds.join(',');
    if (!force && alertKey === alerts.key && now - alerts.at <= ALERTS_MIN_MS) return;
    try {
      alerts = { at: now, key: alertKey, list: await disruptionsAt(stationIds, key) };
    } catch (e) {
      console.warn('Utrudnienia PLK niedostępne', e);
    }
  };

  const checkTrain = async (trip: TrainTrip, key: string, now: Date) => {
    const planned = await timetable(cache.trains, `${trip.fromId}-${trip.toId}`, () =>
      trainsBetween(trip.fromId, trip.toId, cache.date, key)
    );
    const station = (live.byStation[trip.fromId] ??= await liveAtStation(trip.fromId, key));
    const train = pickTrain(planned, trip.time);
    const current = train && (station.get(train.key) ?? (train.altKey ? station.get(train.altKey) : undefined));
    return trainStatus(trip, train, current, alerts.list, now);
  };

  const checkZtm = async (trip: ZtmTrip, key: string, now: Date, positions: (type: VehicleType) => Promise<ZtmVehicle[] | null>) => {
    const planned = await timetable(cache.ztm, `${trip.stopId}-${trip.stopNr}-${trip.line}`, () =>
      departures(trip.stopId, trip.stopNr, trip.line, key)
    );
    const all = await positions(vehicleType(trip.line));
    return ztmStatus(trip, planned, all && all.filter(v => v.line === trip.line.trim()), now);
  };

  const check = async ({ trips, plkKey, ztmKey, force, now = new Date() }: TransitQuery): Promise<Record<string, TripStatus>> => {
    if (cache.date !== dayKey(now)) cache = emptyCache(now);
    const result: Record<string, TripStatus> = {};
    const attempt = async (trip: Trip, run: () => Promise<TripStatus>, fallback: string) => {
      try {
        result[trip.id] = await run();
      } catch (e: any) {
        result[trip.id] = failed(trip, e?.message ?? fallback, now);
      }
    };

    const trains = trips.filter((t): t is TrainTrip => t.kind === 'train');
    if (trains.length && plkKey) {
      if (force || now.getTime() - live.at >= LIVE_MIN_MS) live = { at: now.getTime(), byStation: {} };
      await refreshAlerts(trains, plkKey, force, now.getTime());
      for (const trip of trains) {
        await attempt(trip, () => checkTrain(trip, plkKey, now), 'Nie udało się sprawdzić pociągu');
      }
    } else {
      trains.forEach(t => (result[t.id] = failed(t, 'Dodaj klucz PLK w Ustawieniach → Klucze API', now)));
    }

    const buses = trips.filter((t): t is ZtmTrip => t.kind === 'ztm');
    if (buses.length && ztmKey) {
      const byType: Partial<Record<VehicleType, Promise<ZtmVehicle[] | null>>> = {};
      const positions = (type: VehicleType) => (byType[type] ??= fleet(type, ztmKey).catch(() => null));
      for (const trip of buses) {
        await attempt(trip, () => checkZtm(trip, ztmKey, now, positions), 'Nie udało się sprawdzić odjazdów');
      }
    } else {
      buses.forEach(t => (result[t.id] = failed(t, 'Dodaj klucz ZTM (dane.um.warszawa.pl) w Ustawieniach → Klucze API', now)));
    }
    return result;
  };

  return {
    check,
    restore: (saved: DayCache, now: Date = new Date()) => {
      if (saved.date === dayKey(now)) cache = { ...emptyCache(now), ...saved };
    },
    forgetLive: () => {
      live = { at: 0, byStation: {} };
    },
  };
}
