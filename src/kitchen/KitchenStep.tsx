import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { INK, YELLOW, LINE } from '../theme';
import { RoutineTile } from '../routine/types';
import { useKitchen } from './KitchenProvider';
import RecipeCard from './RecipeCard';
import { dayKey } from './kitchen';

export default function KitchenStep({ tile }: { tile: RoutineTile }) {
  const { loaded, fridge, prefs, result, loading, suggest } = useKitchen();
  const [pick, setPick] = useState(0);
  const maxMinutes = tile.durationMin ?? prefs.maxMinutes;

  useEffect(() => {
    if (loaded && fridge.length) suggest({ maxMinutes });
  }, [loaded, fridge.length, maxMinutes]);

  const fresh = result && result.date === dayKey() ? result : null;
  const recipes = fresh?.recipes ?? [];
  const current = recipes[Math.min(pick, recipes.length - 1)];

  return (
    <View style={s.panel}>
      <View style={s.head}>
        <Text style={s.headText}>{fridge.length ? 'Na śniadanie' : 'Lodówka jest pusta'}</Text>
        {recipes.length > 1 && (
          <View style={s.tabs}>
            {recipes.map((_, i) => (
              <TouchableOpacity key={i} style={[s.tab, i === pick && s.tabOn]} onPress={() => setPick(i)}>
                <Text style={[s.tabText, i === pick && s.tabTextOn]}>{i + 1}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        {recipes.length > 0 && (
          <TouchableOpacity
            style={[s.more, loading && { opacity: 0.4 }]}
            disabled={loading}
            onPress={() => {
              setPick(0);
              suggest({ maxMinutes, more: true });
            }}
          >
            <Text style={s.moreText}>↻</Text>
          </TouchableOpacity>
        )}
      </View>
      <ScrollView contentContainerStyle={{ padding: 10 }}>
        {loading && (
          <View style={s.loading}>
            <ActivityIndicator color={YELLOW} />
            <Text style={s.loadingText}>Szukam przepisu…</Text>
          </View>
        )}
        {!loading && fridge.length === 0 && (
          <Text style={s.info}>Dodaj produkty w module Kuchnia AI (przycisk niżej) — ręcznie albo zdjęciem lodówki.</Text>
        )}
        {!loading && fresh?.notice && <Text style={s.notice}>{fresh.notice}</Text>}
        {!loading && current && <RecipeCard recipe={current} tone="dark" />}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  panel: { flex: 1, marginTop: 12, marginBottom: 12, borderWidth: LINE, borderColor: YELLOW },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, borderBottomWidth: LINE, borderBottomColor: YELLOW, minHeight: 44 },
  headText: { flex: 1, color: YELLOW, fontSize: 16, fontWeight: '900' },
  tabs: { flexDirection: 'row' },
  tab: { width: 40, alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center', borderLeftWidth: LINE, borderLeftColor: YELLOW },
  tabOn: { backgroundColor: YELLOW },
  tabText: { color: YELLOW, fontSize: 15, fontWeight: '900' },
  tabTextOn: { color: INK },
  more: { width: 44, alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center', borderLeftWidth: LINE, borderLeftColor: YELLOW },
  moreText: { color: YELLOW, fontSize: 20, fontWeight: '900' },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  loadingText: { color: YELLOW, fontSize: 15, fontWeight: '800' },
  info: { color: '#BDBDB6', fontSize: 14, lineHeight: 20, padding: 4 },
  notice: { color: '#BDBDB6', fontSize: 12, lineHeight: 17, marginBottom: 8 },
});
