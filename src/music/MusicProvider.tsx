import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createStore, isRecord } from '../shared/store';
import { ServiceId, detectService } from './services';

export interface MusicItem {
  id: string;
  name: string;
  url: string;
  service: ServiceId;
}

interface Stored {
  service: ServiceId;
  items: MusicItem[];
  defaultId?: string;
}

interface MusicContextValue extends Stored {
  setService: (s: ServiceId) => void;
  addItem: (name: string, url: string) => MusicItem;
  removeItem: (id: string) => void;
  setDefault: (id: string) => void;
}

const musicStore = createStore<Partial<Stored>>('music', 'muzyka', isRecord);
const MusicContext = createContext<MusicContextValue | null>(null);

export function useMusic() {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error('useMusic musi być użyte wewnątrz <MusicProvider>');
  return ctx;
}

export function MusicProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Stored>({ service: 'spotify', items: [] });

  const dataRef = useRef(data);

  useEffect(() => {
    musicStore.loadOrNull().then(saved => {
      if (!saved) return;
      dataRef.current = { ...dataRef.current, ...saved };
      setData(dataRef.current);
    });
  }, []);

  const update = (fn: (d: Stored) => Stored) => {
    dataRef.current = fn(dataRef.current);
    setData(dataRef.current);
    musicStore.save(dataRef.current);
  };

  const addItem = (name: string, url: string) => {
    const item: MusicItem = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      url: url.trim(),
      service: detectService(url),
    };
    update(d => ({ ...d, items: [...d.items, item], defaultId: d.defaultId ?? item.id }));
    return item;
  };

  const removeItem = (id: string) =>
    update(d => {
      const items = d.items.filter(i => i.id !== id);
      return { ...d, items, defaultId: d.defaultId === id ? items[0]?.id : d.defaultId };
    });

  return (
    <MusicContext.Provider
      value={{
        ...data,
        setService: service => update(d => ({ ...d, service })),
        addItem,
        removeItem,
        setDefault: id => update(d => ({ ...d, defaultId: id })),
      }}
    >
      {children}
    </MusicContext.Provider>
  );
}
