import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useApiKeys } from '../settings/KeysProvider';
import { readFridgePhoto } from './gemini';
import { addItems as mergeItems, cacheValid, dayKey, getRecipes, inputKey } from './kitchen';
import { DEFAULT_PREFS, KitchenPrefs, KitchenResult } from './types';

const KEY = 'kitchen';
const CACHE_KEY = 'kitchen-cache';

interface Stored {
  fridge: string[];
  prefs: KitchenPrefs;
}

interface KitchenContextValue extends Stored {
  loaded: boolean;
  result: KitchenResult | null;
  loading: boolean;
  setFridge: (items: string[]) => void;
  addItems: (text: string | string[]) => void;
  removeItem: (item: string) => void;
  setPrefs: (patch: Partial<KitchenPrefs>) => void;
  suggest: (opts?: { maxMinutes?: number; more?: boolean }) => Promise<void>;
  scanPhoto: (base64: string) => Promise<string[]>;
  hasAiKey: boolean;
}

const KitchenContext = createContext<KitchenContextValue | null>(null);

export function useKitchen() {
  const ctx = useContext(KitchenContext);
  if (!ctx) throw new Error('useKitchen musi być użyte wewnątrz <KitchenProvider>');
  return ctx;
}

export function KitchenProvider({ children }: { children: React.ReactNode }) {
  const { keys } = useApiKeys();
  const [data, setData] = useState<Stored>({ fridge: [], prefs: DEFAULT_PREFS });
  const [loaded, setLoaded] = useState(false);
  const [result, setResult] = useState<KitchenResult | null>(null);
  const [loading, setLoading] = useState(false);
  const dataRef = useRef(data);
  dataRef.current = data;
  const resultRef = useRef(result);
  resultRef.current = result;
  const keyRef = useRef(keys.gemini);
  keyRef.current = keys.gemini;
  const inFlight = useRef(false);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(CACHE_KEY)])
      .then(([raw, cache]) => {
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<Stored>;
          const next = { fridge: parsed.fridge ?? [], prefs: { ...DEFAULT_PREFS, ...parsed.prefs } };
          dataRef.current = next;
          setData(next);
        }
        if (cache) {
          const c = JSON.parse(cache) as KitchenResult;
          if (c.date === dayKey()) setResult(c);
        }
      })
      .catch(e => console.warn('Nie udało się wczytać kuchni', e))
      .finally(() => setLoaded(true));
  }, []);

  const persist = (next: Stored) => {
    dataRef.current = next;
    setData(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(e => console.warn('Nie udało się zapisać kuchni', e));
  };

  const suggest = useCallback(async ({ maxMinutes, more = false }: { maxMinutes?: number; more?: boolean } = {}) => {
    if (inFlight.current) return;
    const { fridge, prefs } = dataRef.current;
    const minutes = maxMinutes ?? prefs.maxMinutes;
    const key = inputKey(fridge, prefs, minutes);
    const prev = resultRef.current;
    // Ten sam dzień i te same dane — bez nowego zapytania do Gemini.
    if (!more && cacheValid(prev, key) && (prev!.source === 'ai' || !keyRef.current)) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const exclude = more && prev && prev.inputKey === key ? prev.recipes.map(r => r.name) : undefined;
      const r = await getRecipes({ apiKey: keyRef.current, fridge, prefs, maxMinutes: minutes, exclude });
      const next: KitchenResult = { date: dayKey(), inputKey: key, at: Date.now(), ...r };
      setResult(next);
      if (next.recipes.length) AsyncStorage.setItem(CACHE_KEY, JSON.stringify(next)).catch(() => {});
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  const scanPhoto = useCallback(async (base64: string) => {
    const key = keyRef.current;
    if (!key) throw new Error('Zdjęcie rozpoznaje Gemini — najpierw dodaj klucz API.');
    return readFridgePhoto(key, base64);
  }, []);

  const value: KitchenContextValue = {
    ...data,
    loaded,
    result,
    loading,
    setFridge: items => persist({ ...dataRef.current, fridge: mergeItems([], items) }),
    addItems: text => persist({ ...dataRef.current, fridge: mergeItems(dataRef.current.fridge, text) }),
    removeItem: item => persist({ ...dataRef.current, fridge: dataRef.current.fridge.filter(i => i !== item) }),
    setPrefs: patch => persist({ ...dataRef.current, prefs: { ...dataRef.current.prefs, ...patch } }),
    suggest,
    scanPhoto,
    hasAiKey: !!keys.gemini,
  };

  return <KitchenContext.Provider value={value}>{children}</KitchenContext.Provider>;
}
