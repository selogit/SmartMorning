import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { ApiKeyId, ApiKeys, KeyStore, loadKeys, migrateLegacyKeys, saveKey } from './keys';

/** SecureStore: szyfrowanie kluczem z Android Keystore, bez kopii zapasowej. */
const secure: KeyStore = {
  get: name => SecureStore.getItemAsync(name),
  set: (name, value) => SecureStore.setItemAsync(name, value),
  remove: name => SecureStore.deleteItemAsync(name),
};

interface KeysContextValue {
  keys: ApiKeys;
  loaded: boolean;
  setKey: (id: ApiKeyId, value?: string) => Promise<void>;
}

const KeysContext = createContext<KeysContextValue | null>(null);

export function useApiKeys() {
  const ctx = useContext(KeysContext);
  if (!ctx) throw new Error('useApiKeys musi być użyte wewnątrz <KeysProvider>');
  return ctx;
}

export function KeysProvider({ children }: { children: React.ReactNode }) {
  const [keys, setKeys] = useState<ApiKeys>({});
  const [loaded, setLoaded] = useState(false);
  const keysRef = useRef(keys);
  keysRef.current = keys;

  useEffect(() => {
    migrateLegacyKeys(secure, AsyncStorage)
      .catch(e => console.warn('Nie udało się przenieść kluczy API', e))
      .then(() => loadKeys(secure))
      .then(setKeys)
      .catch(e => console.warn('Nie udało się wczytać kluczy API', e))
      .finally(() => setLoaded(true));
  }, []);

  const setKey = useCallback(async (id: ApiKeyId, value?: string) => {
    const saved = await saveKey(secure, id, value);
    const next = { ...keysRef.current };
    if (saved) next[id] = saved;
    else delete next[id];
    keysRef.current = next;
    setKeys(next);
  }, []);

  return <KeysContext.Provider value={{ keys, loaded, setKey }}>{children}</KeysContext.Provider>;
}
