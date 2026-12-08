import { openTodayNote } from '../../src/notes/today';
import { Note } from '../../src/notes/NotesProvider';
import { toggleLinePrefix, continueList, toggleCheckAt, parseLine, toggleInline } from '../../src/notes/markdown';
import { pushed, __resetRouter } from '../mocks/expoRouter';

beforeEach(() => __resetRouter());

const makeCreateNote = (notes: Note[]) => {
  return (body = '', dayKey?: string): Note => {
    const note: Note = { id: `n${notes.length + 1}`, body, updatedAt: Date.now(), dayKey } as Note;
    notes.push(note);
    return note;
  };
};

describe('S2. Notatka dnia', () => {
  it('krok 1: pierwsze otwarcie tworzy notatkę z nagłówkiem daty i pustą checklistą', () => {
    const notes: Note[] = [];
    openTodayNote(notes, makeCreateNote(notes));

    expect(notes).toHaveLength(1);
    const note = notes[0];
    expect(note.body).toMatch(/^# Plan na \d{1,2} [a-ź]+\n\n- \[ \] $/);
    expect(pushed).toEqual([`/notes/${note.id}?edit=1`]);
  });

  it('krok 2: ponowne otwarcie tego samego dnia trafia do istniejącej notatki', () => {
    const notes: Note[] = [];
    const create = makeCreateNote(notes);
    openTodayNote(notes, create);
    __resetRouter();

    openTodayNote(notes, create);
    expect(notes).toHaveLength(1);
    expect(pushed).toEqual([`/notes/${notes[0].id}`]);
  });

  it('krok 3: użytkownik dopisuje zadania — Enter kontynuuje checklistę', () => {
    let text = '# Plan na 10 listopada\n\n- [ ] kupić mleko';
    const caret = text.length;

    const afterEnter = text.slice(0, caret) + '\n' + text.slice(caret);
    const r1 = continueList(text, afterEnter, { start: caret, end: caret })!;

    expect(r1.text.endsWith('- [ ] kupić mleko\n- [ ] ')).toBe(true);

    const r2 = continueList(r1.text, r1.text.slice(0, r1.selection.start) + '\n' + r1.text.slice(r1.selection.start), {
      start: r1.selection.start,
      end: r1.selection.start,
    })!;
    expect(r2.text.endsWith('- [ ] kupić mleko\n')).toBe(true);
  });

  it('krok 4: pasek narzędzi — zamiana tekstu w zadanie i pogrubienie', () => {
    let text = 'oddać książki';
    const r = toggleLinePrefix(text, { start: 0, end: 0 }, 'check');
    expect(r.text).toBe('- [ ] oddać książki');

    const start = r.text.indexOf('książki');
    const b = toggleInline(r.text, { start, end: start + 'książki'.length }, '**');
    expect(b.text).toBe('- [ ] oddać **książki**');
  });

  it('krok 5: odhaczanie zadań w podglądzie', () => {
    let text = '# Plan na 10 listopada\n\n- [ ] kupić mleko\n- [ ] oddać książki';
    text = toggleCheckAt(text, 2);
    expect(parseLine(text.split('\n')[2])).toMatchObject({ kind: 'check', checked: true });

    expect(parseLine(text.split('\n')[3])).toMatchObject({ kind: 'check', checked: false });

    text = toggleCheckAt(text, 2);
    expect(parseLine(text.split('\n')[2])).toMatchObject({ checked: false });
  });
});
