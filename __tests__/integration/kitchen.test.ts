/** Testy integracyjne: Kuchnia AI ↔ Gemini (fetch zamockowany) — modele zapasowe, limit, zapasowe przepisy, zdjęcie. */
import { GEMINI_MODELS, checkGeminiKey, generate, readFridgePhoto, suggestRecipes } from '../../src/kitchen/gemini';
import { getRecipes } from '../../src/kitchen/kitchen';
import { DEFAULT_PREFS } from '../../src/kitchen/types';

const reply = (obj: unknown) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] });

const recipesReply = reply({
  recipes: [{ name: 'Omlet ze szpinakiem', minutes: 12, uses: ['jajka', 'szpinak'], missing: [], steps: ['Roztrzep', 'Usmaż'] }],
});

type Res = { status: number; body: any };
function fetchSeq(...responses: Res[]) {
  const calls: { url: string; init: any }[] = [];
  const fn = jest.fn(async (url: string, init: any) => {
    calls.push({ url, init });
    const r = responses[Math.min(calls.length - 1, responses.length - 1)];
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body } as any;
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe('zapytanie do Gemini', () => {
  test('klucz w nagłówku, nie w adresie; schemat JSON w generationConfig', async () => {
    const { fn, calls } = fetchSeq({ status: 200, body: recipesReply });
    const r = await suggestRecipes('AIza-test', { fridge: ['jajka', 'szpinak'], prefs: DEFAULT_PREFS, maxMinutes: 15 }, fn);
    expect(r[0].name).toBe('Omlet ze szpinakiem');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODELS[0]}:generateContent`);
    expect(calls[0].url).not.toContain('AIza-test');
    expect(calls[0].init.headers['x-goog-api-key']).toBe('AIza-test');
    const body = JSON.parse(calls[0].init.body);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseJsonSchema.required).toEqual(['recipes']);
  });

  test('limit (429) na pierwszym modelu → drugi model', async () => {
    const { fn, calls } = fetchSeq({ status: 429, body: { error: { code: 429 } } }, { status: 200, body: recipesReply });
    await suggestRecipes('k', { fridge: ['jajka'], prefs: DEFAULT_PREFS, maxMinutes: 15 }, fn);
    expect(calls.map(c => c.url.split('/models/')[1])).toEqual(GEMINI_MODELS.map(m => `${m}:generateContent`));
  });

  test('zły klucz nie próbuje kolejnych modeli', async () => {
    const { fn, calls } = fetchSeq({ status: 400, body: { error: { message: 'API key not valid', details: [{ reason: 'API_KEY_INVALID' }] } } });
    await expect(generate('zly', [{ text: 'x' }], {}, { fetchImpl: fn })).rejects.toMatchObject({ code: 'key' });
    expect(calls).toHaveLength(1);
  });

  test('brak sieci → GeminiError(network)', async () => {
    const fn = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await expect(generate('k', [{ text: 'x' }], {}, { fetchImpl: fn, models: ['m'] })).rejects.toMatchObject({ code: 'network' });
  });

  test('zdjęcie lodówki idzie jako inline_data i wraca jako lista produktów', async () => {
    const { fn, calls } = fetchSeq({ status: 200, body: reply({ items: ['Jajka', 'mleko', 'jajka'] }) });
    const items = await readFridgePhoto('k', 'BASE64DATA', 'image/jpeg', fn);
    expect(items).toEqual(['jajka', 'mleko']);
    const parts = JSON.parse(calls[0].init.body).contents[0].parts;
    expect(parts[1]).toEqual({ inline_data: { mime_type: 'image/jpeg', data: 'BASE64DATA' } });
  });

  test('sprawdzenie klucza nie wywołuje generowania', async () => {
    const { fn, calls } = fetchSeq({ status: 200, body: { displayName: 'Gemini Flash' } });
    expect(await checkGeminiKey('k', fn)).toContain('Gemini Flash');
    expect(calls[0].url).not.toContain('generateContent');
  });
});

describe('getRecipes — wybór źródła', () => {
  test('bez klucza → wbudowana lista, bez zapytań do sieci', async () => {
    const { fn, calls } = fetchSeq({ status: 200, body: recipesReply });
    const r = await getRecipes({ fridge: ['jajka', 'chleb'], prefs: DEFAULT_PREFS, maxMinutes: 15, fetchImpl: fn });
    expect(r.source).toBe('local');
    expect(r.recipes.length).toBeGreaterThan(0);
    expect(r.notice).toContain('Bez klucza');
    expect(calls).toHaveLength(0);
  });

  test('z kluczem → Gemini', async () => {
    const { fn } = fetchSeq({ status: 200, body: recipesReply });
    const r = await getRecipes({ apiKey: 'k', fridge: ['jajka'], prefs: DEFAULT_PREFS, maxMinutes: 15, fetchImpl: fn });
    expect(r).toMatchObject({ source: 'ai', recipes: [{ name: 'Omlet ze szpinakiem' }] });
  });

  test('limit na obu modelach → wbudowana lista z komunikatem', async () => {
    const { fn, calls } = fetchSeq({ status: 429, body: {} });
    const r = await getRecipes({ apiKey: 'k', fridge: ['jajka'], prefs: DEFAULT_PREFS, maxMinutes: 15, fetchImpl: fn });
    expect(calls).toHaveLength(GEMINI_MODELS.length);
    expect(r.source).toBe('local');
    expect(r.notice).toContain('limit');
  });

  test('model zwraca śmieci → wbudowana lista', async () => {
    const { fn } = fetchSeq({ status: 200, body: { candidates: [{ content: { parts: [{ text: 'Oto przepis: omlet!' }] } }] } });
    const r = await getRecipes({ apiKey: 'k', fridge: ['jajka'], prefs: DEFAULT_PREFS, maxMinutes: 15, fetchImpl: fn });
    expect(r.source).toBe('local');
  });

  test('pusta lodówka → bez zapytań i z podpowiedzią', async () => {
    const { fn, calls } = fetchSeq({ status: 200, body: recipesReply });
    const r = await getRecipes({ apiKey: 'k', fridge: [], prefs: DEFAULT_PREFS, maxMinutes: 15, fetchImpl: fn });
    expect(r.recipes).toEqual([]);
    expect(r.notice).toContain('pusta');
    expect(calls).toHaveLength(0);
  });
});
