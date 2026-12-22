import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { coalesced } from '../shared/coalesce';
import { createStore, isRecord } from '../shared/store';
import { DayCache, createTransitChecker } from './checker';
import { ZtmStop, fetchStops } from './ztm';
import { TransitSettings, Trip, TripStatus } from './types';
import { useApiKeys } from '../settings/KeysProvider';

const STOPS_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

type SavedStop = [string, string, string, number?, number?, string?];

const settingsStore = createStore<Partial<TransitSettings> & { plkKey?: string; ztmKey?: string }>('transit', 'dojazdy', isRecord);
const cacheStore = createStore<DayCache>('transit-cache', 'rozkłady jazdy', isRecord, { cacheOnly: true });
const stopsStore = createStore<{ at: number; stops: SavedStop[] }>('transit-stops', 'przystanki', isRecord, { cacheOnly: true });
const checker = createTransitChecker(cache => {
  cacheStore.save(cache);
});

interface TransitContextValue {
  settings: TransitSettings;
  addTrip: (trip: Trip) => void;
  removeTrip: (id: string) => void;
  statuses: Record<string, TripStatus>;
  refreshing: boolean;
  lastRefresh: number | null;
  refresh: (force?: boolean) => Promise<void>;
  loadStops: () => Promise<ZtmStop[]>;
}

const TransitContext = createContext<TransitContextValue | null>(null);

export function useTransit() {
  const ctx = useContext(TransitContext);
  if (!ctx) throw new Error('useTransit musi być użyte wewnątrz <TransitProvider>');
  return ctx;
}

export const newTripId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function TransitProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<TransitSettings>({ trips: [] });
  const [statuses, setStatuses] = useState<Record<string, TripStatus>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<number | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const stopsMemo = useRef<ZtmStop[] | null>(null);
  const { keys, loaded: keysLoaded } = useApiKeys();
  const keysRef = useRef(keys);
  keysRef.current = keys;
  const keysLoadedRef = useRef(keysLoaded);
  keysLoadedRef.current = keysLoaded;
  const pending = useRef(false);

  useEffect(() => {
    settingsStore.loadOrNull().then(saved => {
      if (!saved) return;
      const { plkKey: _p, ztmKey: _z, ...rest } = saved;
      const next = { ...rest, trips: rest.trips ?? [] };
      settingsRef.current = next;
      setSettings(next);
    });
    cacheStore.loadOrNull().then(saved => {
      if (saved) checker.restore(saved);
    });
  }, []);

  const persist = (next: TransitSettings) => {
    settingsRef.current = next;
    setSettings(next);
    settingsStore.save(next);
  };

  const [refresh] = useState(() =>
    coalesced(async force => {
      if (!keysLoadedRef.current) {
        pending.current = true;
        return;
      }
      const { trips } = settingsRef.current;
      if (trips.length === 0) return;
      const { plk: plkKey, ztm: ztmKey } = keysRef.current;
      setRefreshing(true);
      try {
        const now = new Date();
        const result = await checker.check({ trips, plkKey, ztmKey, force, now });
        const wanted = new Set(settingsRef.current.trips.map(t => t.id));
        setStatuses(prev => Object.fromEntries(Object.entries({ ...prev, ...result }).filter(([id]) => wanted.has(id))));
        setLastRefresh(now.getTime());
      } finally {
        setRefreshing(false);
      }
    })
  );

  const keySig = `${keys.plk ?? ''}|${keys.ztm ?? ''}`;
  const lastSig = useRef<string | null>(null);
  useEffect(() => {
    if (!keysLoaded) return;
    const changed = lastSig.current !== null && lastSig.current !== keySig;
    lastSig.current = keySig;
    if (changed) checker.forgetLive();
    if (pending.current || (changed && settingsRef.current.trips.length)) {
      pending.current = false;
      refresh(true);
    }
  }, [keysLoaded, keySig, refresh]);

  const loadStops = useCallback(async () => {
    if (stopsMemo.current) return stopsMemo.current;
    const saved = await stopsStore.loadOrNull();
    if (saved?.stops?.length && Date.now() - saved.at < STOPS_MAX_AGE_MS) {
      stopsMemo.current = saved.stops.map(([id, nr, name, lat, lon, dir]) => ({ id, nr, name, lat, lon, dir }));
      return stopsMemo.current;
    }
    const key = keysRef.current.ztm;
    if (!key) throw new Error('Najpierw dodaj klucz ZTM w Ustawieniach → Klucze API');
    const stops = await fetchStops(key);
    stopsMemo.current = stops;
    stopsStore.save({ at: Date.now(), stops: stops.map(s => [s.id, s.nr, s.name, s.lat, s.lon, s.dir]) });
    return stops;
  }, []);

  const value: TransitContextValue = {
    settings,
    addTrip: trip => persist({ ...settingsRef.current, trips: [...settingsRef.current.trips, trip] }),
    removeTrip: id => {
      persist({ ...settingsRef.current, trips: settingsRef.current.trips.filter(t => t.id !== id) });
      setStatuses(prev => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
    statuses,
    refreshing,
    lastRefresh,
    refresh,
    loadStops,
  };

  return <TransitContext.Provider value={value}>{children}</TransitContext.Provider>;
}

