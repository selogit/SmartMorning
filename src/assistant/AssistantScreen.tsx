import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, SafeAreaView, StatusBar, Platform, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import BackArrow from '../ui/BackArrow';
import { INK, YELLOW, PAPER, WHITE, MUTED, LINE, DANGER } from '../theme';
import { KeysLink } from '../settings/ApiKeysSection';
import { useApiKeys } from '../settings/KeysProvider';
import { useWeather } from '../weather/WeatherProvider';
import { useRoutine } from '../routine/RoutineProvider';
import { fetchForecast } from '../weather/api';
import { AssistantAnswer, askWithTools } from './agent';
import { TOOL_DECLARATIONS, describeCalls, runTool } from './tools';

const SUGGESTIONS = ['Czy wziąć dziś parasol?', 'Co mam dziś w planie?', 'O której jutro wstaję i jak się ubrać?'];

export default function AssistantScreen() {
  const bottomInset = useSafeAreaInsets().bottom;
  const { keys } = useApiKeys();
  const { place, apiKey } = useWeather();
  const { plans } = useRoutine();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const ask = async (text = question) => {
    if (!text.trim() || loading) return;
    setQuestion(text);
    setLoading(true);
    setError(null);
    setAnswer(null);
    const now = new Date();
    try {
      const result = await askWithTools(
        keys.gemini ?? '',
        text,
        TOOL_DECLARATIONS,
        (name, args) => runTool(name, args, { now, plans, place, loadForecast: p => fetchForecast(p, apiKey) }),
        { now }
      );
      setAnswer(result);
    } catch (e: any) {
      setError(e?.message ?? 'Nie udało się zapytać Gemini');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.container}>
      <StatusBar barStyle="dark-content" />
      <View style={s.header}>
        <TouchableOpacity style={s.backButton} onPress={goBack} activeOpacity={0.7}>
          <BackArrow />
        </TouchableOpacity>
        <Text style={s.title}>Asystent</Text>
      </View>

      <ScrollView contentContainerStyle={[s.body, { paddingBottom: 40 + bottomInset }]} keyboardShouldPersistTaps="handled">
        <KeysLink ids={['gemini']} />

        <TextInput
          style={s.input}
          value={question}
          onChangeText={setQuestion}
          placeholder="Zapytaj o pogodę albo plan dnia…"
          placeholderTextColor={MUTED}
          multiline
          maxLength={300}
          onSubmitEditing={() => ask()}
        />
        <View style={s.chips}>
          {SUGGESTIONS.map(sug => (
            <TouchableOpacity key={sug} style={s.chip} onPress={() => ask(sug)} disabled={loading} activeOpacity={0.8}>
              <Text style={s.chipText}>{sug}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[s.go, (loading || !question.trim()) && s.disabled]}
          onPress={() => ask()}
          disabled={loading || !question.trim()}
          activeOpacity={0.8}
        >
          {loading ? <ActivityIndicator color={INK} /> : <Text style={s.goText}>Zapytaj</Text>}
        </TouchableOpacity>

        {error && <Text style={s.error}>{error}</Text>}

        {answer && (
          <View style={s.answer}>
            <Text style={s.answerText}>{answer.text}</Text>
            <Text style={s.calls}>
              {answer.calls.length ? `Sprawdzono: ${describeCalls(answer.calls)}` : 'Odpowiedź bez sprawdzania danych'}
            </Text>
          </View>
        )}

        <Text style={s.privacy}>
          Pytanie, a gdy model o nie poprosi — prognoza dla zapisanego miasta i kroki planu dnia — są wysyłane do Google Gemini
          tylko po naciśnięciu „Zapytaj”. Odpowiedzi mogą zawierać błędy.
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
  input: { marginTop: 12, borderWidth: LINE, borderColor: INK, backgroundColor: WHITE, padding: 12, fontSize: 16, color: INK, minHeight: 64, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { borderWidth: LINE, borderColor: INK, backgroundColor: WHITE, paddingHorizontal: 10, paddingVertical: 6 },
  chipText: { fontSize: 13, fontWeight: '700', color: INK },
  go: { marginTop: 12, backgroundColor: YELLOW, borderWidth: LINE, borderColor: INK, paddingVertical: 16, alignItems: 'center', minHeight: 56, justifyContent: 'center' },
  goText: { fontSize: 18, fontWeight: '900', color: INK },
  disabled: { opacity: 0.4 },
  error: { marginTop: 12, fontSize: 14, fontWeight: '700', color: DANGER },
  answer: { marginTop: 16, borderWidth: LINE, borderColor: INK, backgroundColor: WHITE, padding: 14 },
  answerText: { fontSize: 16, color: INK, lineHeight: 23 },
  calls: { marginTop: 10, fontSize: 12, fontWeight: '700', color: MUTED },
  privacy: { fontSize: 12, color: MUTED, marginTop: 24, lineHeight: 17 },
});
