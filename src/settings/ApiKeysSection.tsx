import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Linking, Keyboard, Modal, ScrollView, SafeAreaView, StatusBar, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { INK, YELLOW, WHITE, MUTED, DANGER, LINE, PAPER } from '../theme';
import { ApiKeyId, KEY_IDS, KEY_INFO, maskKey, ztmLooksOld } from './keys';
import { checkKey } from './keyChecks';
import { useApiKeys } from './KeysProvider';

type Check = { state: 'idle' } | { state: 'busy' } | { state: 'ok' | 'error'; message: string };

function KeyRow({ id, first }: { id: ApiKeyId; first: boolean }) {
  const info = KEY_INFO[id];
  const { keys, setKey } = useApiKeys();
  const saved = keys[id];
  const [draft, setDraft] = useState(saved ?? '');
  const [visible, setVisible] = useState(false);
  const [check, setCheck] = useState<Check>({ state: 'idle' });

  useEffect(() => setDraft(saved ?? ''), [saved]);

  const changed = draft.trim() !== (saved ?? '');

  const save = async () => {
    Keyboard.dismiss();
    try {
      await setKey(id, draft);
      setCheck({ state: 'idle' });
    } catch (e: any) {
      setCheck({ state: 'error', message: `Nie udało się zapisać: ${e?.message ?? e}` });
    }
  };

  const test = async () => {
    const value = draft.trim();
    if (!value) return;
    Keyboard.dismiss();
    setCheck({ state: 'busy' });
    try {
      setCheck({ state: 'ok', message: await checkKey(id, value) });
    } catch (e: any) {
      setCheck({ state: 'error', message: e?.message ?? 'Nie udało się sprawdzić klucza' });
    }
  };

  return (
    <View style={[s.row, first && s.rowFirst]}>
      <View style={s.rowHead}>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>
            {info.label}
            {info.optional ? <Text style={s.optional}> · opcjonalny</Text> : null}
          </Text>
          <Text style={s.usedBy}>{info.usedBy}</Text>
        </View>
        <Text style={[s.badge, saved ? s.badgeOn : s.badgeOff]}>{saved ? maskKey(saved) : 'brak'}</Text>
      </View>

      <View style={s.inputRow}>
        <TextInput
          style={s.input}
          value={draft}
          onChangeText={t => {
            setDraft(t);
            setCheck({ state: 'idle' });
          }}
          placeholder={info.placeholder}
          placeholderTextColor={MUTED}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          selectionColor={INK}
        />
        <TouchableOpacity style={s.eye} onPress={() => setVisible(v => !v)} accessibilityLabel={visible ? 'Ukryj klucz' : 'Pokaż klucz'}>
          <Text style={s.eyeText}>{visible ? 'Ukryj' : 'Pokaż'}</Text>
        </TouchableOpacity>
      </View>

      {id === 'ztm' && ztmLooksOld(draft) && (
        <Text style={s.warn}>
          Ten klucz wygląda na klucz ze starego portalu api.um.warszawa.pl. Nowy (zaczyna się od „eyJ”) wygenerujesz na
          dane.um.warszawa.pl/key-api.
        </Text>
      )}

      <View style={s.buttons}>
        <TouchableOpacity style={[s.button, s.buttonDark, !changed && s.disabled]} onPress={save} disabled={!changed}>
          <Text style={s.buttonDarkText}>{changed ? (draft.trim() ? 'Zapisz' : 'Usuń klucz') : 'Zapisany'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.button, s.buttonLight, (!draft.trim() || check.state === 'busy') && s.disabled]}
          onPress={test}
          disabled={!draft.trim() || check.state === 'busy'}
        >
          {check.state === 'busy' ? <ActivityIndicator color={INK} /> : <Text style={s.buttonLightText}>Sprawdź</Text>}
        </TouchableOpacity>
      </View>

      {(check.state === 'ok' || check.state === 'error') && (
        <Text style={[s.check, check.state === 'error' && s.checkError]}>
          {check.state === 'ok' ? '✓ ' : '✕ '}
          {check.message}
        </Text>
      )}

      {info.hint && <Text style={s.hint}>{info.hint}</Text>}
      <TouchableOpacity onPress={() => Linking.openURL(info.url)}>
        <Text style={s.link}>Skąd wziąć klucz: {info.urlLabel} ↗</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function ApiKeysSection({ ids = KEY_IDS }: { ids?: ApiKeyId[] }) {
  return (
    <View>
      {ids.map((id, i) => (
        <KeyRow key={id} id={id} first={i === 0} />
      ))}
      <Text style={s.footer}>
        Klucze są zaszyfrowane w pamięci telefonu (Android Keystore) i nie trafiają do kopii zapasowej ani do repozytorium.
      </Text>
    </View>
  );
}

/** Okienko zamiast przejścia do Ustawień, bo moduł bywa pokazany w oknie opcji kafelka. */
export function KeysLink({ ids, tone = 'light' }: { ids: ApiKeyId[]; tone?: 'light' | 'dark' }) {
  const { keys } = useApiKeys();
  const [open, setOpen] = useState(false);
  const bottomInset = useSafeAreaInsets().bottom;
  const missing = ids.filter(id => !keys[id] && !KEY_INFO[id].optional);
  const dark = tone === 'dark';

  return (
    <>
      <TouchableOpacity style={[s.link2, dark && s.link2Dark, missing.length > 0 && s.link2Missing]} onPress={() => setOpen(true)} activeOpacity={0.8}>
        <Text style={[s.link2Text, dark && !missing.length && s.link2TextDark]} numberOfLines={2}>
          {ids.map(id => `${KEY_INFO[id].label} ${keys[id] ? '✓' : KEY_INFO[id].optional ? '—' : '✕'}`).join('  ·  ')}
        </Text>
        <Text style={[s.link2Action, dark && !missing.length && s.link2TextDark]}>{missing.length ? 'Dodaj klucz →' : 'Klucze →'}</Text>
      </TouchableOpacity>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={s.modal}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>Klucze API</Text>
            <TouchableOpacity style={s.modalDone} onPress={() => setOpen(false)}>
              <Text style={s.modalDoneText}>Gotowe</Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 + bottomInset }} keyboardShouldPersistTaps="handled">
            <ApiKeysSection ids={ids} />
            <Text style={s.hint}>Wszystkie klucze znajdziesz też w Ustawieniach → Klucze API.</Text>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  row: { borderWidth: LINE, borderTopWidth: 0, borderColor: INK, backgroundColor: WHITE, padding: 12 },
  rowFirst: { borderTopWidth: LINE },
  rowHead: { flexDirection: 'row', alignItems: 'flex-start' },
  name: { fontSize: 16, fontWeight: '900', color: INK },
  optional: { fontSize: 13, fontWeight: '700', color: MUTED },
  usedBy: { fontSize: 12, color: MUTED, marginTop: 2 },
  badge: { fontSize: 12, fontWeight: '900', paddingHorizontal: 8, paddingVertical: 4, borderWidth: LINE, borderColor: INK, overflow: 'hidden' },
  badgeOn: { backgroundColor: YELLOW, color: INK },
  badgeOff: { backgroundColor: WHITE, color: MUTED },
  inputRow: { flexDirection: 'row', marginTop: 10, borderWidth: LINE, borderColor: INK },
  input: { flex: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: INK },
  eye: { paddingHorizontal: 12, justifyContent: 'center', borderLeftWidth: LINE, borderLeftColor: INK },
  eyeText: { fontSize: 13, fontWeight: '800', color: INK },
  warn: { fontSize: 12, color: DANGER, fontWeight: '700', marginTop: 6, lineHeight: 17 },
  buttons: { flexDirection: 'row', marginTop: 8, gap: 8 },
  button: { flex: 1, paddingVertical: 11, alignItems: 'center', justifyContent: 'center', borderWidth: LINE, borderColor: INK, minHeight: 44 },
  buttonDark: { backgroundColor: INK },
  buttonDarkText: { color: YELLOW, fontSize: 15, fontWeight: '900' },
  buttonLight: { backgroundColor: YELLOW },
  buttonLightText: { color: INK, fontSize: 15, fontWeight: '900' },
  disabled: { opacity: 0.4 },
  check: { fontSize: 13, fontWeight: '700', color: INK, marginTop: 8, lineHeight: 18 },
  checkError: { color: DANGER },
  hint: { fontSize: 12, color: MUTED, marginTop: 8, lineHeight: 17 },
  link: { fontSize: 13, fontWeight: '800', color: INK, marginTop: 8, textDecorationLine: 'underline' },
  footer: { fontSize: 12, color: MUTED, marginTop: 8, lineHeight: 17 },

  link2: { flexDirection: 'row', alignItems: 'center', borderWidth: LINE, borderColor: INK, backgroundColor: WHITE, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  link2Dark: { backgroundColor: 'transparent', borderColor: YELLOW },
  link2Missing: { backgroundColor: YELLOW, borderColor: INK },
  link2Text: { flex: 1, fontSize: 13, fontWeight: '800', color: INK },
  link2TextDark: { color: YELLOW },
  link2Action: { fontSize: 13, fontWeight: '900', color: INK },

  modal: { flex: 1, backgroundColor: PAPER, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: LINE, borderBottomColor: INK, backgroundColor: WHITE },
  modalTitle: { flex: 1, fontSize: 18, fontWeight: '900', color: INK, paddingHorizontal: 16 },
  modalDone: { paddingHorizontal: 18, paddingVertical: 16, borderLeftWidth: LINE, borderLeftColor: INK, backgroundColor: YELLOW },
  modalDoneText: { fontSize: 16, fontWeight: '900', color: INK },
});
