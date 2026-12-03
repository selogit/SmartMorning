
export type ApiKeyId = 'gemini' | 'plk' | 'ztm' | 'openMeteo';
export type ApiKeys = Partial<Record<ApiKeyId, string>>;

export const KEY_IDS: ApiKeyId[] = ['gemini', 'plk', 'ztm', 'openMeteo'];

export interface KeyInfo {
  id: ApiKeyId;
  label: string;
  usedBy: string;
  url: string;
  urlLabel: string;
  placeholder: string;
  optional?: boolean;
  hint?: string;
}

export const KEY_INFO: Record<ApiKeyId, KeyInfo> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    usedBy: 'Kuchnia AI — przepisy i zdjęcie lodówki',
    url: 'https://aistudio.google.com/apikey',
    urlLabel: 'aistudio.google.com/apikey',
    placeholder: 'AIza…',
    hint: 'Darmowy próg wystarcza na kilka zapytań dziennie. W darmowym progu Google może używać przesłanych danych do ulepszania usług.',
  },
  plk: {
    id: 'plk',
    label: 'PKP PLK',
    usedBy: 'Dojazd — pociągi i opóźnienia',
    url: 'https://pdp-api.plk-sa.pl/',
    urlLabel: 'pdp-api.plk-sa.pl',
    placeholder: 'klucz Otwartych Danych Kolejowych',
  },
  ztm: {
    id: 'ztm',
    label: 'ZTM Warszawa',
    usedBy: 'Dojazd — autobusy i tramwaje',
    url: 'https://dane.um.warszawa.pl/key-api',
    urlLabel: 'dane.um.warszawa.pl/key-api',
    placeholder: 'eyJ…',
  },
  openMeteo: {
    id: 'openMeteo',
    label: 'Open-Meteo',
    usedBy: 'Pogoda',
    url: 'https://open-meteo.com/en/pricing',
    urlLabel: 'open-meteo.com',
    placeholder: 'tylko plan komercyjny',
    optional: true,
    hint: 'Do użytku prywatnego klucz nie jest potrzebny. Z kluczem aplikacja korzysta z płatnego API (customer-api.open-meteo.com).',
  },
};

export const secureName = (id: ApiKeyId) => `apikey.${id}`;

export const MIGRATED_FLAG = 'api-keys-migrated';

export const cleanKey = (value?: string | null): string | undefined => {
  const t = value?.trim();
  return t ? t : undefined;
};

export const maskKey = (key: string) => (key.length <= 10 ? '••••' : `${key.slice(0, 4)}…${key.slice(-4)}`);

/** Klucz ZTM ze starego portalu (api.um.warszawa.pl) nie jest tokenem JWT. */
export const ztmLooksOld = (key?: string) => !!key && !key.trim().startsWith('eyJ');

export interface KeyStore {
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
  remove(name: string): Promise<void>;
}

export interface PlainStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export async function loadKeys(store: KeyStore): Promise<ApiKeys> {
  const out: ApiKeys = {};
  for (const id of KEY_IDS) {
    const v = cleanKey(await store.get(secureName(id)));
    if (v) out[id] = v;
  }
  return out;
}

export async function saveKey(store: KeyStore, id: ApiKeyId, value?: string): Promise<string | undefined> {
  const v = cleanKey(value);
  if (v) await store.set(secureName(id), v);
  else await store.remove(secureName(id));
  return v;
}

const parse = (raw: string | null): Record<string, any> | null => {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw);
    return j && typeof j === 'object' && !Array.isArray(j) ? j : null;
  } catch {
    return null;
  }
};

export function extractLegacyKeys(transitRaw: string | null, weatherRaw: string | null) {
  const keys: ApiKeys = {};
  let transit: string | null = null;
  let weather: string | null = null;

  const t = parse(transitRaw);
  if (t && ('plkKey' in t || 'ztmKey' in t)) {
    const plk = cleanKey(t.plkKey);
    const ztm = cleanKey(t.ztmKey);
    if (plk) keys.plk = plk;
    if (ztm) keys.ztm = ztm;
    const { plkKey: _p, ztmKey: _z, ...rest } = t;
    transit = JSON.stringify(rest);
  }

  const w = parse(weatherRaw);
  if (w && 'apiKey' in w) {
    const om = cleanKey(w.apiKey);
    if (om) keys.openMeteo = om;
    const { apiKey: _a, ...rest } = w;
    weather = JSON.stringify(rest);
  }

  return { keys, transit, weather };
}

/** Najpierw zapis do SecureStore, potem usunięcie ze starych miejsc — przerwanie w połowie niczego nie gubi. */
export async function migrateLegacyKeys(store: KeyStore, storage: PlainStorage): Promise<ApiKeys> {
  if ((await storage.getItem(MIGRATED_FLAG)) === '1') return {};
  const [transitRaw, weatherRaw] = await Promise.all([storage.getItem('transit'), storage.getItem('weather')]);
  const { keys, transit, weather } = extractLegacyKeys(transitRaw, weatherRaw);
  const moved: ApiKeys = {};
  for (const id of KEY_IDS) {
    const v = keys[id];
    if (!v) continue;
    if (!cleanKey(await store.get(secureName(id)))) {
      await store.set(secureName(id), v);
      moved[id] = v;
    }
  }
  if (transit !== null) await storage.setItem('transit', transit);
  if (weather !== null) await storage.setItem('weather', weather);
  await storage.setItem(MIGRATED_FLAG, '1');
  return moved;
}
