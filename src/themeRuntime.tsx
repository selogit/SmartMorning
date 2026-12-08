import React, { createContext, useContext, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ACCENTS, YELLOW, setAccentValue } from './theme';

type Sheet = Record<string, Record<string, unknown>>;
const sheets: Sheet[] = [];
const sheetApi = StyleSheet as unknown as { create: (obj: Sheet) => Sheet };
sheetApi.create = (obj: Sheet) => {
  sheets.push(obj);
  return obj;
};

const KEY = 'accent';
let current = YELLOW;

export function applyAccent(color: string) {
  const from = current.toUpperCase();
  if (from === color.toUpperCase()) return;
  for (const sheet of sheets) {
    if (Object.isFrozen(sheet)) continue;
    for (const [name, style] of Object.entries(sheet)) {
      if (!style || typeof style !== 'object' || Array.isArray(style)) continue;
      let copy: Record<string, unknown> | null = null;
      for (const [k, v] of Object.entries(style)) {
        if (typeof v === 'string' && v.toUpperCase() === from) {
          copy = copy ?? { ...style };
          copy[k] = color;
        }
      }
      if (copy) sheet[name] = copy;
    }
  }
  current = color;
  setAccentValue(color);
}

interface ThemeValue {
  accent: string;
  setAccent: (color: string) => void;
}

const ThemeContext = createContext<ThemeValue>({ accent: YELLOW, setAccent: () => {} });
export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [accent, setAccentState] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then(saved => {
        if (saved && ACCENTS.some(a => a.color === saved)) applyAccent(saved);
      })
      .catch(() => {})
      .finally(() => setAccentState(current));
  }, []);

  const setAccent = (color: string) => {
    applyAccent(color);
    setAccentState(color);
    AsyncStorage.setItem(KEY, color).catch(() => {});
  };

  if (accent === null) return null;
  return <ThemeContext.Provider value={{ accent, setAccent }}>{children}</ThemeContext.Provider>;
}
