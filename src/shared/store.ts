import AsyncStorage from '@react-native-async-storage/async-storage';

export interface StoreProblem {
  label: string;
  kind: 'unavailable' | 'corrupted';
}

export const isList = (value: unknown) => Array.isArray(value);
export const isRecord = (value: unknown) => !!value && typeof value === 'object' && !Array.isArray(value);

const listeners = new Set<(problem: StoreProblem) => void>();

export function onStoreProblem(listener: (problem: StoreProblem) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const backupKey = (key: string) => `${key}-backup`;

export function createStore<T>(
  key: string,
  label: string,
  isValid: (value: unknown) => boolean = () => true,
  { cacheOnly = false }: { cacheOnly?: boolean } = {}
) {
  let blocked = false;
  let everLoaded = false;
  const report = (kind: StoreProblem['kind']) => {
    if (!cacheOnly) listeners.forEach(l => l({ label, kind }));
  };

  const parse = (raw: string): { value: T } | null => {
    try {
      const value = JSON.parse(raw);
      return isValid(value) ? { value } : null;
    } catch {
      return null;
    }
  };

  const load = async (): Promise<T | null> => {
    try {
      const raw = await AsyncStorage.getItem(key);
      const parsed = raw ? parse(raw) : null;
      if (raw && !parsed) {
        await AsyncStorage.setItem(backupKey(key), raw);
        console.warn(`Nieczytelne dane (${label}) — kopia zapisana w ${backupKey(key)}`);
        report('corrupted');
      }
      blocked = false;
      everLoaded = true;
      return parsed ? parsed.value : null;
    } catch (e) {
      blocked = !everLoaded;
      console.warn(`Nie udało się wczytać danych (${label})`, e);
      report('unavailable');
      throw e;
    }
  };

  const save = async (value: T): Promise<boolean> => {
    if (blocked) {
      console.warn(`Pominięto zapis (${label}) — wcześniejszy odczyt się nie udał`);
      return false;
    }
    try {
      await AsyncStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn(`Nie udało się zapisać danych (${label})`, e);
      return false;
    }
  };

  const loadOrNull = () => load().catch(() => null);

  return { load, loadOrNull, save };
}
