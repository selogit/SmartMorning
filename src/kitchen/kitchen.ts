import { GeminiError, normalizeItems, suggestRecipes } from './gemini';
import { matchLocal } from './localRecipes';
import { dayKey } from '../shared/dates';
import { KitchenPrefs, KitchenResult, Recipe, RecipeSource } from './types';

export { dayKey };

export function inputKey(fridge: string[], prefs: KitchenPrefs, maxMinutes: number): string {
  const items = [...fridge].map(i => i.toLowerCase().trim()).sort();
  return JSON.stringify([items, prefs.diet ?? '', prefs.avoid ?? '', prefs.count, maxMinutes]);
}

export const cacheValid = (cached: KitchenResult | null, key: string, now = new Date()) =>
  !!cached && cached.date === dayKey(now) && cached.inputKey === key && cached.recipes.length > 0;

export function addItems(fridge: string[], text: string | string[]): string[] {
  const incoming = Array.isArray(text) ? text : text.split(/[,;\n]+/);
  return normalizeItems([...fridge, ...incoming]);
}

export function noticeFor(e: unknown): string {
  if (e instanceof GeminiError) {
    switch (e.code) {
      case 'limit':
        return 'Skończył się dzienny limit Gemini — pokazuję przepisy z wbudowanej listy.';
      case 'key':
        return 'Klucz Gemini nie działa — sprawdź go w Ustawieniach. Pokazuję przepisy z wbudowanej listy.';
      case 'network':
        return 'Brak połączenia z Gemini — pokazuję przepisy z wbudowanej listy.';
      default:
        return `${e.message} — pokazuję przepisy z wbudowanej listy.`;
    }
  }
  return 'Gemini niedostępny — pokazuję przepisy z wbudowanej listy.';
}

export interface RecipeQuery {
  apiKey?: string;
  fridge: string[];
  prefs: KitchenPrefs;
  maxMinutes: number;
  exclude?: string[];
  fetchImpl?: typeof fetch;
}

export async function getRecipes(q: RecipeQuery): Promise<{ recipes: Recipe[]; source: RecipeSource; notice?: string }> {
  const local = (notice?: string) => {
    const recipes = matchLocal(q.fridge, { maxMinutes: q.maxMinutes, count: q.prefs.count, diet: q.prefs.diet, avoid: q.prefs.avoid, exclude: q.exclude });
    const caution = q.prefs.avoid?.trim() ? 'Pominięte składniki rozpoznaję po nazwie, więc sprawdź przepis.' : '';
    const shown = [notice, caution].filter(Boolean).join(' ') || undefined;
    return {
      recipes,
      source: 'local' as const,
      notice: recipes.length ? shown : `${notice ? `${notice} ` : ''}Nic z wbudowanej listy nie pasuje — dodaj więcej produktów.`.trim(),
    };
  };

  if (q.fridge.length === 0) return { recipes: [], source: 'local', notice: 'Lodówka jest pusta — dodaj produkty albo zrób zdjęcie.' };
  if (!q.apiKey) return local('Bez klucza Gemini — przepisy z wbudowanej listy. Klucz dodasz w Ustawieniach.');
  try {
    const recipes = await suggestRecipes(q.apiKey, { fridge: q.fridge, prefs: q.prefs, maxMinutes: q.maxMinutes, exclude: q.exclude }, q.fetchImpl);
    return { recipes, source: 'ai' };
  } catch (e) {
    return local(noticeFor(e));
  }
}
