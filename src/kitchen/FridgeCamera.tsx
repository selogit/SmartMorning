import React, { useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Linking, Modal, ScrollView, SafeAreaView, StatusBar, Platform } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { INK, YELLOW, WHITE, MUTED, DANGER, LINE, PAPER } from '../theme';
import { useKitchen } from './KitchenProvider';
import { fold } from './localRecipes';

type Phase = { name: 'camera' } | { name: 'reading' } | { name: 'review'; items: string[] } | { name: 'error'; message: string };

/** Zdjęcie nie jest zapisywane — idzie tylko w zapytaniu do Gemini (base64). */
export default function FridgeCamera({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible && <Body onClose={onClose} />}
    </Modal>
  );
}

function Body({ onClose }: { onClose: () => void }) {
  const bottomInset = useSafeAreaInsets().bottom;
  const [permission, requestPermission] = useCameraPermissions();
  const { scanPhoto, addItems, fridge } = useKitchen();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: 'camera' });
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const have = new Set(fridge.map(fold));

  const shoot = async () => {
    if (!camera.current || !ready) return;
    try {
      const photo = await camera.current.takePictureAsync({ base64: true, quality: 0.3, shutterSound: false });
      if (!photo?.base64) throw new Error('Aparat nie zwrócił zdjęcia');
      setPhase({ name: 'reading' });
      const items = await scanPhoto(photo.base64);
      setPicked(Object.fromEntries(items.map(i => [i, !have.has(fold(i))])));
      setPhase({ name: 'review', items });
    } catch (e: any) {
      setPhase({ name: 'error', message: e?.message ?? 'Nie udało się rozpoznać produktów' });
    }
  };

  const chosen = phase.name === 'review' ? phase.items.filter(i => picked[i]) : [];

  const header = (
    <View style={s.header}>
      <TouchableOpacity style={s.headerLeft} onPress={onClose}>
        <Text style={s.headerCancel}>Anuluj</Text>
      </TouchableOpacity>
      <Text style={s.headerTitle}>Zdjęcie lodówki</Text>
    </View>
  );

  if (!permission) {
    return (
      <SafeAreaView style={s.screen}>
        {header}
        <View style={s.center}>
          <ActivityIndicator color={INK} />
        </View>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={s.screen}>
        {header}
        <View style={s.center}>
          <Text style={s.msg}>Potrzebny jest dostęp do aparatu, żeby sfotografować lodówkę.</Text>
          <TouchableOpacity style={s.primary} onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}>
            <Text style={s.primaryText}>{permission.canAskAgain ? 'Zezwól na aparat' : 'Otwórz ustawienia'}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.screen}>
      {header}

      {(phase.name === 'camera' || phase.name === 'reading') && (
        <View style={{ flex: 1 }}>
          <View style={s.cameraBox}>
            <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} />
            {phase.name === 'reading' && (
              <View style={s.reading}>
                <ActivityIndicator color={YELLOW} size="large" />
                <Text style={s.readingText}>Gemini rozpoznaje produkty…</Text>
              </View>
            )}
          </View>
          <View style={[s.bottom, { paddingBottom: 16 + bottomInset }]}>
            <Text style={s.hint}>Otwórz lodówkę i złap w kadrze półki. Zdjęcie trafia tylko do Gemini i nie jest zapisywane.</Text>
            <TouchableOpacity style={[s.primary, (!ready || phase.name === 'reading') && s.disabled]} onPress={shoot} disabled={!ready || phase.name === 'reading'}>
              <Text style={s.primaryText}>📷 Zrób zdjęcie</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {phase.name === 'error' && (
        <View style={s.center}>
          <Text style={[s.msg, { color: DANGER }]}>{phase.message}</Text>
          <TouchableOpacity style={s.primary} onPress={() => setPhase({ name: 'camera' })}>
            <Text style={s.primaryText}>Spróbuj ponownie</Text>
          </TouchableOpacity>
        </View>
      )}

      {phase.name === 'review' && (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ padding: 16 }}>
            <View style={s.bar}>
              <Text style={s.barText}>Rozpoznane produkty</Text>
              <Text style={s.barMeta}>{phase.items.length}</Text>
            </View>
            {phase.items.length === 0 && <Text style={s.empty}>Nie rozpoznano żadnego jedzenia. Spróbuj z lepszym światłem.</Text>}
            {phase.items.map(item => {
              const on = !!picked[item];
              const already = have.has(fold(item));
              return (
                <TouchableOpacity key={item} style={s.row} onPress={() => setPicked(p => ({ ...p, [item]: !p[item] }))} activeOpacity={0.7}>
                  <View style={[s.box, on && s.boxOn]}>{on && <Text style={s.tick}>✓</Text>}</View>
                  <Text style={s.item}>{item}</Text>
                  {already && <Text style={s.tag}>już jest</Text>}
                </TouchableOpacity>
              );
            })}
            <Text style={s.hint}>Odznacz pomyłki. Rzeczy, których nie widać, dopiszesz ręcznie.</Text>
          </ScrollView>
          <View style={[s.bottomRow, { paddingBottom: 16 + bottomInset }]}>
            <TouchableOpacity style={[s.secondary]} onPress={() => setPhase({ name: 'camera' })}>
              <Text style={s.secondaryText}>Jeszcze raz</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.primary, { flex: 1 }, chosen.length === 0 && s.disabled]}
              disabled={chosen.length === 0}
              onPress={() => {
                addItems(chosen);
                onClose();
              }}
            >
              <Text style={s.primaryText}>Dodaj zaznaczone ({chosen.length})</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PAPER, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0 },
  header: { flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: LINE, borderBottomColor: INK, backgroundColor: WHITE },
  headerLeft: { paddingHorizontal: 18, paddingVertical: 16, borderRightWidth: LINE, borderRightColor: INK },
  headerCancel: { fontSize: 16, fontWeight: '600', color: INK },
  headerTitle: { flex: 1, alignSelf: 'center', textAlign: 'center', fontSize: 17, fontWeight: '800', color: INK, paddingRight: 80 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 16 },
  msg: { fontSize: 15, fontWeight: '700', color: INK, textAlign: 'center', lineHeight: 21 },
  cameraBox: { flex: 1, backgroundColor: INK, overflow: 'hidden' },
  reading: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(17,17,17,0.7)', justifyContent: 'center', alignItems: 'center', gap: 12 },
  readingText: { color: YELLOW, fontSize: 16, fontWeight: '900' },
  bottom: { padding: 16, borderTopWidth: LINE, borderTopColor: INK, backgroundColor: PAPER, gap: 10 },
  bottomRow: { flexDirection: 'row', padding: 16, gap: 8, borderTopWidth: LINE, borderTopColor: INK },
  hint: { fontSize: 12, color: MUTED, lineHeight: 17, marginTop: 4 },
  primary: { backgroundColor: YELLOW, borderWidth: LINE, borderColor: INK, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center' },
  primaryText: { fontSize: 16, fontWeight: '900', color: INK },
  secondary: { backgroundColor: WHITE, borderWidth: LINE, borderColor: INK, paddingVertical: 14, paddingHorizontal: 14, alignItems: 'center' },
  secondaryText: { fontSize: 15, fontWeight: '800', color: INK },
  disabled: { opacity: 0.4 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: INK, paddingHorizontal: 14, paddingVertical: 10 },
  barText: { color: YELLOW, fontSize: 15, fontWeight: '800' },
  barMeta: { color: YELLOW, fontSize: 15, fontWeight: '800' },
  empty: { borderWidth: LINE, borderTopWidth: 0, borderColor: INK, backgroundColor: WHITE, padding: 14, fontSize: 14, color: MUTED },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: LINE, borderTopWidth: 0, borderColor: INK, backgroundColor: WHITE, paddingHorizontal: 12, paddingVertical: 11, gap: 10 },
  box: { width: 24, height: 24, borderWidth: LINE, borderColor: INK, justifyContent: 'center', alignItems: 'center' },
  boxOn: { backgroundColor: YELLOW },
  tick: { fontSize: 15, fontWeight: '900', color: INK },
  item: { flex: 1, fontSize: 15, fontWeight: '700', color: INK },
  tag: { fontSize: 11, fontWeight: '800', color: MUTED },
});
