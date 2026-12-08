import type { TileKind } from './tileKinds';

export type NoteMode = 'today' | 'pick' | 'new';

export type TileSize = 'small' | 'medium' | 'large';

export interface RoutineTile {
  id: string;
  kind: TileKind;
  title: string;
  size?: TileSize;
  time?: string;
  durationMin?: number;
  timerAutoNext?: boolean;
  checklist?: string[];
  weatherHints?: boolean;
  url?: string;
  noteMode?: NoteMode;
  noteId?: string;
  alarmId?: string;
  musicId?: string;
  autoOpen?: boolean;
}

export interface Routine {
  id: string;
  name: string;
  days: number[];
  tiles: RoutineTile[];
  startAfterAlarm: boolean;
}
