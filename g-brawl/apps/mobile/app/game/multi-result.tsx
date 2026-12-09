import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getGame, getMoves, getMyPoints, type PublicGame, type PublicMove } from '@/src/api';
import { useSession } from '@/src/session/session';
import { useAppTheme } from '@/src/theme-context';

const WIN_IMAGE = require('../../assets/imgs/victoire.webp');
const LOSE_IMAGE = require('../../assets/imgs/defaite.webp');
const WIN_BONUS = 20;
const light = { bg: '#FBFBFA', ink: '#111111', muted: '#7A7A7A', panel: '#FFFFFF', border: '#EAEAEA', pill: '#F0F0EF', tile: '#111111', tileText: '#FFFFFF', tileDim: '#F0F0EF', button: '#111111', buttonText: '#FFFFFF' };
const dark = { bg: '#0B0B0B', ink: '#FFFFFF', muted: '#9A9A9A', panel: '#141414', border: '#2B2B2B', pill: '#141414', tile: '#FFFFFF', tileText: '#111111', tileDim: '#1A1A1A', button: '#FFFFFF', buttonText: '#111111' };

export default function MultiResultScreen() {
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const { user, updateUser } = useSession();
  const { mode } = useAppTheme();
  const [game, setGame] = useState<PublicGame | null>(null);
  const [moves, setMoves] = useState<PublicMove[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void Promise.all([getGame(gameId), getMoves(gameId), getMyPoints()])
      .then(([nextGame, nextMoves, points]) => {
        if (!active) return;
        setGame(nextGame);
        setMoves(nextMoves);
        updateUser({ balance: points.balance });
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Impossible de charger le résultat.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [gameId, updateUser]);

  const me = game?.players.find((player) => player.userId === user?.id);
  const opponent = game?.players.find((player) => player.id !== me?.id);
  const won = me?.result === 'WON';
  const terminal = Boolean(game && ['FINISHED', 'ABANDONED', 'CANCELLED'].includes(game.status));
  const t = mode === 'dark' ? dark : light;
  const styles = makeStyles(t);
  const scoreOf = (playerId?: string) => {
    if (!playerId) return 0;
    const earnedLetters = moves
      .filter((move) => move.playerId === playerId && move.type === 'LETTER_REQUEST' && move.result === 'HIT')
      .reduce((total, move) => total + move.revealedPositions.length, 0);
    return earnedLetters + (game?.players.find((player) => player.id === playerId)?.result === 'WON' ? WIN_BONUS : 0);
  };
  const myMoves = me ? moves.filter((move) => move.playerId === me.id && move.type === 'LETTER_REQUEST') : [];
  const hits = myMoves.filter((move) => move.result === 'HIT');
  const foundPositions = new Set(hits.flatMap((move) => move.revealedPositions));
  const points = user?.balance ?? 0;
  const myWord = me?.secretWord?.toUpperCase() ?? '';
  const opponentWord = opponent?.secretWord?.toUpperCase() ?? '';
  const signed = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(value)}`;

  if (loading || error || !game || !terminal || !me || !opponent) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.centerContent}>
          {loading ? <ActivityIndicator color={t.ink} size="large" /> : null}
          {!loading && error ? <><Text style={styles.title}>Résultat indisponible</Text><Text style={[styles.subtitle, styles.centerText]}>{error}</Text></> : null}
          {!loading && !error && game && !terminal ? <>
            <Text style={[styles.title, styles.centerText]}>La partie est encore en cours</Text>
            <Text style={[styles.subtitle, styles.centerText]}>Termine la partie pour découvrir le résultat.</Text>
            <Pressable onPress={() => router.replace({ pathname: '/game/[gameId]', params: { gameId } })} style={styles.primary}><Text style={styles.primaryText}>Reprendre la partie</Text></Pressable>
          </> : null}
          {!loading && !error && terminal && (!me || !opponent) ? <Text style={[styles.subtitle, styles.centerText]}>Les joueurs de cette partie sont introuvables.</Text> : null}
        </ScrollView>
      </SafeAreaView>
    );
  }

  const wonPoints = scoreOf(me.id);
  const opponentPoints = scoreOf(opponent.id);
  const revealedLetters = (playerWord: string, positions: Set<number>) => playerWord.split('').map((letter, index) => (
    <View key={`${index}-${letter}`} style={[styles.tileSmall, positions.has(index) ? styles.tileFound : styles.tileMissing]}>
      <Text style={[styles.tileSmallText, { color: positions.has(index) ? '#111' : t.muted }]}>{letter}</Text>
    </View>
  ));

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.username}>{user?.nickname ?? me.nickname}</Text>
          <View style={styles.pill}><Text style={styles.pillText}>{points} pts disponibles</Text></View>
        </View>
        <View style={styles.hero}>
          <View style={styles.heroText}>
            <Text style={styles.title}>{won ? 'Victoire' : 'Défaite'}</Text>
            <Text style={styles.subtitle}>{won ? `Tu as trouvé le mot de ${opponent.nickname}.` : `${opponent.nickname} a trouvé ton mot.`}</Text>
          </View>
          <Image source={won ? WIN_IMAGE : LOSE_IMAGE} style={styles.mascot} resizeMode="contain" />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Le mot de {opponent.nickname}</Text>
          <View style={styles.tilesRow}>{revealedLetters(opponentWord, foundPositions)}</View>
          <Text style={styles.wordCaption}>Ton mot secret : {myWord || '—'}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Score de la partie</Text>
          <View style={styles.line}><Text style={styles.lineLabel}>{me.nickname} · lettres trouvées</Text><Text style={styles.lineValue}>{signed(wonPoints - (won ? WIN_BONUS : 0))}</Text></View>
          {won ? <View style={styles.line}><Text style={styles.lineLabel}>Victoire en multijoueur</Text><Text style={styles.lineValue}>{signed(WIN_BONUS)}</Text></View> : null}
          <View style={styles.separator} />
          <View style={styles.line}><Text style={styles.totalLabel}>Ton total</Text><Text style={styles.totalValue}>{signed(wonPoints)} pts</Text></View>
          <View style={[styles.separator, { marginTop: 12 }]} />
          <View style={styles.line}><Text style={styles.lineLabel}>{opponent.nickname}</Text><Text style={styles.lineValue}>{signed(opponentPoints)} pts</Text></View>
        </View>

        {myMoves.length ? <View style={styles.lettersBlock}>
          <Text style={styles.sectionTitle}>Lettres demandées</Text>
          <View style={styles.chips}>{myMoves.map((move, index) => {
            const hit = move.result === 'HIT';
            return <View key={`${move.id}-${index}`} style={styles.chip}>
              <View style={[styles.dot, { backgroundColor: hit ? '#22B14C' : '#D64545' }]} />
              <Text style={[styles.chipText, !hit && styles.chipMiss]}>{move.letter?.toUpperCase()}</Text>
            </View>;
          })}</View>
        </View> : null}

        <Pressable onPress={() => router.replace({ pathname: '/game/lobby', params: { mode: 'create' } })} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
          <Text style={styles.primaryText}>Nouvelle partie multijoueur</Text>
        </Pressable>
        <Pressable onPress={() => router.replace('/(tabs)')} style={styles.outline}><Text style={styles.outlineText}>Retour à l’accueil</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(t: typeof light) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: t.bg },
    content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 28 },
    centerContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    centerText: { textAlign: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    username: { color: t.ink, fontSize: 18, fontWeight: '800', flexShrink: 1 },
    pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.pill, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: t.border },
    pillText: { color: t.ink, fontSize: 13, fontWeight: '600' },
    hero: { flexDirection: 'row', alignItems: 'center', marginTop: 10, minHeight: 180 },
    heroText: { flex: 1, paddingRight: 4 },
    title: { color: t.ink, fontSize: 42, lineHeight: 48, fontWeight: '900', letterSpacing: -2 },
    subtitle: { color: t.muted, fontSize: 16, lineHeight: 22, marginTop: 4 },
    mascot: { width: 150, height: 170 },
    card: { backgroundColor: t.panel, borderRadius: 20, borderWidth: 1, borderColor: t.border, paddingHorizontal: 18, paddingVertical: 16, marginBottom: 14 },
    cardTitle: { color: t.ink, fontSize: 17, fontWeight: '800' },
    tilesRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginTop: 12, marginBottom: 8 },
    tileSmall: { width: 38, height: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
    tileSmallText: { fontSize: 22, fontWeight: '900' },
    tileFound: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
    tileMissing: { backgroundColor: t.tileDim, borderColor: t.border },
    wordCaption: { color: t.muted, fontSize: 14, textAlign: 'center', marginTop: 8 },
    line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 32 },
    lineLabel: { color: t.ink, fontSize: 15, flexShrink: 1 },
    lineValue: { color: t.ink, fontSize: 16, fontWeight: '600' },
    separator: { height: 1, backgroundColor: t.border, marginVertical: 8 },
    totalLabel: { color: t.ink, fontSize: 21, fontWeight: '900' },
    totalValue: { color: t.ink, fontSize: 21, fontWeight: '900' },
    lettersBlock: { marginTop: 4, marginBottom: 14 },
    sectionTitle: { color: t.ink, fontSize: 17, fontWeight: '800', marginBottom: 10 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 22, backgroundColor: t.panel, borderWidth: 1, borderColor: t.border },
    dot: { width: 10, height: 10, borderRadius: 5 },
    chipText: { color: t.ink, fontSize: 18, fontWeight: '800' },
    chipMiss: { textDecorationLine: 'line-through' },
    primary: { alignSelf: 'stretch', minHeight: 58, borderRadius: 29, backgroundColor: t.button, alignItems: 'center', justifyContent: 'center', marginTop: 6, paddingHorizontal: 12 },
    primaryText: { color: t.buttonText, fontSize: 18, fontWeight: '800', textAlign: 'center' },
    outline: { alignSelf: 'stretch', minHeight: 54, borderRadius: 27, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
    outlineText: { color: t.ink, fontSize: 18, fontWeight: '500' },
    pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  });
}







