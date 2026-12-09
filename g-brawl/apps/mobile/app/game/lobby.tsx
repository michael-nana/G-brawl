// app/game/lobby.tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TopAlert } from '@/src/components/TopAlert';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Socket } from 'socket.io-client';
import { createGameSocket, emitGameCommand } from '@/src/api';
import { useSession } from '@/src/session/session';
import { brandFor, type BrandColors } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';

// ðŸ‘‰ METS ICI LE CHEMIN DE L'IMAGE DE LA MASCOTTE "JE NE REGARDE PAS"
const MASCOT_HIDE = require('@/assets/imgs/ordi.webp');

type CreatedRoom = { id: string; roomCode: string | null; state?: { status: string } };
type Mode = 'solo' | 'create' | 'join' | 'all';

const COPY: Record<Exclude<Mode, 'all'>, { header: string; pill: string; subtitle: string; cta: string }> = {
  solo: { header: 'Contre l\'ordi', pill: 'Manche 1', subtitle: 'L\'ordi a déjà choisi le sien.', cta: 'Valider mon mot' },
  create: { header: 'Créer une salle', pill: 'Salle privée', subtitle: 'Ton ami ne le verra pas.', cta: 'Créer ma salle' },
  join: { header: 'Rejoindre un ami', pill: 'Avec un code', subtitle: 'Puis entre le code de la salle.', cta: 'Rejoindre la salle' },
};

export default function LobbyScreen() {
  const { mode: themeMode } = useAppTheme();
  const brand = brandFor(themeMode);
  const styles = makeStyles(brand);
  const { mode: requestedMode } = useLocalSearchParams<{ mode?: string }>();
  const mode: Mode = ['solo', 'create', 'join'].includes(requestedMode ?? '') ? (requestedMode as Mode) : 'all';
  const { token } = useSession();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [code, setCode] = useState('');
  const [soloWord, setSoloWord] = useState('');
  const [creatorWord, setCreatorWord] = useState('');
  const [joinerWord, setJoinerWord] = useState('');
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [topAlert, setTopAlert] = useState('');
  const [topAlertVersion, setTopAlertVersion] = useState(0);
  const alertSequence = useRef(0);
  const showTopAlert = useCallback((message: string) => {
    alertSequence.current += 1;
    setTopAlert(message);
    setTopAlertVersion(alertSequence.current);
  }, []);
  const dismissTopAlert = useCallback(() => setTopAlert(''), []);
  const handleLobbyError = useCallback((code: string) => {
    if (code === 'ROOM_NOT_FOUND') {
      setError('');
      showTopAlert('Aucune salle ne correspond à ce code. Vérifie-le auprès de ton ami et réessaie.');
      return;
    }
    setError(code);
  }, [showTopAlert]);

  useEffect(() => {
    if (!token) return;
    const socket = createGameSocket(token);
    socketRef.current = socket;
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (cause) => { setConnected(false); setError(cause.message === 'UNAUTHORIZED' ? 'Ta session a expirÃ©. Reconnecte-toi.' : 'Connexion au serveur de jeu impossible.'); });
    socket.on('game:error', (cause: { message?: string; code?: string }) => handleLobbyError(cause.message || cause.code || 'Action impossible.'));
    socket.connect();
    return () => { socket.removeAllListeners(); socket.disconnect(); socketRef.current = null; };
  }, [token, handleLobbyError]);

  const readySocket = async () => {
    const socket = socketRef.current;
    if (!socket) throw new Error('Session indisponible. Reconnecte-toi.');
    if (socket.connected) return socket;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(new Error('Le serveur de jeu ne rÃ©pond pas.')); }, 10_000);
      const onConnect = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(new Error('Connexion au serveur de jeu impossible.')); };
      const cleanup = () => { clearTimeout(timer); socket.off('connect', onConnect); socket.off('connect_error', onError); };
      socket.once('connect', onConnect); socket.once('connect_error', onError); socket.connect();
    });
    return socket;
  };

  const createRoom = async () => {
    if (!isSecretWord(creatorWord)) { setError('Choisis un mot de 4 à  20 lettres avant de crÃ©er la salle.'); return; }
    setBusy(true); setError('');
    try {
      const socket = await readySocket();
      const room = await emitGameCommand<CreatedRoom>(socket, 'game:create', { mode: 'MULTI', word: creatorWord.trim() });
      router.replace({ pathname: '/game/[gameId]', params: { gameId: room.id } });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'CrÃ©ation de salle impossible.'); }
    finally { setBusy(false); }
  };

  const startSoloGame = async () => {
    if (!isSecretWord(soloWord)) { setError('Choisis un mot de 4 à  20 lettres pour commencer.'); return; }
    setBusy(true); setError('');
    try {
      const socket = await readySocket();
      const game = await emitGameCommand<CreatedRoom>(socket, 'game:create', { mode: 'SOLO', word: soloWord.trim() });
      router.replace({ pathname: '/game/[gameId]', params: { gameId: game.id } });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'DÃ©marrage de la partie Solo impossible.'); }
    finally { setBusy(false); }
  };

  const joinRoom = async () => {
    if (!isSecretWord(joinerWord)) { setError('Choisis un mot de 4 à  20 lettres avant de saisir le code.'); return; }
    const roomCode = code.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{6}$/u.test(roomCode)) { setError('Entre un code de salle valide de 6 caractères.'); return; }
    setBusy(true); setError('');
    try {
      const socket = await readySocket();
      const room = await emitGameCommand<CreatedRoom>(socket, 'game:join', { roomCode, word: joinerWord.trim() });
      router.replace({ pathname: '/game/[gameId]', params: { gameId: room.id } });
    } catch (cause) { handleLobbyError(cause instanceof Error ? cause.message : 'Impossible de rejoindre cette salle.'); }
    finally { setBusy(false); }
  };

  /* ---------------- donnÃ©es dÃ©pendantes du mode ---------------- */
  const word = mode === 'create' ? creatorWord : mode === 'join' ? joinerWord : soloWord;
  const setWord = mode === 'create' ? setCreatorWord : mode === 'join' ? setJoinerWord : setSoloWord;
  const submit = mode === 'create' ? createRoom : mode === 'join' ? joinRoom : startSoloGame;
  const canSubmit = isSecretWord(word) && (mode !== 'join' || code.length === 6);
  const letters = word.trim().toUpperCase().split('').filter(Boolean);
  const copy = mode === 'all' ? null : COPY[mode];

  return (
    <SafeAreaView style={styles.safe}>
      <TopAlert message={topAlert} version={topAlertVersion} onDismiss={dismissTopAlert} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* En-tÃªte */}
          <View style={styles.header}>
            <Pressable onPress={() => router.back()} hitSlop={12} style={styles.headerSide}>
              <MaterialCommunityIcons name="chevron-left" size={34} color={brand.ink} />
            </Pressable>
            <Text style={styles.headerTitle}>{copy?.header ?? 'Modes de jeu'}</Text>
            <View style={[styles.headerSide, { alignItems: 'flex-end' }]}>
              {copy ? <View style={styles.pill}><Text style={styles.pillText}>{copy.pill}</Text></View> : null}
            </View>
          </View>

          {mode === 'all' ? (
            <View style={{ marginTop: 28 }}>
              <Text style={styles.title}>Choisis ton mode</Text>
              {([
                ['solo', 'robot-outline', 'Jouer contre l\'ordi', 'Entraîne-toi contre le bot'],
                ['create', 'account-multiple-plus-outline', 'Créer une salle', 'Invite un ami avec ton code'],
                ['join', 'key-variant', 'Rejoindre un ami', 'Entre le code de sa salle'],
              ] as const).map(([m, icon, t, hint]) => (
                <Pressable
                  key={m}
                  onPress={() => router.replace({ pathname: '/game/lobby', params: { mode: m } })}
                  style={({ pressed }) => [styles.modeCard, pressed && styles.pressed]}
                >
                  <View style={styles.modeIcon}><MaterialCommunityIcons name={icon} size={24} color={brand.red} /></View>
                  <View style={{ flex: 1, marginLeft: 14 }}>
                    <Text style={styles.modeTitle}>{t}</Text>
                    <Text style={styles.modeHint}>{hint}</Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={28} color={brand.ink} />
                </Pressable>
              ))}
            </View>
          ) : (
            <>
              {/* Titre + mascotte */}
              <View style={styles.hero}>
                <View style={styles.heroText}>
                  <Text style={styles.title}>Choisis ton{'\n'}mot secret</Text>
                  <Text style={styles.subtitle}>{copy!.subtitle}</Text>
                </View>
                <View style={styles.mascotBox}>
                  <Image source={MASCOT_HIDE} style={styles.mascot} resizeMode="contain" />
                  <Text style={styles.caption}>Je ne regarde pas !</Text>
                </View>
              </View>

              {/* Saisie du mot */}
              {mode === 'join' ? <Text style={styles.label}>TON MOT SECRET</Text> : null}
              <View style={styles.inputCard}>
                <TextInput
                  value={word}
                  onChangeText={setWord}
                  placeholder="GALAXIE"
                  placeholderTextColor={brand.muted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={20}
                  secureTextEntry={hidden}
                  style={styles.input}
                />
                <Pressable onPress={() => setHidden((v) => !v)} hitSlop={12}>
                  <MaterialCommunityIcons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={30} color={brand.muted} />
                </Pressable>
              </View>

              {/* Cases des lettres */}
              {letters.length > 0 ? (
                <View style={styles.tiles}>
                  {letters.map((l, i) => (
                    <View key={`${l}-${i}`} style={styles.tile}>
                      <Text style={styles.tileText}>{hidden ? '\'¢' : l}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <Text style={styles.hint}>
                {letters.length > 0 ? `${letters.length} lettre${letters.length > 1 ? 's' : ''} à· ` : ''}4 à 20 lettres, sans accent
              </Text>

              {/* Code de salle (rejoindre) */}
              {mode === 'join' ? (
                <>
                  <Text style={[styles.label, { marginTop: 8 }]}>CODE DE SALLE</Text>
                  <View style={styles.inputCard}>
                    <TextInput
                      value={code}
                      onChangeText={(value) => setCode(value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/gu, '').slice(0, 6))}
                      placeholder="A2BCDE"
                      placeholderTextColor={brand.muted}
                      maxLength={6}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      style={styles.input}
                    />
                    <MaterialCommunityIcons name="key-variant" size={28} color={brand.red} />
                  </View>
                </>
              ) : null}

              {/* Bouton principal */}
              <Pressable
                onPress={() => void submit()}
                disabled={!canSubmit || busy}
                style={({ pressed }) => [styles.primary, (!canSubmit || busy) && styles.disabled, pressed && styles.pressed]}
              >
                <Text style={styles.primaryText}>{copy!.cta}</Text>
                {busy ? <ActivityIndicator color={brand.bg} /> : <MaterialCommunityIcons name="arrow-right" size={28} color={brand.bg} />}
              </Pressable>

              {error ? (
                <View style={styles.notice}>
                  <MaterialCommunityIcons name="alert-circle-outline" size={18} color={brand.red} />
                  <Text style={styles.noticeText}>{error}</Text>
                </View>
              ) : null}

              <View style={styles.connection}>
                <View style={[styles.dot, { backgroundColor: connected ? brand.ink : brand.red }]} />
                <Text style={styles.connectionText}>{connected ? 'Serveur de jeu connecté' : 'Connexion au serveur…'}</Text>
              </View>
              <Text style={styles.note}>Chaque occurrence de lettre trouve rapporte 1 point. Une victoire contre le bot en rapporte 10.</Text>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function isSecretWord(value: string) {
  const normalized = value.trim().normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toUpperCase();
  return /^[A-Z]{4,20}$/u.test(normalized);
}

const makeStyles = (brand: BrandColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.bg },
  content: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 40 },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52 },
  headerSide: { width: 96 },
  headerTitle: { color: brand.ink, fontSize: 22, fontWeight: '800' },
  pill: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, backgroundColor: brand.soft },
  pillText: { color: brand.ink, fontSize: 12, fontWeight: '700' },

  hero: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 14, marginBottom: 26 },
  heroText: { flex: 1.15, paddingTop: 40, zIndex: 1 },
  title: { color: brand.ink, fontSize: 44, fontWeight: '900', letterSpacing: -2.5, lineHeight: 46 },
  subtitle: { color: brand.muted, fontSize: 17, marginTop: 12 },
  mascotBox: { flex: 1, alignItems: 'center' },
  mascot: { width: '100%', height: 170 },
  caption: { color: brand.muted, fontSize: 13, marginTop: 6 },

  label: { color: brand.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.3, marginBottom: 8 },
  inputCard: {
    flexDirection: 'row', alignItems: 'center', height: 78, paddingHorizontal: 22, borderRadius: 26,
    backgroundColor: brand.panel, borderWidth: 1, borderColor: brand.border, marginBottom: 16,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  input: { flex: 1, color: brand.ink, fontSize: 30, fontWeight: '900', letterSpacing: 10, paddingVertical: 0 },

  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  tile: { width: 46, height: 56, borderRadius: 14, backgroundColor: brand.soft, alignItems: 'center', justifyContent: 'center' },
  tileText: { color: brand.ink, fontSize: 24, fontWeight: '900' },
  hint: { color: brand.muted, fontSize: 14, textAlign: 'center', marginBottom: 22 },

  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 68, paddingHorizontal: 22, borderRadius: 24, backgroundColor: brand.ink },
  primaryText: { color: brand.bg, fontSize: 20, fontWeight: '800' },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },

  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: '#FDECEC' },
  noticeText: { flex: 1, color: brand.red, fontSize: 13, fontWeight: '600' },

  connection: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 20, marginBottom: 10 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  connectionText: { color: brand.muted, fontSize: 11 },
  note: { color: brand.muted, fontSize: 11, textAlign: 'center', lineHeight: 16 },

  modeCard: {
    flexDirection: 'row', alignItems: 'center', minHeight: 82, paddingHorizontal: 18, borderRadius: 22, marginTop: 14,
    backgroundColor: brand.panel, borderWidth: 1, borderColor: brand.border,
  },
  modeIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#FDECEC', alignItems: 'center', justifyContent: 'center' },
  modeTitle: { color: brand.ink, fontSize: 18, fontWeight: '800' },
  modeHint: { color: brand.muted, fontSize: 14, marginTop: 3 },
});

