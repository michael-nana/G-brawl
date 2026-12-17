// app/game/[gameId].tsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  useWindowDimensions,
  Share
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TopAlert } from '@/src/components/TopAlert';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Socket } from 'socket.io-client';
import { createGameSocket, emitGameCommand, getGame, getMoves, getMyPoints, getPowerUps, getProfile, type PowerUp, type PublicGame, type PublicMove, resolveImageUrl } from '@/src/api';
import { useSession } from '@/src/session/session';
import { brandFor, type BrandColors } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';
import * as Clipboard from 'expo-clipboard';

// ?? chemins � rediriger
const MASCOT_INVITE = require('@/assets/imgs/messager.webp'); // hibou avec l'enveloppe

// 👉 METS ICI LES CHEMINS DE TES 2 MASCOTTES
const MASCOT_FOUND = require('@/assets/imgs/trouvelettre.webp'); // quand TU trouves une lettre
const MASCOT_WAIT = require('@/assets/imgs/reflechi.webp'); // quand le BOT joue

// Si ton serveur renvoie des positions qui commencent à 0, laisse 1 (affiche 2 pour l'index 1).
// Si elles commencent déjà à 1, mets 0.
const POSITION_OFFSET = 1;

const GREEN = '#43A95A';
const GREEN_SOFT = '#EEF8F0';
const RED_SOFT = '#FDECEC';

export default function GameScreen() {
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const styles = makeStyles(brand);
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const { token, user, updateUser } = useSession();
  const { width } = useWindowDimensions();
  const socketRef = useRef<Socket | null>(null);
  const [game, setGame] = useState<PublicGame | null>(null);
  const [moves, setMoves] = useState<PublicMove[]>([]);
  const [powerUps, setPowerUps] = useState<PowerUp[]>([]);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [topAlert, setTopAlert] = useState('');
  const [topAlertVersion, setTopAlertVersion] = useState(0);
  const alertSequence = useRef(0);
  const [secret, setSecret] = useState('');
  const [letter, setLetter] = useState('');
  const [guess, setGuess] = useState('');
  const [now, setNow] = useState(0);
  const profileSynced = useRef(false);
  const soloResultOpened = useRef(false);
  const multiResultOpened = useRef(false);
  const showTopAlert = useCallback((message: string) => {
    alertSequence.current += 1;
    setTopAlert(message);
    setTopAlertVersion(alertSequence.current);
  }, []);
  const dismissTopAlert = useCallback(() => setTopAlert(''), []);
  const handleGameError = useCallback((code?: string) => {
    setBusy(false);
    if (code === 'LETTER_ALREADY_GUESSED') {
      setError('');
      showTopAlert('Cette lettre a déjà été demandée.');
      return;
    }
    setError(friendlyGameError(code));
  }, [showTopAlert]);

  useEffect(() => {
    if (!gameId || !token) return;
    let active = true;
    void Promise.all([getGame(gameId), getMoves(gameId)]).then(([state, history]) => {
      if (!active) return;
      setGame(state); setMoves(history);
    }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Partie introuvable.'); }).finally(() => { if (active) setLoading(false); });

    const socket = createGameSocket(token);
    socketRef.current = socket;
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (cause) => { setConnected(false); setError(cause.message === 'UNAUTHORIZED' ? 'Ta session a expiré.' : 'Connexion de jeu interrompue.'); });
    socket.on('game:state', (state: PublicGame) => { if (state.id === gameId) setGame(state); });
    socket.on('game:move', (move: PublicMove) => setMoves((current) => current.some((item) => item.id === move.id) ? current : [...current, move]));
    socket.on('game:error', (cause: { message?: string; code?: string }) => handleGameError(cause.message || cause.code));
    socket.connect();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { active = false; clearInterval(clock); socket.removeAllListeners(); socket.disconnect(); socketRef.current = null; };
  }, [gameId, token, handleGameError]);

  useEffect(() => {
    if (!game || game.mode !== 'SOLO' || !['FINISHED', 'ABANDONED', 'CANCELLED'].includes(game.status) || soloResultOpened.current) return;
    soloResultOpened.current = true;
    router.replace({ pathname: '/game/solo-result', params: { gameId } });
  }, [game, gameId]);

  useEffect(() => {
    if (!game || game.mode !== 'MULTI' || !['FINISHED', 'ABANDONED', 'CANCELLED'].includes(game.status) || multiResultOpened.current) return;
    multiResultOpened.current = true;
    router.replace({ pathname: '/game/multi-result', params: { gameId } });
  }, [game, gameId]);
  const currentGameId = game?.id;
  const currentGameMode = game?.mode;
  useEffect(() => {
    if (!currentGameId || !currentGameMode) return;
    let active = true;
    void Promise.all([getMyPoints(), getPowerUps(currentGameMode)]).then(([points, catalog]) => {
      if (!active) return;
      updateUser({ balance: points.balance });
      setPowerUps(catalog);
    }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Impossible de charger les bonus.'); });
    return () => { active = false; };
  }, [currentGameId, currentGameMode, updateUser]);

  const me = useMemo(() => game?.players.find((player) => player.userId === user?.id), [game, user?.id]);
  const opponent = useMemo(() => game?.players.find((player) => player.userId !== user?.id), [game, user?.id]);
  const isMyTurn = Boolean(game?.currentPlayerId && game.currentPlayerId === me?.id);

  const scoreOf = (player?: { id: string; result?: string | null }) => {
    if (!player) return 0;
    const letters = moves
      .filter((m) => m.playerId === player.id && m.type === 'LETTER_REQUEST' && m.result === 'HIT')
      .reduce((total, m) => total + m.revealedPositions.length, 0);
    return letters + (player.result === 'WON' ? (game?.mode === 'SOLO' ? 10 : 20) : 0);
  };
  const myScore = scoreOf(me);
  const opponentScore = scoreOf(opponent);
  const pointsEarned = myScore;
  const seconds = game?.turnDeadline && now > 0 ? Math.max(0, Math.ceil((new Date(game.turnDeadline).getTime() - now) / 1000)) : null;

  useEffect(() => {
    if (!game || !['FINISHED', 'ABANDONED'].includes(game.status) || profileSynced.current) return;
    profileSynced.current = true;
    void getProfile().then((profile) => updateUser({ balance: profile.balance })).catch(() => undefined);
  }, [game, updateUser]);

  const readySocket = async () => {
    const socket = socketRef.current;
    if (!socket) throw new Error('Connexion de jeu indisponible.');
    if (socket.connected) return socket;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(new Error('Le serveur de jeu ne répond pas.')); }, 10_000);
      const onConnect = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(new Error('Connexion au serveur de jeu impossible.')); };
      const cleanup = () => { clearTimeout(timer); socket.off('connect', onConnect); socket.off('connect_error', onError); };
      socket.once('connect', onConnect); socket.once('connect_error', onError); socket.connect();
    });
    return socket;
  };
  const act = async (event: string, payload: object) => {
    setBusy(true); setError('');
    try {
      await emitGameCommand(await readySocket(), event, { gameId, ...payload });
      const points = await getMyPoints();
      updateUser({ balance: points.balance });
    }
    catch (cause) { handleGameError(cause instanceof Error ? cause.message : undefined); }
    finally { setBusy(false); }
  };

  const handlePowerUp = async (code: PowerUp['code']) => {
    setBusy(true); setError('');
    try {
      await emitGameCommand(await readySocket(), 'game:usePowerUp', { gameId, code });
      const points = await getMyPoints();
      updateUser({ balance: points.balance });
    } catch (cause) { handleGameError(cause instanceof Error ? cause.message : undefined); }
    finally { setBusy(false); }
  };

  const submitSecret = () => {
    const normalized = secret.trim().normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toUpperCase();
    if (!/^[A-Z]{4,20}$/u.test(normalized)) { setError('Choisis un mot de 4 à 20 lettres.'); return; }
    void act('game:setSecret', { word: secret.trim() }).then(() => setSecret(''));
  };
  const submitLetter = () => {
    const normalized = letter.trim().normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toUpperCase();
    if (!/^[A-Z]$/u.test(normalized)) { setError('Entre une seule lettre.'); return; }
    if (me?.guessedLetters.some((requested) => requested.toUpperCase() === normalized)) {
      setError('');
      showTopAlert('Cette lettre a déjà été demandée.');
      return;
    }
    void act('game:requestLetter', { letter: normalized }).then(() => setLetter(''));
  };
  const submitGuess = () => {
    if (!guess.trim()) { setError('Entre le mot que tu veux tenter.'); return; }
    void act('game:guessWord', { word: guess.trim() }).then(() => setGuess(''));
  };

  /* ---------------------------- états simples ---------------------------- */
  if (loading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={brand.ink} style={{ marginTop: 80 }} /></SafeAreaView>;
  if (!game) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={{ padding: 22 }}>
          <Text style={styles.bigTitle}>Salle inaccessible</Text>
          {error ? <ErrorBox text={error} /> : null}
          <Pressable onPress={() => router.back()} style={[styles.primary, { marginTop: 20 }]}><Text style={styles.primaryText}>Retour</Text></Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (game.status === 'WAITING') {
  return <WaitingRoom game={game} userId={user?.id} busy={busy} onStart={() => void act('game:start', {})} />;
}

  const mySecretSubmitted = me?.pattern !== null && me?.pattern !== undefined;
  const finished = game.status === 'FINISHED' || game.status === 'ABANDONED' || game.status === 'CANCELLED';
  const oppLabel = game.mode === 'SOLO' ? 'l\'ordi' : opponent?.nickname ?? 'ton adversaire';
  const oppCap = game.mode === 'SOLO' ? 'L\'ordi' : opponent?.nickname ?? 'Adversaire';

  const myRequests = lettersAsked(moves, me?.id);
  const oppRequests = lettersAsked(moves, opponent?.id);
  const oppHitLetters = new Set(oppRequests.filter((r) => r.hit).map((r) => r.letter));
  const lastMove = moves[moves.length - 1];
  const lastOppRequest = [...moves].reverse().find((m) => m.playerId === opponent?.id && m.type === 'LETTER_REQUEST');
  const iFoundSomething = Boolean(lastMove && lastMove.playerId === me?.id && (lastMove.result === 'HIT' || lastMove.result === 'CORRECT'));
  const innerWidth = width - 44 - 36;

  const bannerInfo = lastMove ? bannerFor(lastMove, me?.id, oppCap) : null;

  const fmt = (s: number | null) => (s === null ? '–:––' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

  return (
    <SafeAreaView style={styles.safe}>
      <TopAlert message={topAlert} version={topAlertVersion} onDismiss={dismissTopAlert} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* ---------------- En-tête ---------------- */}
          <View style={styles.topRow}>
            <Pressable onPress={() => router.back()} hitSlop={12} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={30} color={brand.ink} />
            </Pressable>
            <View style={styles.scoreboard}>
              <Text style={styles.scoreName}>Toi</Text><Text style={styles.scoreValue}>{myScore}</Text>
              <Text style={styles.scoreVs}>vs</Text>
              <Text style={styles.scoreName}>{game.mode === 'SOLO' ? 'Ordi' : (opponent?.nickname ?? 'Adv.').slice(0, 8)}</Text><Text style={styles.scoreValue}>{opponentScore}</Text>
            </View>
            <View style={styles.timerBox}>
              {game.status === 'IN_PROGRESS' ? <Text style={styles.timerText}>{fmt(seconds)}</Text> : <View style={[styles.dot, { backgroundColor: connected ? GREEN : brand.red }]} />}
            </View>
          </View>

          <View style={{ alignItems: 'center', marginBottom: 14 }}>
            <View style={[styles.statusPill, game.status === 'IN_PROGRESS' && isMyTurn ? styles.statusOn : styles.statusOff]}>
              <Text style={[styles.statusText, game.status === 'IN_PROGRESS' && isMyTurn && { color: brand.bg }]}>
                {game.status === 'IN_PROGRESS' ? (isMyTurn ? 'A toi de jouer' : `Tour de ${oppLabel}`) : statusLabel(game.status)}
              </Text>
            </View>
          </View>

          {error ? <ErrorBox text={error} /> : null}

          {/* ---------------- Salle d'attente ---------------- */}
            

          {/* ---------------- Choix du mot secret ---------------- */}
          {game.status === 'SETUP' ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{mySecretSubmitted ? 'Ton mot est verrouillé' : 'Choisis ton mot secret'}</Text>
              <Text style={[styles.muted, { marginTop: 6 }]}>
                {mySecretSubmitted ? 'Le jeu démarre dès que ton adversaire a choisi le sien.' : 'Choisis de 4 à 20 lettres. Ton adversaire ne le verra pas avant la fin.'}
              </Text>
              {!mySecretSubmitted ? (
                <>
                  <View style={[styles.inputRow, { marginTop: 16 }]}>
                    <TextInput value={secret} onChangeText={setSecret} placeholder="GALAXIE" placeholderTextColor={brand.muted} autoCapitalize="characters" autoCorrect={false} maxLength={20} style={styles.bigInput} />
                  </View>
                  <Pressable onPress={submitSecret} disabled={busy || secret.trim().length < 4} style={[styles.primary, (busy || secret.trim().length < 4) && styles.disabled, { marginTop: 12 }]}>
                    <Text style={styles.primaryText}>Verrouiller mon mot</Text>
                    {busy ? <ActivityIndicator color={brand.bg} /> : <MaterialCommunityIcons name="lock-outline" size={24} color={brand.bg} />}
                  </Pressable>
                </>
              ) : <ActivityIndicator color={brand.ink} style={{ marginTop: 16 }} />}
            </View>
          ) : null}

          {/* ---------------- Partie en cours / terminée ---------------- */}
          {game.status === 'IN_PROGRESS' || finished ? (
            <>
              {/* === TOUR DU BOT / ADVERSAIRE === */}
              {!finished && !isMyTurn ? (
                <>
                  <View style={[styles.card, { alignItems: 'center' }]}>
                    <Text style={[styles.cardLabel, { alignSelf: 'flex-start' }]}>{oppCap} demande</Text>
                    <Text style={styles.hugeLetter}>{lastOppRequest?.letter ?? '?'}</Text>
                    <Text style={styles.ask}>{lastOppRequest?.letter ? `As-tu la lettre ${lastOppRequest.letter} ?` : 'Réflexion en cours !'}</Text>
                    <View style={styles.dots}>{[0, 1, 2].map((i) => <View key={i} style={styles.dotGray} />)}</View>
                  </View>
                  {bannerInfo ? <Banner info={bannerInfo} /> : null}
                  <MyWordCard pattern={me?.pattern} hitLetters={oppHitLetters} innerWidth={innerWidth} />
                  <View style={styles.card}>
                    <Text style={styles.cardLabel}>Lettres de {oppLabel}</Text>
                    <Chips items={oppRequests} />
                  </View>
                  <View style={styles.lockRow}>
                    <MaterialCommunityIcons name="lightbulb-outline" size={20} color={brand.muted} />
                    <Text style={styles.lockText}>Tu peux tenter de deviner le mot, même hors de ton tour.</Text>
                  </View>
                  <View style={[styles.card, styles.waitCard]}>
                    <Image source={MASCOT_WAIT} style={styles.waitMascot} resizeMode="contain" />
                    <Text style={styles.waitText}>Patience, ton tour arrive.</Text>
                  </View>
                </>
              ) : (
                <>
                  {/* === À TOI / FIN === */}
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Mot de {oppLabel}</Text>
                    <Tiles cells={parsePattern(opponent?.pattern).map((l) => ({ letter: l, on: l !== null }))} size={tileSize(parsePattern(opponent?.pattern).length || 5, innerWidth)} numbered />
                  </View>

                  {bannerInfo ? <Banner info={bannerInfo} mascot={iFoundSomething} /> : null}

                  <MyWordCard pattern={me?.pattern} hitLetters={oppHitLetters} innerWidth={innerWidth} />

                  <Text style={styles.sectionTitle}>Lettre demandée</Text>
                  <Chips items={myRequests} empty="Aucune pour l'instant" />

                  {!finished ? (
                    <>
                      {/* lettre */}
                      <View style={styles.askRow}>
                        <TextInput
                          value={letter}
                          onChangeText={(value) => setLetter(value.toUpperCase().slice(-1))}
                          placeholder="A"
                          placeholderTextColor={brand.muted}
                          autoCapitalize="characters"
                          maxLength={1}
                          style={styles.letterInput}
                        />
                        <Pressable onPress={submitLetter} disabled={busy || !letter.trim()} style={[styles.askBtn, (busy || !letter.trim()) && styles.disabled]}>
                          <Text style={styles.askBtnText}>Demander cette lettre</Text>
                        </Pressable>
                      </View>

                      <Text style={styles.hint}>1 point par lettre trouvée à la victoire +{game.mode === 'SOLO' ? 10 : 20}</Text>

                      {/* bonus */}
                      {powerUps.length ? (
                        <View style={[styles.card, { marginTop: 18 }]}>
                          <Text style={styles.cardTitle}>Bonus  {user?.balance ?? 0} points</Text>
                          <Text style={[styles.muted, { marginTop: 4 }]}>Ils ne consomment pas ton tour. Le prix est retiré de ton solde.</Text>
                          <View style={styles.powerRow}>
                            {powerUps.map((p) => {
                              const off = busy || (user?.balance ?? 0) < p.cost;
                              return (
                                <Pressable key={p.code} onPress={() => void handlePowerUp(p.code)} disabled={off} style={[styles.powerChip, off && styles.disabled]}>
                                  <MaterialCommunityIcons name="feather" size={16} color={brand.red} />
                                  <Text style={styles.powerText}>{p.name} : {p.cost} pts</Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                      ) : null}
                    </>
                  ) : (
                    <View style={[styles.card, styles.resultCard]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.bigTitle}>{me?.result === 'WON' ? 'Victoire !' : 'Partie terminée'}</Text>
                        <Text style={[styles.muted, { marginTop: 6 }]}>
                          {game.endReason ? statusLabel(game.endReason) : statusLabel(game.status)} : {pointsEarned} point{pointsEarned === 1 ? '' : 's'} gagné{pointsEarned === 1 ? '' : 's'}.
                        </Text>
                        <Pressable onPress={() => router.replace('/(tabs)')} style={[styles.primary, { marginTop: 16, height: 54 }]}>
                          <Text style={[styles.primaryText, { fontSize: 17 }]}>Retour à l'accueil</Text>
                        </Pressable>
                      </View>
                      {me?.result === 'WON' ? <Image source={MASCOT_FOUND} style={styles.resultMascot} resizeMode="contain" /> : null}
                    </View>
                  )}
                </>
              )}
              {!finished ? (
                <View style={styles.askRow}>
                  <TextInput
                    value={guess}
                    onChangeText={setGuess}
                    placeholder="Deviner le mot !"
                    placeholderTextColor="#B5B2AC"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={40}
                    style={styles.guessInput}
                  />
                  <Pressable onPress={submitGuess} disabled={busy || !guess.trim()} style={[styles.guessBtn, (busy || !guess.trim()) && styles.disabled]}>
                    {busy ? <ActivityIndicator color={brand.bg} /> : <Text style={styles.guessBtnText}>Deviner</Text>}
                  </Pressable>
                </View>
              ) : null}
            </>
          ) : null}

          {/* ---------------- Historique ---------------- */}
          {moves.length ? (
            <View style={{ marginTop: 22 }}>
              <Text style={styles.sectionTitle}>Historique des coups</Text>
              {moves.slice(-8).reverse().map((move) => (
                <View key={move.id} style={styles.moveRow}>
                  <View style={[styles.moveDot, { backgroundColor: move.result === 'HIT' || move.result === 'CORRECT' ? GREEN : move.result === 'MISS' ? brand.red : brand.muted }]} />
                  <Text style={styles.moveText}><Text style={styles.moveName}>{move.nickname}</Text>{'  '}{describeMove(move)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/* ====================================================================== */
/*  Petits composants                                                      */
/* ====================================================================== */
type Cell = { letter: string | null; on: boolean };

function tileSize(count: number, avail: number) {
  return Math.max(28, Math.min(52, Math.floor((avail - 8 * (count - 1)) / count)));
}

function Tiles({ cells, size, numbered }: { cells: Cell[]; size: number; numbered?: boolean }) {
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const styles = makeStyles(brand);
  const list = cells.length ? cells : Array.from({ length: 5 }, () => ({ letter: null, on: false }));
  return (
    <View style={styles.tilesWrap}>
      {list.map((c, i) => (
        <View key={i} style={{ alignItems: 'center' }}>
          <View style={[styles.tile, { width: size, height: size * 1.15 }, c.on && styles.tileOn]}>
            <Text style={[styles.tileText, { fontSize: size * 0.5 }, c.on && { color: brand.bg }]}>{c.letter ?? ''}</Text>
          </View>
          {numbered ? <Text style={[styles.tileIndex, c.on && { color: brand.ink, fontWeight: '800' }]}>{i + 1}</Text> : null}
        </View>
      ))}
    </View>
  );
}

function MyWordCard({ pattern, hitLetters, innerWidth }: { pattern?: string | null; hitLetters: Set<string>; innerWidth: number }) {
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const styles = makeStyles(brand);
  const letters = parsePattern(pattern);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Ton mot</Text>
      <Tiles cells={letters.map((l) => ({ letter: l, on: l !== null && hitLetters.has(l) }))} size={tileSize(letters.length || 5, innerWidth)} />
    </View>
  );
}

function Chips({ items, empty }: { items: { letter: string; hit: boolean }[]; empty?: string }) {
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const styles = makeStyles(brand);
  if (!items.length) return <Text style={[styles.muted, { marginTop: 8 }]}>{empty ?? 'Aucune'}</Text>;
  return (
    <View style={styles.chips}>
      {items.map((it) => (
        <View key={it.letter} style={styles.chip}>
          <Text style={[styles.chipLetter, !it.hit && styles.chipMiss]}>{it.letter}</Text>
          <View style={[styles.dot, { backgroundColor: it.hit ? GREEN : brand.red }]} />
        </View>
      ))}
    </View>
  );
}

type BannerData = { text: string; tone: 'good' | 'bad' | 'neutral' };

function Banner({ info, mascot }: { info: BannerData; mascot?: boolean }) {
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const styles = makeStyles(brand);
  const bg = info.tone === 'good' ? GREEN_SOFT : info.tone === 'bad' ? RED_SOFT : brand.soft;
  const border = info.tone === 'good' ? '#D7EBDB' : info.tone === 'bad' ? '#F3CFCF' : brand.border;
  const dotColor = info.tone === 'good' ? GREEN : info.tone === 'bad' ? brand.red : brand.muted;
  return (
    <View style={{ marginTop: mascot ? 26 : 0, marginBottom: 12 }}>
      <View style={[styles.banner, { backgroundColor: bg, borderColor: border, paddingRight: mascot ? 118 : 16 }]}>
        <View style={[styles.dotBig, { backgroundColor: dotColor }]} />
        <Text style={styles.bannerText}>{info.text}</Text>
      </View>
      {mascot ? <Image source={MASCOT_FOUND} style={styles.bannerMascot} resizeMode="contain" /> : null}
    </View>
  );
}

function ErrorBox({ text }: { text: string }) {
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const styles = makeStyles(brand);
  return (
    <View style={styles.notice}>
      <MaterialCommunityIcons name="alert-circle-outline" size={18} color={brand.red} />
      <Text style={styles.noticeText}>{text}</Text>
    </View>
  );
}

function WaitingRoom({ game, userId, busy, onStart }: { game: PublicGame; userId?: string; busy: boolean; onStart(): void }) {
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const styles = makeStyles(brand);
  const { width } = useWindowDimensions();
  const [copied, setCopied] = useState(false);
  const host = game.players.find((player) => player.turnOrder === 0);
  const opponent = game.players.find((player) => player.turnOrder === 1);
  const isHost = host?.userId === userId;
  const canStart = isHost && Boolean(opponent) && !busy;
  const chars = (game.roomCode ?? '------').split('');
  const gap = 10;
  const tile = Math.min(78, Math.floor((width - 44 - gap * (chars.length - 1)) / chars.length));

  const copy = async () => {
    if (!game.roomCode) return;
    await Clipboard.setStringAsync(game.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const share = () => { if (game.roomCode) void Share.share({ message: `Rejoins ma partie ! Code de la salle : ${game.roomCode}` }); };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.roomContent} showsVerticalScrollIndicator={false}>
        <View style={styles.roomHeader}>
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.roomBack}>
            <MaterialCommunityIcons name="chevron-left" size={34} color={brand.ink} />
          </Pressable>
          <Text style={styles.roomHeaderTitle}>Jouer avec un ami</Text>
          <View style={styles.roomBack} />
        </View>

        <View style={{ alignItems: 'center' }}>
          <Image source={MASCOT_INVITE} style={styles.roomMascot} resizeMode="contain" />
          <View style={styles.roomShadow} />
        </View>

        <Text style={styles.roomTitle}>{opponent ? 'Les deux joueurs sont prets' : 'Ta salle est prete'}</Text>
        <Text style={styles.roomSubtitle}>{opponent ? 'L\'hote peut lancer la partie.' : 'Partage ce code à ton ami.'}</Text>

        <View style={[styles.roomCodeRow, { gap }]}>
          {chars.map((ch, i) => (
            <View key={i} style={[styles.roomCodeTile, { width: tile, height: tile * 1.1 }]}>
              <Text selectable style={[styles.roomCodeChar, { fontSize: tile * 0.55 }]}>{ch}</Text>
            </View>
          ))}
        </View>

        <View style={styles.roomActions}>
          <Pressable onPress={() => void copy()} style={({ pressed }) => [styles.roomBtn, styles.roomBtnLight, pressed && styles.roomPressed]}>
            <MaterialCommunityIcons name={copied ? 'check' : 'content-copy'} size={22} color={brand.ink} />
            <Text style={styles.roomBtnLightText}>{copied ? 'Copié' : 'Copier'}</Text>
          </Pressable>
          <Pressable onPress={share} style={({ pressed }) => [styles.roomBtn, styles.roomBtnDark, pressed && styles.roomPressed]}>
            <MaterialCommunityIcons name="export-variant" size={22} color={brand.bg} />
            <Text style={styles.roomBtnDarkText}>Partager</Text>
          </Pressable>
        </View>

        <View style={styles.roomCard}>
          <Text style={styles.roomCardTitle}>Joueurs : {game.players.length}/2</Text>
          {[host, opponent].map((player, index) => (
            <View key={player?.id ?? `empty-${index}`} style={[styles.roomPlayer, index === 1 && styles.roomPlayerBorder]}>
              {player?.avatar?.imageUrl ? (
                <Image source={{ uri: resolveImageUrl(player.avatar.imageUrl) }} style={styles.roomAvatar} />
              ) : (
                <View style={[styles.roomAvatar, styles.roomAvatarPlaceholder]}>
                  <MaterialCommunityIcons name="account" size={28} color={brand.muted} />
                </View>
              )}
              <Text style={styles.roomPlayerName} numberOfLines={1}>{player?.nickname ?? 'En attente d\'un ami'}</Text>
              {player ? <View style={styles.roomBadge}><Text style={styles.roomBadgeText}>{index === 0 ? 'Hôte' : 'Prêt'}</Text></View> : null}
            </View>
          ))}
        </View>

        <Text style={styles.roomRules}>Mêmes règles : +1 par lettre, +5 ou -5 pour le mot</Text>

        <Pressable
          onPress={onStart}
          disabled={!canStart}
          style={({ pressed }) => [styles.roomLaunch, !canStart && styles.roomLaunchDisabled, pressed && canStart && styles.roomPressed]}
        >
          <View style={{ alignItems: 'center' }}>
            <Text style={[styles.roomLaunchTitle, !canStart && styles.roomLaunchTitleDisabled]}>
              {busy ? 'Démarrage' : isHost ? (opponent ? 'Lancer la partie' : 'En attente d\'un ami') : 'En attente de l\'hôte'}
            </Text>
            <Text style={[styles.roomLaunchSub, !canStart && styles.roomLaunchSubDisabled]}>
              {isHost ? (opponent ? 'Les deux joueurs sont prêts' : '2 joueurs requis') : `${host?.nickname ?? 'L\'hôte'} lancera la partie`}
            </Text>
          </View>
          {busy ? <ActivityIndicator color={brand.bg} /> : null}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
/* ====================================================================== */
/*  Aides                                                                  */
/* ====================================================================== */
function parsePattern(pattern?: string | null): (string | null)[] {
  const raw = (pattern ?? '').replace(/\s+/gu, '');
  return Array.from(raw).map((ch) => (/\p{L}/u.test(ch) ? ch.toUpperCase() : null));
}

function lettersAsked(moves: PublicMove[], playerId?: string) {
  const seen = new Map<string, boolean>();
  for (const m of moves) {
    if (m.playerId === playerId && m.type === 'LETTER_REQUEST' && m.letter) seen.set(m.letter.toUpperCase(), m.result === 'HIT');
  }
  return [...seen.entries()].map(([letter, hit]) => ({ letter, hit }));
}

function positionsText(positions: number[]) {
  const p = positions.map((n) => n + POSITION_OFFSET);
  if (p.length === 0) return '';
  if (p.length === 1) return `en position ${p[0]}`;
  return `en positions ${p.slice(0, -1).join(', ')} et ${p[p.length - 1]}`;
}

function bannerFor(move: PublicMove, myId: string | undefined, oppCap: string): BannerData {
  const mine = move.playerId === myId;
  const L = move.letter?.toUpperCase() ?? '';
  if (move.type === 'LETTER_REQUEST') {
    if (move.result === 'HIT') {
      const n = move.revealedPositions.length;
      return mine
        ? { tone: 'good', text: `Tu as trouvé ${L} ${positionsText(move.revealedPositions)} : +${n}` }
        : { tone: 'bad', text: `${oppCap} a trouvé ${L} ${positionsText(move.revealedPositions)}` };
    }
    return mine
      ? { tone: 'bad', text: `Pas de ${L} dans son mot.` }
      : { tone: 'bad', text: `Pas de ${L} dans ton mot. A toi de jouer.` };
  }
  if (move.type === 'WORD_GUESS') {
    const ok = move.result === 'CORRECT';
    return mine
      ? { tone: ok ? 'good' : 'bad', text: ok ? 'Tu as trouvé le mot !' : 'Mauvais mot, dommage.' }
      : { tone: ok ? 'bad' : 'good', text: ok ? `${oppCap} a trouvé ton mot.` : `${oppCap} s'est trompé de mot.` };
  }
  if (move.type === 'POWER_UP') return { tone: 'neutral', text: `${mine ? 'Tu as' : `${oppCap} a`} utilisé un bonus${move.letter ? ` à lettre ${L} révélée` : ''}` };
  if (move.type === 'TIMEOUT') return { tone: 'bad', text: `${mine ? 'Tu as' : `${oppCap} a`} perdu son tour` };
  return { tone: 'neutral', text: 'Un coup a été joué' };
}

function statusLabel(status: string) { return ({ WAITING: 'En attente d\'un adversaire', SETUP: 'Choix des mots secrets', IN_PROGRESS: 'La manche est lancée', FINISHED: 'Partie terminée', ABANDONED: 'Partie abandonnée', CANCELLED: 'Salle annulée', WORD_GUESSED: 'Mot trouvé', WRONG_GUESS: 'Mauvaise tentative', ALL_LETTERS_FOUND: 'Toutes les lettres trouvées' } as Record<string, string>)[status] ?? status; }
function friendlyGameError(code?: string) { return ({ INSUFFICIENT_POINTS: 'Tu n\'as pas assez de points pour ce bonus.', POWER_UP_NO_EFFECT: 'Ce bonus ne peut rien révéler de nouveau pour le moment.', POWER_UP_ALREADY_USED: 'Tu as déjà utilisé ce bonus dans cette partie.', POWER_UP_NOT_AVAILABLE: 'Ce bonus n\'est pas disponible dans ce mode.', NOT_CURRENT_PLAYER: 'Attends ton tour pour jouer ou utiliser un bonus.', TURN_EXPIRED: 'Ton tour a expiré. La partie a été mise à jour.', GAME_STATE_CHANGED_RETRY: 'La partie vient de changer. Réessaie.', GAME_NOT_IN_PROGRESS: 'Cette partie est terminée.' } as Record<string, string>)[code ?? ''] ?? code ?? 'Action impossible.'; }
function describeMove(move: PublicMove) { if (move.type === 'LETTER_REQUEST') return `a demandé ${move.letter} à ${move.result === 'HIT' ? 'trouvé' : 'absent'}`; if (move.type === 'POWER_UP') return `a utilisé un bonus${move.letter ? ` à lettre ${move.letter} révélée` : ''}`; if (move.type === 'WORD_GUESS') return `a tenté un mot à ${move.result === 'CORRECT' ? 'correct' : 'incorrect'}`; if (move.type === 'TIMEOUT') return 'a perdu son tour'; return 'a joué un coup'; }

/* ====================================================================== */
/*  Styles                                                                 */
/* ====================================================================== */
const shadow = { shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 } as const;

const makeStyles = (brand: BrandColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.bg },
  content: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 40 },

  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 56, marginBottom: 10 },
  closeBtn: { width: 48 },
  scoreboard: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, height: 46, borderRadius: 23, backgroundColor: brand.soft },
  scoreName: { color: brand.muted, fontSize: 15 },
  scoreValue: { color: brand.ink, fontSize: 20, fontWeight: '900' },
  scoreVs: { color: brand.muted, fontSize: 13 },
  timerBox: { width: 72, alignItems: 'flex-end' },
  timerText: { color: brand.ink, fontSize: 22, fontWeight: '900' },

  statusPill: { paddingVertical: 9, paddingHorizontal: 20, borderRadius: 20 },
  statusOn: { backgroundColor: brand.ink },
  statusOff: { backgroundColor: brand.soft },
  statusText: { color: brand.muted, fontSize: 15, fontWeight: '700' },

  card: { padding: 18, borderRadius: 24, backgroundColor: brand.panel, borderWidth: 1, borderColor: brand.border, marginBottom: 12, ...shadow },
  cardTitle: { color: brand.ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.5, marginBottom: 12 },
  cardLabel: { color: brand.muted, fontSize: 16, fontWeight: '600' },
  muted: { color: brand.muted, fontSize: 13, lineHeight: 19 },
  roomCode: { color: brand.ink, fontSize: 38, fontWeight: '900', letterSpacing: 8, marginVertical: 12 },

  tilesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  tile: { borderRadius: 12, backgroundColor: brand.soft, alignItems: 'center', justifyContent: 'center' },
  tileOn: { backgroundColor: brand.ink },
  tileText: { color: brand.ink, fontWeight: '900' },
  tileIndex: { color: brand.muted, fontSize: 14, marginTop: 6 },

  hugeLetter: { color: brand.ink, fontSize: 130, fontWeight: '900', lineHeight: 140, marginTop: 4 },
  ask: { color: brand.ink, fontSize: 24, fontWeight: '800', letterSpacing: -0.5, marginTop: 6 },
  dots: { flexDirection: 'row', gap: 10, marginTop: 16, marginBottom: 4 },
  dotGray: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#A9A7A2' },

  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 14, paddingLeft: 18, borderRadius: 20, borderWidth: 1 },
  bannerText: { flex: 1, color: brand.ink, fontSize: 17, fontWeight: '700' },
  bannerMascot: { position: 'absolute', right: 4, bottom: 0, width: 104, height: 104 },
  dotBig: { width: 18, height: 18, borderRadius: 9 },

  sectionTitle: { color: brand.ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.5, marginTop: 6, marginBottom: 6, paddingHorizontal: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10, marginBottom: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 22, height: 48, borderRadius: 24, backgroundColor: brand.panel, borderWidth: 1, borderColor: brand.border, ...shadow },
  chipLetter: { color: brand.ink, fontSize: 24, fontWeight: '900' },
  chipMiss: { color: brand.muted, textDecorationLine: 'line-through' },
  dot: { width: 10, height: 10, borderRadius: 5 },

  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, marginBottom: 14 },
  lockText: { color: brand.muted, fontSize: 15 },

  waitCard: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  waitMascot: { width: 140, height: 160 },
  waitText: { flex: 1, color: brand.ink, fontSize: 24, fontWeight: '900', letterSpacing: -0.5, lineHeight: 30 },

  askRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  letterInput: { width: 72, height: 60, borderRadius: 20, backgroundColor: brand.panel, borderWidth: 1, borderColor: brand.border, textAlign: 'center', color: brand.ink, fontSize: 28, fontWeight: '900', ...shadow },
  askBtn: { flex: 1, height: 60, borderRadius: 20, backgroundColor: brand.ink, alignItems: 'center', justifyContent: 'center' },
  askBtnText: { color: brand.bg, fontSize: 16, fontWeight: '800' },
  guessInput: { flex: 1, height: 60, paddingHorizontal: 20, borderRadius: 22, backgroundColor: brand.panel, borderWidth: 1, borderColor: brand.border, color: brand.ink, fontSize: 18, fontWeight: '700', ...shadow },
  guessBtn: { height: 60, paddingHorizontal: 24, borderRadius: 22, backgroundColor: brand.red, alignItems: 'center', justifyContent: 'center' },
  guessBtnText: { color: brand.bg, fontSize: 17, fontWeight: '800' },
  hint: { color: brand.muted, fontSize: 14, marginTop: 10, paddingHorizontal: 4 },

  powerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  powerChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 42, borderRadius: 21, backgroundColor: RED_SOFT },
  powerText: { color: brand.ink, fontSize: 14, fontWeight: '700' },

  resultCard: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  resultMascot: { width: 110, height: 130, marginLeft: 8 },
  bigTitle: { color: brand.ink, fontSize: 30, fontWeight: '900', letterSpacing: -1 },

  inputRow: { flexDirection: 'row', alignItems: 'center', height: 70, paddingHorizontal: 20, borderRadius: 24, backgroundColor: brand.bg, borderWidth: 1, borderColor: brand.border },
  bigInput: { flex: 1, color: brand.ink, fontSize: 26, fontWeight: '900', letterSpacing: 8, paddingVertical: 0 },

  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 64, paddingHorizontal: 22, borderRadius: 22, backgroundColor: brand.ink },
  primaryText: { color: brand.bg, fontSize: 19, fontWeight: '800' },
  disabled: { opacity: 0.35 },

  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, padding: 12, borderRadius: 14, backgroundColor: RED_SOFT },
  noticeText: { flex: 1, color: brand.red, fontSize: 13, fontWeight: '600' },

  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: brand.border },
  moveDot: { width: 8, height: 8, borderRadius: 4 },
  moveText: { color: brand.muted, fontSize: 13, flex: 1 },
  moveName: { color: brand.ink, fontWeight: '800' },

  roomContent: { paddingHorizontal: 22, paddingBottom: 30 },
roomHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52 },
roomBack: { width: 40 },
roomHeaderTitle: { color: brand.ink, fontSize: 18, fontWeight: '800' },
roomMascot: { width: 220, height: 210, marginTop: 6 },
roomShadow: { width: 150, height: 14, borderRadius: 7, backgroundColor: brand.soft, marginTop: -6 },
roomTitle: { color: brand.ink, fontSize: 40, lineHeight: 46, fontWeight: '900', letterSpacing: -2, textAlign: 'center', marginTop: 22 },
roomSubtitle: { color: brand.muted, fontSize: 18, textAlign: 'center', marginTop: 4, marginBottom: 22 },
roomCodeRow: { flexDirection: 'row', justifyContent: 'center' },
roomCodeTile: { borderRadius: 22, backgroundColor: brand.panel, alignItems: 'center', justifyContent: 'center', ...shadow },
roomCodeChar: { color: brand.ink, fontWeight: '900' },
roomActions: { flexDirection: 'row', gap: 12, marginTop: 18 },
roomBtn: { flex: 1, height: 56, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
roomBtnLight: { backgroundColor: brand.soft },
roomBtnDark: { backgroundColor: brand.ink },
roomBtnLightText: { color: brand.ink, fontSize: 18, fontWeight: '700' },
roomBtnDarkText: { color: brand.bg, fontSize: 18, fontWeight: '700' },
roomPressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
roomCard: { backgroundColor: brand.panel, borderRadius: 24, borderWidth: 1, borderColor: brand.border, paddingHorizontal: 18, paddingVertical: 16, marginTop: 18, ...shadow },
roomCardTitle: { color: brand.ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.5, marginBottom: 8 },
roomPlayer: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72 },
roomPlayerBorder: { borderTopWidth: 1, borderTopColor: brand.border },
roomAvatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: brand.soft },
roomAvatarPlaceholder: { alignItems: 'center', justifyContent: 'center' },
roomPlayerName: { flex: 1, minWidth: 0, color: brand.ink, fontSize: 17, fontWeight: '800' },
roomBadge: { backgroundColor: brand.ink, borderRadius: 18, paddingHorizontal: 11, paddingVertical: 8 },
roomBadgeText: { color: brand.bg, fontSize: 14, fontWeight: '700' },
roomEmptyAvatar: { width: 54, height: 54, borderRadius: 27, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#CFCFCD', alignItems: 'center', justifyContent: 'center' },
roomWaiting: { color: brand.muted, fontSize: 18 },
roomRules: { color: brand.muted, fontSize: 14, textAlign: 'center', marginTop: 16 },
roomLaunch: { minHeight: 70, borderRadius: 30, flexDirection: 'row', gap: 12, backgroundColor: brand.ink, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
roomLaunchDisabled: { backgroundColor: brand.soft },
roomLaunchTitle: { color: brand.bg, fontSize: 22, fontWeight: '800' },
roomLaunchTitleDisabled: { color: brand.muted },
roomLaunchSub: { color: brand.bg, opacity: 0.75, fontSize: 15, marginTop: 2 },
roomLaunchSubDisabled: { color: brand.muted, opacity: 1 },
});






