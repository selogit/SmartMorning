export interface Need {
  label: string;
  stems: string[];
}

export const N = {
  eggs: { label: 'jajka', stems: ['jaj', 'jajk'] },
  bread: { label: 'pieczywo', stems: ['chleb', 'bulk', 'pieczyw', 'tost', 'grahamk', 'bagiet', 'kajzer'] },
  cheese: { label: 'ser', stems: ['ser', 'mozzarell', 'gouda', 'edam', 'feta', 'cheddar', 'parmezan'] },
  milk: { label: 'mleko lub napój roślinny', stems: ['mlek', 'napoj', 'mleczk'] },
  oats: { label: 'płatki owsiane', stems: ['owsian', 'platk'] },
  cereal: { label: 'płatki lub musli', stems: ['platk', 'musli', 'granol', 'owsian'] },
  yogurt: { label: 'jogurt', stems: ['jogurt', 'skyr', 'kefir'] },
  fruit: {
    label: 'owoce',
    stems: ['owoc', 'banan', 'jablk', 'trusk', 'borowk', 'malin', 'jagod', 'gruszk', 'kiwi', 'mango', 'pomarancz', 'brzoskw'],
  },
  banana: { label: 'banan', stems: ['banan'] },
  tomato: { label: 'pomidory', stems: ['pomidor', 'passat', 'koncentrat'] },
  quark: { label: 'twaróg', stems: ['twarog', 'twaroz', 'serek wiejski', 'wiejski'] },
  avocado: { label: 'awokado', stems: ['awokad', 'avocad'] },
  sausage: { label: 'parówki', stems: ['parow', 'kielbas', 'kielbask'] },
  ham: { label: 'wędlina', stems: ['szynk', 'wedlin', 'poledwic', 'salami', 'boczek'] },
  chives: { label: 'szczypiorek', stems: ['szczypior', 'koperek', 'natk'] },
  radish: { label: 'rzodkiewka', stems: ['rzodkiew'] },
  veg: { label: 'warzywa', stems: ['pomidor', 'ogor', 'papryk', 'salat', 'rzodkiew', 'szpinak', 'rukol'] },
  honey: { label: 'miód', stems: ['miod', 'syrop', 'dzem', 'konfitur'] },
  butter: { label: 'masło', stems: ['masl', 'margaryn'] },
  onion: { label: 'cebula', stems: ['cebul', 'szalotk'] },
  peanut: { label: 'masło orzechowe', stems: ['orzech', 'orzesz', 'arachid'] },
} satisfies Record<string, Need>;

export const MILK_OR_YOGURT: Need = { label: 'mleko lub jogurt', stems: [...N.milk.stems, ...N.yogurt.stems] };

export const FORMS: Need[] = [{ label: 'cukier', stems: ['cukier', 'cukr'] }];

const PL: Record<string, string> = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };

export const fold = (s: string) =>
  s
    .toLowerCase()
    .split('')
    .map(c => PL[c] ?? c)
    .join('');

export function findItem(fridge: string[], need: Need): string | undefined {
  for (const item of fridge) {
    const f = fold(item).trim();
    const words = f.split(/[^a-z0-9]+/).filter(Boolean);
    for (const stem of need.stems) {
      if (stem.includes(' ') ? f.includes(stem) : words.some(w => w.startsWith(stem))) return item;
    }
  }
  return undefined;
}
