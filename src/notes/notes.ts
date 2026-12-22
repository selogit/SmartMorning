import { addDaysKey, dayKey as todayKey, pad } from '../shared/dates';

export { addDaysKey, todayKey };

export interface Note {
  id: string;
  body: string;
  createdAt: number;
  updatedAt: number;
  dayKey?: string;
  showOn?: string;
}

const SHORT_WEEKDAYS = ['nd', 'pn', 'wt', 'śr', 'czw', 'pt', 'sb'];

export const keyToDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function dayLabel(key: string) {
  if (key === todayKey()) return 'dziś';
  if (key === addDaysKey(1)) return 'jutro';
  if (key === addDaysKey(-1)) return 'wczoraj';
  const d = keyToDate(key);
  return `${SHORT_WEEKDAYS[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
}

export const notesForDay = (notes: Note[], key: string) =>
  notes
    .filter(n => n.showOn === key || n.dayKey === key)
    .sort((a, b) => Number(b.showOn === key) - Number(a.showOn === key) || b.updatedAt - a.updatedAt);
