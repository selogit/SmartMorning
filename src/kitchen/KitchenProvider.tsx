import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createStore, isRecord } from '../shared/store';
import { useApiKeys } from '../settings/KeysProvider';
import { readFridgePhoto } from './gemini';
import { addItems as mergeItems, cacheValid, dayKey, getRecipes, inputKey } from './kitchen';
import { DEFAULT_PREFS, KitchenPrefs, KitchenResult } from './types';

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

const kitchenStore = createStore<Partial<Stored>>('kitchen', 'kuchnia', isRecord);
const resultStore = createStore<KitchenResult>('kitchen-cache', 'przepisy na dziś', isRecord, { cacheOnly: true });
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
    const loadData = kitchenStore.loadOrNull().then(saved => {
      if (!saved) return;
      const next = { fridge: saved.fridge ?? [], prefs: { ...DEFAULT_PREFS, ...saved.prefs } };
      dataRef.current = next;
      setData(next);
    });
    const loadResult = resultStore.loadOrNull().then(saved => {
      if (saved?.date === dayKey()) setResult(saved);
    });
    Promise.all([loadData, loadResult]).then(() => setLoaded(true));
  }, []);

  const persist = (next: Stored) => {
    dataRef.current = next;
    setData(next);
    kitchenStore.save(next);
  };

  const suggest = useCallback(async ({ maxMinutes, more = false }: { maxMinutes?: number; more?: boolean } = {}) => {
    if (inFlight.current) return;
    const { fridge, prefs } = dataRef.current;
    const minutes = maxMinutes ?? prefs.maxMinutes;
    const key = inputKey(fridge, prefs, minutes);
    const prev = resultRef.current;
    if (!more && cacheValid(prev, key) && (prev!.source === 'ai' || !keyRef.current)) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const exclude = more && prev && prev.inputKey === key ? prev.recipes.map(r => r.name) : undefined;
      const r = await getRecipes({ apiKey: keyRef.current, fridge, prefs, maxMinutes: minutes, exclude });
      const next: KitchenResult = { date: dayKey(), inputKey: key, at: Date.now(), ...r };
      setResult(next);
      if (next.recipes.length) resultStore.save(next);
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
