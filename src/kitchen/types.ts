export type RecipeSource = 'ai' | 'local';

export interface Recipe {
  name: string;
  minutes: number;
  uses: string[];
  missing: string[];
  steps: string[];
  tip?: string;
}

export interface KitchenPrefs {
  diet?: string;
  avoid?: string;
  maxMinutes: number;
  count: number;
}

export const DEFAULT_PREFS: KitchenPrefs = { maxMinutes: 15, count: 3 };

export const DIETS = ['wegetariańska', 'wegańska', 'bezglutenowa', 'bez laktozy', 'wysokobiałkowa'];
export const TIME_OPTIONS = [5, 10, 15, 20, 30];

export interface KitchenResult {
  date: string;
  inputKey: string;
  recipes: Recipe[];
  source: RecipeSource;
  at: number;
  notice?: string;
}
