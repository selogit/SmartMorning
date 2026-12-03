import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, SafeAreaView, StatusBar, Platform, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import BackArrow from '../ui/BackArrow';
import { INK, YELLOW, PAPER, WHITE, MUTED, LINE } from '../theme';
import { KeysLink } from '../settings/ApiKeysSection';
import { useKitchen } from './KitchenProvider';
import { FridgeEditor, KitchenPrefsEditor } from './KitchenSettings';
import RecipeCard from './RecipeCard';
import { dayKey } from './kitchen';

export default function KitchenScreen() {
  const bottomInset = useSafeAreaInsets().bottom;
  const { fridge, prefs, result, loading, suggest } = useKitchen();
  const [prefsOpen, setPrefsOpen] = useState(false);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const fresh = result && result.date === dayKey() ? result : null;

  return (
    <SafeAreaView style={s.container}>
      <StatusBar barStyle="dark-content" />
      <View style={s.header}>
        <TouchableOpacity style={s.backButton} onPress={goBack} activeOpacity={0.7}>
          <BackArrow />
        </TouchableOpacity>
        <Text style={s.title}>Kuchnia AI</Text>
      </View>

      <ScrollView contentContainerStyle={[s.body, { paddingBottom: 40 + bottomInset }]} keyboardShouldPersistTaps="handled">
        <KeysLink ids={['gemini']} />
        <View style={{ height: 12 }} />

        <FridgeEditor />

        <TouchableOpacity style={s.prefsToggle} onPress={() => setPrefsOpen(o => !o)}>
          <Text style={s.prefsToggleText}>
            Preferencje · {prefs.diet ?? 'bez ograniczeń'} · do {prefs.maxMinutes} min · {prefs.count}× {prefsOpen ? '▲' : '▼'}
          </Text>
        </TouchableOpacity>
        {prefsOpen && (
          <View style={s.prefsBox}>
            <KitchenPrefsEditor />
          </View>
        )}

        <TouchableOpacity
          style={[s.go, (loading || fridge.length === 0) && s.disabled]}
          onPress={() => suggest({ more: !!fresh && fresh.recipes.length > 0 })}
          disabled={loading || fridge.length === 0}
          activeOpacity={0.8}
        >
          {loading ? <ActivityIndicator color={INK} /> : <Text style={s.goText}>{fresh?.recipes.length ? 'Inne propozycje ↻' : 'Zaproponuj śniadanie'}</Text>}
        </TouchableOpacity>

        {fresh?.notice && <Text style={s.notice}>{fresh.notice}</Text>}

        {fresh?.recipes.map((r, i) => (
          <View key={`${r.name}-${i}`} style={{ marginTop: 12 }}>
            <RecipeCard recipe={r} />
          </View>
        ))}

        {fresh?.recipes.length ? (
          <Text style={s.source}>{fresh.source === 'ai' ? 'Przepisy: Google Gemini (mogą zawierać błędy).' : 'Przepisy z wbudowanej listy.'}</Text>
        ) : null}

        <Text style={s.privacy}>
          Lista produktów, preferencje i zdjęcie lodówki są wysyłane do Google Gemini tylko po naciśnięciu przycisku lub wejściu
          w krok planu. Wyniki na dziś są zapamiętane w telefonie, żeby nie zużywać limitu.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: PAPER, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: LINE, borderBottomColor: INK },
  backButton: { width: 44, height: 44, borderWidth: LINE, borderColor: INK, backgroundColor: WHITE, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  title: { flex: 1, fontSize: 32, fontWeight: '900', color: INK, letterSpacing: -1 },
  body: { padding: 16 },
  prefsToggle: { marginTop: 14, paddingVertical: 8 },
  prefsToggleText: { fontSize: 13, fontWeight: '800', color: INK },
  prefsBox: { borderWidth: LINE, borderColor: INK, backgroundColor: WHITE, padding: 12, paddingTop: 0 },
  go: { marginTop: 12, backgroundColor: YELLOW, borderWidth: LINE, borderColor: INK, paddingVertical: 16, alignItems: 'center', minHeight: 56, justifyContent: 'center' },
  goText: { fontSize: 18, fontWeight: '900', color: INK },
  disabled: { opacity: 0.4 },
  notice: { marginTop: 10, fontSize: 13, fontWeight: '700', color: INK, borderLeftWidth: 4, borderLeftColor: INK, paddingLeft: 10, lineHeight: 18 },
  source: { fontSize: 12, color: MUTED, marginTop: 10 },
  privacy: { fontSize: 12, color: MUTED, marginTop: 24, lineHeight: 17 },
});
