import { allowedByDiet, avoidRules } from './avoid';
import { MILK_OR_YOGURT, N, Need, findItem, fold } from './ingredients';
import { Recipe } from './types';

export { findItem, fold };

interface LocalRecipe {
  name: string;
  minutes: number;
  needs: Need[];
  extras?: Need[];
  steps: string[];
  tip?: string;
  notFor?: string[];
}

const NOT_VEGAN = ['wegańska'];
const MEAT = ['wegetariańska', 'wegańska'];
const DAIRY = ['wegańska', 'bez laktozy'];
const GLUTEN = ['bezglutenowa'];

export const LOCAL_RECIPES: LocalRecipe[] = [
  {
    name: 'Jajecznica ze szczypiorkiem',
    minutes: 8,
    needs: [N.eggs],
    extras: [N.chives, N.butter, N.tomato, N.bread],
    steps: ['Rozgrzej masło lub olej na patelni.', 'Wbij 2–3 jajka, dopraw solą i pieprzem.', 'Mieszaj na małym ogniu, aż się zetną.', 'Posyp szczypiorkiem.'],
    tip: 'Zdejmij z ognia chwilę wcześniej — jajecznica dojdzie na talerzu.',
    notFor: NOT_VEGAN,
  },
  {
    name: 'Owsianka na mleku',
    minutes: 8,
    needs: [N.oats, N.milk],
    extras: [N.fruit, N.honey, N.peanut],
    steps: ['Zagotuj szklankę mleka.', 'Wsyp pół szklanki płatków i gotuj 3–4 min, mieszając.', 'Dodaj owoce i odrobinę miodu.'],
    tip: 'Na bezglutenowo wybierz płatki z oznaczeniem „bez glutenu”.',
  },
  {
    name: 'Kanapki z serem i warzywami',
    minutes: 5,
    needs: [N.bread, N.cheese],
    extras: [N.butter, N.veg, N.ham],
    steps: ['Posmaruj pieczywo masłem.', 'Połóż ser i pokrojone warzywa.', 'Dopraw pieprzem.'],
    notFor: [...DAIRY, ...GLUTEN],
  },
  {
    name: 'Jogurt z owocami i płatkami',
    minutes: 3,
    needs: [N.yogurt],
    extras: [N.fruit, N.cereal, N.honey],
    steps: ['Przełóż jogurt do miseczki.', 'Dodaj pokrojone owoce i garść płatków.', 'Polej odrobiną miodu.'],
    notFor: DAIRY,
  },
  {
    name: 'Omlet z warzywami',
    minutes: 12,
    needs: [N.eggs],
    extras: [N.milk, N.veg, N.cheese, N.ham],
    steps: ['Roztrzep 2–3 jajka z łyżką mleka, solą i pieprzem.', 'Podsmaż pokrojone warzywa.', 'Wlej jajka i smaż pod przykryciem 3–4 min.', 'Złóż na pół, możesz dodać ser.'],
    notFor: DAIRY,
  },
  {
    name: 'Tosty francuskie',
    minutes: 15,
    needs: [N.bread, N.eggs, N.milk],
    extras: [N.honey, N.fruit, N.butter],
    steps: ['Roztrzep jajko z pół szklanki mleka i szczyptą cukru.', 'Namocz kromki z obu stron.', 'Smaż na maśle na złoto.', 'Podaj z owocami lub miodem.'],
    notFor: [...NOT_VEGAN, ...GLUTEN, 'bez laktozy'],
  },
  {
    name: 'Placuszki bananowe',
    minutes: 15,
    needs: [N.banana, N.eggs],
    extras: [N.oats, N.honey, N.yogurt],
    steps: ['Rozgnieć banana widelcem.', 'Wymieszaj z 2 jajkami (i łyżką płatków).', 'Smaż małe placuszki po 1–2 min z każdej strony.'],
    tip: 'Bez mąki — dobre na bezglutenowo.',
    notFor: NOT_VEGAN,
  },
  {
    name: 'Twarożek ze szczypiorkiem i rzodkiewką',
    minutes: 7,
    needs: [N.quark],
    extras: [N.chives, N.radish, N.yogurt, N.bread],
    steps: ['Rozgnieć twaróg z łyżką jogurtu lub śmietany.', 'Dodaj posiekany szczypiorek i rzodkiewkę.', 'Dopraw solą i pieprzem, podaj z pieczywem.'],
    notFor: DAIRY,
  },
  {
    name: 'Kanapka z awokado',
    minutes: 5,
    needs: [N.avocado, N.bread],
    extras: [N.eggs, N.tomato, N.chives],
    steps: ['Rozgnieć awokado z solą, pieprzem i sokiem z cytryny.', 'Posmaruj pieczywo.', 'Dodaj plasterki pomidora albo jajko.'],
    notFor: GLUTEN,
  },
  {
    name: 'Koktajl bananowy',
    minutes: 5,
    needs: [N.banana, MILK_OR_YOGURT],
    extras: [N.oats, N.fruit, N.peanut, N.honey],
    steps: ['Wrzuć do blendera banana i szklankę mleka lub jogurtu.', 'Dodaj garść płatków lub innych owoców.', 'Zmiksuj na gładko.'],
    notFor: DAIRY,
  },
  {
    name: 'Jajka na miękko',
    minutes: 8,
    needs: [N.eggs],
    extras: [N.bread, N.butter, N.chives],
    steps: ['Włóż jajka do wrzątku.', 'Gotuj 4–5 min (na twardo 9 min).', 'Przelej zimną wodą, podaj z pieczywem.'],
    notFor: NOT_VEGAN,
  },
  {
    name: 'Szakszuka',
    minutes: 20,
    needs: [N.eggs, N.tomato],
    extras: [N.onion, N.veg, N.bread],
    steps: ['Podsmaż cebulę i paprykę.', 'Dodaj pomidory, gotuj 5 min, dopraw.', 'Zrób dołki i wbij jajka.', 'Duś pod przykryciem 5–6 min.'],
    notFor: NOT_VEGAN,
  },
  {
    name: 'Parówki z pieczywem',
    minutes: 6,
    needs: [N.sausage],
    extras: [N.bread, N.veg],
    steps: ['Włóż parówki do gorącej (nie wrzącej) wody na 4–5 min.', 'Podaj z pieczywem, musztardą i warzywami.'],
    notFor: MEAT,
  },
  {
    name: 'Płatki z mlekiem',
    minutes: 2,
    needs: [N.cereal, MILK_OR_YOGURT],
    extras: [N.fruit],
    steps: ['Wsyp płatki do miski.', 'Zalej mlekiem albo jogurtem.', 'Dodaj owoce.'],
    notFor: [...DAIRY, ...GLUTEN],
  },
  {
    name: 'Grzanki z serem',
    minutes: 8,
    needs: [N.bread, N.cheese],
    extras: [N.tomato, N.ham, N.butter],
    steps: ['Ułóż ser na kromkach.', 'Zapiecz w piekarniku, tosterze lub na patelni pod przykryciem, aż ser się roztopi.', 'Dodaj pomidora i pieprz.'],
    notFor: [...DAIRY, ...GLUTEN],
  },
  {
    name: 'Kanapki z masłem orzechowym i bananem',
    minutes: 4,
    needs: [N.bread, N.peanut],
    extras: [N.banana, N.honey],
    steps: ['Posmaruj pieczywo masłem orzechowym.', 'Ułóż plasterki banana.', 'Możesz dodać odrobinę miodu.'],
    notFor: GLUTEN,
  },
];

interface Scored {
  recipe: Recipe;
  missing: number;
  extras: number;
  minutes: number;
}

export function matchLocal(fridge: string[], opts: { maxMinutes: number; count: number; diet?: string; avoid?: string; exclude?: string[] }): Recipe[] {
  const avoid = avoidRules(opts.avoid);
  const available = allowedByDiet(fridge, opts.diet).filter(item => !avoid?.mentions(item));
  const exclude = new Set((opts.exclude ?? []).map(fold));
  const scored: Scored[] = [];
  for (const r of LOCAL_RECIPES) {
    if (opts.diet && r.notFor?.includes(opts.diet)) continue;
    if (exclude.has(fold(r.name))) continue;
    if (avoid && (r.needs.some(avoid.blocks) || avoid.mentions([r.name, ...r.steps, r.tip ?? ''].join(' ')))) continue;
    const uses: string[] = [];
    const missing: string[] = [];
    for (const need of r.needs) {
      const hit = findItem(available, need);
      if (hit) uses.push(hit);
      else missing.push(need.label);
    }
    if (uses.length === 0 || missing.length > 1) continue;
    let extras = 0;
    for (const e of r.extras ?? []) {
      const hit = findItem(available, e);
      if (hit && !uses.includes(hit)) {
        uses.push(hit);
        extras++;
      }
    }
    scored.push({
      recipe: { name: r.name, minutes: r.minutes, uses, missing, steps: r.steps, ...(r.tip ? { tip: r.tip } : {}) },
      missing: missing.length,
      extras,
      minutes: r.minutes,
    });
  }
  const fits = (s: Scored) => (s.minutes <= opts.maxMinutes ? 0 : 1);
  scored.sort((a, b) => a.missing - b.missing || fits(a) - fits(b) || b.extras - a.extras || a.minutes - b.minutes);
  return scored.slice(0, Math.max(1, opts.count)).map(s => s.recipe);
}
