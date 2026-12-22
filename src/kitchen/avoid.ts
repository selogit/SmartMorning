import { FORMS, Need, N, findItem, fold } from './ingredients';

const DAIRY_FOODS = [N.cheese, N.milk, N.yogurt, N.quark];
const MEAT_FOODS = [N.sausage, N.ham];

const GROUPS: Need[][] = [
  [{ label: 'nabiał', stems: ['nabial', 'laktoz', 'mleczn'] }, ...DAIRY_FOODS, N.butter],
  [{ label: 'gluten', stems: ['gluten', 'pszen', 'zboz'] }, N.bread, N.oats, N.cereal],
  [{ label: 'mięso', stems: ['mies'] }, ...MEAT_FOODS],
  [{ label: 'owoce', stems: ['owoc'] }, N.fruit, N.banana],
  [{ label: 'warzywa', stems: ['warzyw'] }, N.veg, N.tomato, N.onion, N.radish, N.chives],
];

const MIXED = new Set<Need>([N.fruit, N.veg]);
const SKIPPED = new Set(['bez', 'nie', 'oraz', 'lub', 'albo', 'ani', 'produkty', 'produktow', 'alergia', 'uczulenie']);
const ENDING = /(ami|ach|ow|om|em|y|i|a|e|o|u)$/;
const PLANT_BASED = /roslin|sojow|soi|migdal|kokos|ryzow|wegan|bez laktozy|napoj|(mleko|jogurt) owsian/;

const stemOf = (word: string) => {
  const cut = word.replace(ENDING, '');
  return cut.length >= 3 ? cut : word;
};

const DIET_FOODS: Record<string, Need[]> = {
  wegetariańska: MEAT_FOODS,
  wegańska: [...MEAT_FOODS, ...DAIRY_FOODS, N.butter, N.eggs, { label: 'miód', stems: ['miod'] }],
  'bez laktozy': DAIRY_FOODS,
  bezglutenowa: [N.bread],
};

export function allowedByDiet(fridge: string[], diet?: string): string[] {
  const banned = DIET_FOODS[diet ?? ''] ?? [];
  const isPeanut = (item: string) => !!findItem([item], N.peanut);
  return fridge.filter(item => PLANT_BASED.test(fold(item)) || isPeanut(item) || !banned.some(n => findItem([item], n)));
}

export interface AvoidRules {
  blocks: (need: Need) => boolean;
  mentions: (text: string) => boolean;
}

export function avoidRules(avoid?: string): AvoidRules | null {
  const blocked = new Set<Need>();
  const stems = new Set<string>();
  const block = (need: Need) => {
    blocked.add(need);
    need.stems.forEach(s => stems.add(s));
  };

  for (const phrase of (avoid ?? '').split(/[,;.\n]+|\s(?:i|oraz|lub)\s/)) {
    if (findItem([phrase], N.peanut)) {
      block(N.peanut);
      continue;
    }
    for (const word of fold(phrase).split(/[^a-z0-9]+/)) {
      if (word.length < 3 || SKIPPED.has(word)) continue;
      stems.add(stemOf(word));
      for (const need of [...Object.values(N), ...FORMS]) {
        if (!MIXED.has(need) && findItem([word], need)) block(need);
      }
      for (const [group, ...members] of GROUPS) {
        if (findItem([word], group)) members.forEach(block);
      }
    }
  }
  if (stems.size === 0) return null;

  const probe: Need = { label: '', stems: [...stems] };
  return {
    blocks: need => blocked.has(need) || !!findItem([need.label], probe),
    mentions: text => !!findItem([text], probe),
  };
}
