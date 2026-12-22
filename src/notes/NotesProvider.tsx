import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { addDaysKey, dayKey as todayKey, pad } from '../shared/dates';
import { debounced } from '../shared/debounce';
import { createStore, isList } from '../shared/store';

export { addDaysKey, todayKey };

export interface Note {
  id: string;
  body: string;
  createdAt: number;
  updatedAt: number;
  dayKey?: string;
  showOn?: string;
}

interface NotesContextValue {
  notes: Note[];
  loaded: boolean;
  createNote: (body?: string, dayKey?: string) => Note;
  updateNote: (id: string, body: string) => void;
  deleteNote: (id: string) => void;
  setShowOn: (id: string, day: string | undefined) => void;
}

const notesStore = createStore<Note[]>('notes', 'notatki', isList);
const SAVE_DELAY_MS = 400;
const NotesContext = createContext<NotesContextValue | null>(null);

export function useNotes() {
  const ctx = useContext(NotesContext);
  if (!ctx) throw new Error('useNotes musi być użyte wewnątrz <NotesProvider>');
  return ctx;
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

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function NotesProvider({ children }: { children: React.ReactNode }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loaded, setLoaded] = useState(false);
  const notesRef = useRef<Note[]>([]);
  const loadedRef = useRef(false);
  const [saver] = useState(() => debounced((next: Note[]) => void notesStore.save(next), SAVE_DELAY_MS));

  useEffect(() => {
    notesStore.loadOrNull().then(saved => {
      const written = notesRef.current;
      notesRef.current = [...written, ...(saved ?? [])];
      loadedRef.current = true;
      setNotes(notesRef.current);
      setLoaded(true);
      if (written.length) saver.call(notesRef.current);
    });
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') saver.flush();
    });
    return () => {
      sub.remove();
      saver.flush();
    };
  }, [saver]);

  const commit = (change: (prev: Note[]) => Note[]) => {
    notesRef.current = change(notesRef.current);
    setNotes(notesRef.current);
    if (!loadedRef.current) return;
    saver.call(notesRef.current);
    if (AppState.currentState !== 'active') saver.flush();
  };

  const createNote = (body = '', dayKey?: string): Note => {
    const now = Date.now();
    const note: Note = { id: newId(), body, createdAt: now, updatedAt: now, dayKey };
    commit(prev => [note, ...prev]);
    return note;
  };

  const updateNote = (id: string, body: string) =>
    commit(prev => prev.map(n => (n.id === id && n.body !== body ? { ...n, body, updatedAt: Date.now() } : n)));

  const deleteNote = (id: string) => commit(prev => prev.filter(n => n.id !== id));

  const setShowOn = (id: string, day: string | undefined) =>
    commit(prev => prev.map(n => (n.id === id ? { ...n, showOn: day } : n)));

  return (
    <NotesContext.Provider value={{ notes, loaded, createNote, updateNote, deleteNote, setShowOn }}>
      {children}
    </NotesContext.Provider>
  );
}
