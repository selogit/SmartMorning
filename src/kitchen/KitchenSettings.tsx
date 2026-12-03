import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { INK, YELLOW, WHITE, MUTED, DANGER, LINE } from '../theme';
import { useKitchen } from './KitchenProvider';
import FridgeCamera from './FridgeCamera';
import { DIETS, TIME_OPTIONS } from './types';

export function FridgeEditor() {
  const { fridge, addItems, removeItem, setFridge, hasAiKey } = useKitchen();
  const [draft, setDraft] = useState('');
  const [camera, setCamera] = useState(false);

  const add = () => {
    if (!draft.trim()) return;
    addItems(draft);
    setDraft('');
  };

  return (
    <View>
      <View style={s.bar}>
        <Text style={s.barText}>Lodówka</Text>
        <Text style={s.barMeta}>{fridge.length ? `${fridge.length} prod.` : 'pusta'}</Text>
      </View>
      <View style={s.box}>
        {fridge.length === 0 ? (
          <Text style={s.empty}>Dopisz, co masz — np. „jajka, mleko, chleb” — albo zrób zdjęcie lodówki.</Text>
        ) : (
          <View style={s.chips}>
            {fridge.map(item => (
              <TouchableOpacity key={item} style={s.chip} onPress={() => removeItem(item)} activeOpacity={0.7} accessibilityLabel={`Usuń ${item}`}>
                <Text style={s.chipText}>{item}</Text>
                <Text style={s.chipX}>✕</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        <View style={s.addRow}>
          <TextInput
            style={s.input}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            placeholder="dopisz produkty, po przecinku"
            placeholderTextColor={MUTED}
            returnKeyType="done"
            blurOnSubmit={false}
            selectionColor={INK}
          />
          <TouchableOpacity style={[s.addButton, !draft.trim() && s.disabled]} onPress={add} disabled={!draft.trim()}>
            <Text style={s.addText}>Dodaj</Text>
          </TouchableOpacity>
        </View>
        <View style={s.actions}>
          <TouchableOpacity
            style={[s.photo, !hasAiKey && s.disabled]}
            onPress={() => (hasAiKey ? setCamera(true) : Alert.alert('Brak klucza Gemini', 'Zdjęcie rozpoznaje Gemini — dodaj klucz w Ustawieniach → Klucze API.'))}
            activeOpacity={0.8}
          >
            <Text style={s.photoText}>📷 Zdjęcie lodówki</Text>
          </TouchableOpacity>
          {fridge.length > 0 && (
            <TouchableOpacity
              style={s.clear}
              onPress={() =>
                Alert.alert('Wyczyścić lodówkę?', 'Usunie wszystkie produkty z listy.', [
                  { text: 'Anuluj', style: 'cancel' },
                  { text: 'Wyczyść', style: 'destructive', onPress: () => setFridge([]) },
                ])
              }
            >
              <Text style={s.clearText}>Wyczyść</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={s.hint}>Dotknij produktu, żeby go usunąć.</Text>
      </View>
      <FridgeCamera visible={camera} onClose={() => setCamera(false)} />
    </View>
  );
}

export function KitchenPrefsEditor({ showTime = true }: { showTime?: boolean }) {
  const { prefs, setPrefs } = useKitchen();
  const [avoid, setAvoid] = useState(prefs.avoid ?? '');

  return (
    <View>
      <Text style={s.label}>Dieta</Text>
      <View style={s.chips}>
        {[undefined, ...DIETS].map(d => {
          const on = prefs.diet === d;
          return (
            <TouchableOpacity key={d ?? 'none'} style={[s.opt, on && s.optOn]} onPress={() => setPrefs({ diet: d })}>
              <Text style={s.optText}>{d ?? 'bez ograniczeń'}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={s.label}>Czego unikać</Text>
      <TextInput
        style={[s.input, s.inputAlone]}
        value={avoid}
        onChangeText={setAvoid}
        onEndEditing={() => setPrefs({ avoid: avoid.trim() || undefined })}
        placeholder="np. orzechy, grzyby"
        placeholderTextColor={MUTED}
        maxLength={120}
        selectionColor={INK}
      />

      {showTime && (
        <>
          <Text style={s.label}>Maks. czas przygotowania</Text>
          <View style={s.chips}>
            {TIME_OPTIONS.map(m => (
              <TouchableOpacity key={m} style={[s.opt, prefs.maxMinutes === m && s.optOn]} onPress={() => setPrefs({ maxMinutes: m })}>
                <Text style={s.optText}>{m} min</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      <Text style={s.label}>Liczba propozycji</Text>
      <View style={s.chips}>
        {[1, 2, 3].map(n => (
          <TouchableOpacity key={n} style={[s.opt, prefs.count === n && s.optOn]} onPress={() => setPrefs({ count: n })}>
            <Text style={s.optText}>{n}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: INK, paddingHorizontal: 14, paddingVertical: 10 },
  barText: { color: YELLOW, fontSize: 15, fontWeight: '800' },
  barMeta: { color: '#BDBDB6', fontSize: 14, fontWeight: '700' },
  box: { borderWidth: LINE, borderTopWidth: 0, borderColor: INK, backgroundColor: WHITE, padding: 12 },
  empty: { fontSize: 14, color: MUTED, fontWeight: '600', marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: LINE, borderColor: INK, backgroundColor: YELLOW, paddingHorizontal: 10, paddingVertical: 6 },
  chipText: { fontSize: 14, fontWeight: '800', color: INK },
  chipX: { fontSize: 12, fontWeight: '900', color: INK },
  addRow: { flexDirection: 'row', marginTop: 10, borderWidth: LINE, borderColor: INK },
  input: { flex: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: INK },
  inputAlone: { borderWidth: LINE, borderColor: INK, backgroundColor: WHITE },
  addButton: { paddingHorizontal: 16, justifyContent: 'center', backgroundColor: INK },
  addText: { color: YELLOW, fontSize: 15, fontWeight: '900' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  photo: { flex: 1, backgroundColor: YELLOW, borderWidth: LINE, borderColor: INK, paddingVertical: 12, alignItems: 'center' },
  photoText: { fontSize: 15, fontWeight: '900', color: INK },
  clear: { borderWidth: LINE, borderColor: INK, paddingHorizontal: 14, justifyContent: 'center' },
  clearText: { fontSize: 14, fontWeight: '800', color: DANGER },
  disabled: { opacity: 0.4 },
  hint: { fontSize: 12, color: MUTED, marginTop: 8 },
  label: { fontSize: 13, fontWeight: '800', color: INK, marginTop: 14, marginBottom: 6 },
  opt: { borderWidth: LINE, borderColor: INK, backgroundColor: WHITE, paddingHorizontal: 12, paddingVertical: 8 },
  optOn: { backgroundColor: YELLOW },
  optText: { fontSize: 14, fontWeight: '800', color: INK },
});
