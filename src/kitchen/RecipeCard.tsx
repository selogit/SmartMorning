import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { INK, YELLOW, WHITE, MUTED, LINE } from '../theme';
import { Recipe } from './types';

export default function RecipeCard({ recipe, tone = 'light' }: { recipe: Recipe; tone?: 'light' | 'dark' }) {
  const dark = tone === 'dark';
  return (
    <View style={[s.card, dark && s.cardDark]}>
      <View style={[s.head, dark && s.headDark]}>
        <Text style={[s.name, { color: dark ? YELLOW : INK }]}>{recipe.name}</Text>
        <Text style={[s.time, dark && s.timeDark]}>⏱ {recipe.minutes} min</Text>
      </View>
      {recipe.uses.length > 0 && (
        <Text style={[s.line, { color: dark ? WHITE : INK }]}>
          <Text style={s.lineLabel}>Z lodówki: </Text>
          {recipe.uses.join(', ')}
        </Text>
      )}
      {recipe.missing.length > 0 && (
        <Text style={[s.line, s.missing]}>
          <Text style={s.lineLabel}>Brakuje: </Text>
          {recipe.missing.join(', ')}
        </Text>
      )}
      {recipe.steps.map((step, i) => (
        <View key={i} style={s.step}>
          <Text style={s.stepN}>{i + 1}</Text>
          <Text style={[s.stepText, { color: dark ? WHITE : INK }]}>{step}</Text>
        </View>
      ))}
      {recipe.tip && <Text style={[s.tip, { color: dark ? '#BDBDB6' : MUTED }]}>💡 {recipe.tip}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: LINE, borderColor: INK, backgroundColor: WHITE, paddingBottom: 8 },
  cardDark: { borderColor: YELLOW, backgroundColor: 'transparent' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: LINE, borderBottomColor: INK },
  headDark: { borderBottomColor: YELLOW },
  name: { flex: 1, fontSize: 18, fontWeight: '900', letterSpacing: -0.3 },
  time: { fontSize: 13, fontWeight: '900', color: INK, backgroundColor: YELLOW, paddingHorizontal: 8, paddingVertical: 4, borderWidth: LINE, borderColor: INK },
  timeDark: { borderColor: YELLOW },
  line: { fontSize: 14, lineHeight: 20, paddingHorizontal: 12, marginTop: 8 },
  lineLabel: { fontWeight: '900' },
  missing: { color: '#E0662B' },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 12, marginTop: 8 },
  stepN: { width: 22, textAlign: 'center', fontSize: 13, fontWeight: '900', paddingVertical: 1, color: INK, backgroundColor: YELLOW },
  stepText: { flex: 1, fontSize: 15, lineHeight: 21 },
  tip: { fontSize: 13, lineHeight: 18, paddingHorizontal: 12, marginTop: 10 },
});
