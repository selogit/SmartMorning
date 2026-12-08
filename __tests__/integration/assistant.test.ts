/** Testy integracyjne: pętla function calling z Gemini (fetch zamockowany — bez prawdziwych zapytań). */
import { askWithTools, systemPrompt } from '../../src/assistant/agent';
import { TOOL_DECLARATIONS } from '../../src/assistant/tools';
import { GEMINI_MODELS, GeminiError } from '../../src/kitchen/gemini';

type Res = { status: number; body: any };

/** Mock fetch: kolejne odpowiedzi + zapis wysłanych zapytań (body już sparsowane). */
function fetchSeq(...responses: Res[]) {
  const calls: { url: string; init: any; body: any }[] = [];
  const fn = jest.fn(async (url: string, init: any) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    const r = responses[Math.min(calls.length - 1, responses.length - 1)];
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body } as any;
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

const ok = (parts: object[]): Res => ({ status: 200, body: { candidates: [{ content: { role: 'model', parts } }] } });
const text = (t: string) => ok([{ text: t }]);
const call = (name: string, args: object, extra: object = {}) => ({ functionCall: { name, args }, ...extra });

const now = new Date(2026, 11, 8, 7, 5);
const weather = { place: 'Kraków', day: { min: 1, max: 6, precipProbabilityMax: 80 } };
const plan = { planName: 'Dzień roboczy', steps: [{ order: 1, title: 'Pobudka', time: '06:30' }] };

const runner = () =>
  jest.fn(async (name: string, _args: Record<string, unknown>) => {
    if (name === 'get_weather') return weather;
    if (name === 'get_day_plan') return plan;
    return { error: `Nieznana funkcja: ${name}` };
  });

describe('bez wywołania funkcji', () => {
  test('model odpowiada od razu — jedno zapytanie, funkcje nie są uruchamiane', async () => {
    const { fn, calls } = fetchSeq(text('Dzień dobry! W czym pomóc?'));
    const run = runner();
    const r = await askWithTools('AIza-test', 'Cześć', TOOL_DECLARATIONS, run, { fetchImpl: fn, now });
    expect(r).toEqual({ text: 'Dzień dobry! W czym pomóc?', calls: [], model: GEMINI_MODELS[0] });
    expect(run).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });

  test('zapytanie zawiera opisy funkcji, instrukcję systemową i klucz tylko w nagłówku', async () => {
    const { fn, calls } = fetchSeq(text('OK'));
    await askWithTools('AIza-test', 'Pytanie', TOOL_DECLARATIONS, runner(), { fetchImpl: fn, now });
    const { url, init, body } = calls[0];
    expect(url).toBe(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODELS[0]}:generateContent`);
    expect(url).not.toContain('AIza-test');
    expect(init.headers['x-goog-api-key']).toBe('AIza-test');
    expect(body.tools).toEqual([{ functionDeclarations: TOOL_DECLARATIONS }]);
    expect(body.toolConfig).toBeUndefined();
    expect(body.systemInstruction.parts[0].text).toBe(systemPrompt(now));
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'Pytanie' }] }]);
  });
});

describe('pętla function calling', () => {
  test('model woła get_weather → dostaje wynik → dopiero wtedy odpowiada', async () => {
    const modelTurn = [call('get_weather', { day: 'today' }, { thoughtSignature: 'sig-1' })];
    const { fn, calls } = fetchSeq(ok(modelTurn), text('Weź parasol, rano 80% szans na deszcz.'));
    const run = runner();

    const r = await askWithTools('k', 'Czy wziąć parasol?', TOOL_DECLARATIONS, run, { fetchImpl: fn, now });

    expect(run).toHaveBeenCalledWith('get_weather', { day: 'today' });
    expect(r.text).toBe('Weź parasol, rano 80% szans na deszcz.');
    expect(r.calls).toEqual([{ name: 'get_weather', args: { day: 'today' }, ok: true }]);
    expect(calls).toHaveLength(2);

    // Drugie zapytanie: pytanie, tura modelu bez zmian (z podpisem), wynik funkcji.
    expect(calls[1].body.contents).toEqual([
      { role: 'user', parts: [{ text: 'Czy wziąć parasol?' }] },
      { role: 'model', parts: modelTurn },
      { role: 'user', parts: [{ functionResponse: { name: 'get_weather', response: weather } }] },
    ]);
  });

  test('dwie funkcje w jednej turze → dwie odpowiedzi w jednej wiadomości, z id wywołań', async () => {
    const { fn, calls } = fetchSeq(
      ok([
        { functionCall: { id: 'c1', name: 'get_weather', args: { day: 'tomorrow' } } },
        { functionCall: { id: 'c2', name: 'get_day_plan', args: { day: 'tomorrow' } } },
      ]),
      text('Jutro wstajesz o 6:30, będzie mroźno.')
    );
    const r = await askWithTools('k', 'Jak jutro?', TOOL_DECLARATIONS, runner(), { fetchImpl: fn, now });
    expect(r.calls.map(c => c.name)).toEqual(['get_weather', 'get_day_plan']);
    expect(calls[1].body.contents[2]).toEqual({
      role: 'user',
      parts: [
        { functionResponse: { id: 'c1', name: 'get_weather', response: weather } },
        { functionResponse: { id: 'c2', name: 'get_day_plan', response: plan } },
      ],
    });
  });

  test('kilka rund: pogoda, potem plan, potem odpowiedź', async () => {
    const { fn, calls } = fetchSeq(
      ok([call('get_weather', { day: 'today' })]),
      ok([call('get_day_plan', { day: 'today' })]),
      text('Wyjdź o 7:00 z parasolem.')
    );
    const r = await askWithTools('k', 'O której wyjść?', TOOL_DECLARATIONS, runner(), { fetchImpl: fn, now });
    expect(r.text).toBe('Wyjdź o 7:00 z parasolem.');
    expect(r.calls.map(c => c.name)).toEqual(['get_weather', 'get_day_plan']);
    expect(calls).toHaveLength(3);
    expect(calls[2].body.contents).toHaveLength(5);
  });

  test('wyjątek w funkcji nie przerywa rozmowy — model dostaje { error }', async () => {
    const { fn, calls } = fetchSeq(ok([call('get_weather', { day: 'today' })]), text('Nie udało się pobrać pogody.'));
    const run = jest.fn(async () => {
      throw new Error('Serwer pogody nie odpowiada');
    });
    const r = await askWithTools('k', 'Pogoda?', TOOL_DECLARATIONS, run, { fetchImpl: fn, now });
    expect(r.calls).toEqual([{ name: 'get_weather', args: { day: 'today' }, ok: false }]);
    expect(calls[1].body.contents[2].parts[0].functionResponse.response).toEqual({ error: 'Serwer pogody nie odpowiada' });
  });

  test('nieznana funkcja → błąd odesłany do modelu, wywołanie oznaczone jako nieudane', async () => {
    const { fn } = fetchSeq(ok([call('delete_everything', {})]), text('Nie mogę tego zrobić.'));
    const r = await askWithTools('k', 'Usuń wszystko', TOOL_DECLARATIONS, runner(), { fetchImpl: fn, now });
    expect(r.calls).toEqual([{ name: 'delete_everything', args: {}, ok: false }]);
    expect(r.text).toBe('Nie mogę tego zrobić.');
  });

  test('brak args w functionCall → pusty obiekt', async () => {
    const { fn } = fetchSeq(ok([{ functionCall: { name: 'get_day_plan' } }]), text('OK'));
    const run = runner();
    await askWithTools('k', 'Plan?', TOOL_DECLARATIONS, run, { fetchImpl: fn, now });
    expect(run).toHaveBeenCalledWith('get_day_plan', {});
  });

  test('limit rund: po maxRounds funkcje są wyłączane (mode NONE) i model musi odpowiedzieć', async () => {
    const { fn, calls } = fetchSeq(
      ok([call('get_weather', { day: 'today' })]),
      ok([call('get_weather', { day: 'today' })]),
      text('Podsumowanie bez kolejnych wywołań.')
    );
    const run = runner();
    const r = await askWithTools('k', 'Pogoda?', TOOL_DECLARATIONS, run, { fetchImpl: fn, now, maxRounds: 2 });
    expect(run).toHaveBeenCalledTimes(2);
    expect(calls).toHaveLength(3);
    expect(calls[0].body.toolConfig).toBeUndefined();
    expect(calls[2].body.toolConfig).toEqual({ functionCallingConfig: { mode: 'NONE' } });
    expect(r.text).toBe('Podsumowanie bez kolejnych wywołań.');
  });

  test('pętla zawsze się kończy, nawet gdy model uparcie woła funkcje', async () => {
    const { fn, calls } = fetchSeq(ok([call('get_weather', { day: 'today' })]));
    await expect(
      askWithTools('k', 'Pogoda?', TOOL_DECLARATIONS, runner(), { fetchImpl: fn, now, maxRounds: 3 })
    ).rejects.toMatchObject({ code: 'format' });
    expect(calls).toHaveLength(4);
  });

  test('tekst „myśli” modelu nie trafia do odpowiedzi', async () => {
    const { fn } = fetchSeq(ok([{ text: 'Rozważam…', thought: true }, { text: 'Będzie słonecznie.' }]));
    const r = await askWithTools('k', 'Pogoda?', TOOL_DECLARATIONS, runner(), { fetchImpl: fn, now });
    expect(r.text).toBe('Będzie słonecznie.');
  });
});

describe('modele zapasowe i błędy', () => {
  test('limit (429) na pierwszym modelu → drugi model, i przy nim zostajemy w kolejnych rundach', async () => {
    const { fn, calls } = fetchSeq(
      { status: 429, body: {} },
      ok([call('get_weather', { day: 'today' })]),
      text('Gotowe.')
    );
    const r = await askWithTools('k', 'Pogoda?', TOOL_DECLARATIONS, runner(), { fetchImpl: fn, now });
    expect(r.model).toBe(GEMINI_MODELS[1]);
    expect(calls.map(c => c.url.split('/').pop())).toEqual([
      `${GEMINI_MODELS[0]}:generateContent`,
      `${GEMINI_MODELS[1]}:generateContent`,
      `${GEMINI_MODELS[1]}:generateContent`,
    ]);
  });

  test('zły klucz przerywa od razu, bez modeli zapasowych', async () => {
    const { fn, calls } = fetchSeq({ status: 400, body: { error: { message: 'API key not valid' } } });
    await expect(askWithTools('zly', 'Pogoda?', TOOL_DECLARATIONS, runner(), { fetchImpl: fn, now })).rejects.toMatchObject({
      code: 'key',
    });
    expect(calls).toHaveLength(1);
  });

  test('brak klucza i puste pytanie — bez zapytań do sieci', async () => {
    const { fn, calls } = fetchSeq(text('x'));
    await expect(askWithTools('  ', 'Pogoda?', TOOL_DECLARATIONS, runner(), { fetchImpl: fn })).rejects.toBeInstanceOf(GeminiError);
    await expect(askWithTools('k', ' \n ', TOOL_DECLARATIONS, runner(), { fetchImpl: fn })).rejects.toThrow('Wpisz pytanie');
    expect(calls).toHaveLength(0);
  });

  test('filtr treści → błąd blocked', async () => {
    const { fn } = fetchSeq({ status: 200, body: { promptFeedback: { blockReason: 'SAFETY' } } });
    await expect(askWithTools('k', 'x', TOOL_DECLARATIONS, runner(), { fetchImpl: fn, now })).rejects.toMatchObject({ code: 'blocked' });
  });

  test('pytanie oczyszczone z nowych linii i przycięte do 300 znaków', async () => {
    const { fn, calls } = fetchSeq(text('OK'));
    await askWithTools('k', `Linia 1\nLinia "2"\n${'a'.repeat(400)}`, TOOL_DECLARATIONS, runner(), { fetchImpl: fn, now });
    const q: string = calls[0].body.contents[0].parts[0].text;
    expect(q.startsWith('Linia 1 Linia 2 ')).toBe(true);
    expect(q).toHaveLength(300);
  });
});

test('instrukcja systemowa zna dzisiejszą datę i dzień tygodnia', () => {
  expect(systemPrompt(now)).toContain('wtorek, 2026-12-08, godzina 07:05');
});
