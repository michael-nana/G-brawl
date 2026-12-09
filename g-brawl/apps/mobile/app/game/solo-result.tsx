import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getGame, getMoves, getMyPoints, type PublicGame, type PublicMove } from '@/src/api';
import { useSession } from '@/src/session/session';
import { getNextTabGrade, getTabGrade } from '@/src/grades';
import { useAppTheme } from '@/src/theme-context';

const WIN_IMAGE = require('../../assets/imgs/victoire.webp');
const LOSE_IMAGE = require('../../assets/imgs/defaite.webp');

// Barème affiché (à aligner avec ton backend)
const WORD_GUESSED_BONUS = 10;
const light = { bg: '#FBFBFA', ink: '#111111', muted: '#7A7A7A', panel: '#FFFFFF', border: '#EAEAEA', pill: '#F0F0EF', tile: '#111111', tileText: '#FFFFFF', tileDim: '#111111', bar: '#111111', barBg: '#E6E6E6', button: '#111111', buttonText: '#FFFFFF' };
const dark = { bg: '#0B0B0B', ink: '#FFFFFF', muted: '#9A9A9A', panel: '#141414', border: '#2B2B2B', pill: '#141414', tile: '#FFFFFF', tileText: '#111111', tileDim: '#1A1A1A', bar: '#FFFFFF', barBg: '#2B2B2B', button: '#FFFFFF', buttonText: '#111111' };

export default function SoloResultScreen() {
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
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Impossible de charger le rÃ©sultat.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [gameId, updateUser]);

  const me = game?.players.find((player) => player.userId === user?.id);
  const bot = game?.players.find((player) => player.isBot);
  const won = me?.result === 'WON';
  const terminal = Boolean(game && ['FINISHED', 'ABANDONED', 'CANCELLED'].includes(game.status));
  const t = mode === 'dark' ? dark : light;
  const styles = makeStyles(t);

  const myLetterMoves = me ? moves.filter((m) => m.playerId === me.id && m.type === 'LETTER_REQUEST') : [];
  const hits = myLetterMoves.filter((m) => m.result === 'HIT');
  const lettersFound = hits.reduce((total, m) => total + m.revealedPositions.length, 0);
  const foundPositions = new Set<number>(hits.flatMap((m) => m.revealedPositions));
  const total = lettersFound + (won ? WORD_GUESSED_BONUS : 0);

  const botWord = (bot?.secretWord ?? '').toUpperCase();
  const myWord = (me?.secretWord ?? '').toUpperCase();

  const points = (user as any)?.balance ?? 0;
  const rank = getTabGrade(points);
  const nextRank = getNextTabGrade(rank);
  const progress = nextRank ? Math.max(0, Math.min(1, (points - rank.minPoints) / (nextRank.minPoints - rank.minPoints))) : 1;

  const username = (user as any)?.username ?? (user as any)?.name ?? '';
  const signed = (n: number) => `${n >= 0 ? '+' : 'âˆ’'}${Math.abs(n)}`;

  if (loading || error || !game || !terminal) {
    return (
      <SafeAreaView style={styles.safe}>
          
        <ScrollView contentContainerStyle={styles.centerContent}>
          {loading ? <ActivityIndicator color={t.ink} size="large" /> : null}
          {!loading && error ? <>
            <Text style={styles.title}>RÃ©sultat indisponible</Text>
            <Text style={[styles.subtitle, { textAlign: 'center' }]}>{error}</Text>
          </> : null}
          {!loading && !error && game && !terminal ? <>
            <Text style={[styles.title, { fontSize: 30, textAlign: 'center' }]}>La partie est encore en cours</Text>
            <Text style={[styles.subtitle, { textAlign: 'center', marginBottom: 20 }]}>Termine ta partie contre le bot pour afficher le rÃ©sultat.</Text>
            <Pressable onPress={() => router.replace({ pathname: '/game/[gameId]', params: { gameId } })} style={styles.primary}>
              <Text style={styles.primaryText}>Reprendre la partie</Text>
            </Pressable>
          </> : null}
        </ScrollView>
      </SafeAreaView>
      
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.userRow}>
            <Text style={styles.username}>{username}</Text>
          </View>
          <View style={styles.pill}><MaterialCommunityIcons name={rank.icon} size={16} color={t.ink} /><Text style={styles.pillText}>{rank.name} · {points} pts</Text></View>
        </View>

        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.heroText}>
            <Text style={styles.title}>{won ? 'Victoire' : 'Défaite'}</Text>
            <Text style={styles.subtitle}>
              {won ? 'Tu as deviné le mot de l’ordi' : `L’ordi a deviné ton mot ${myWord}`}
            </Text>
          </View>
          <View style={styles.mascotStage}>
            <View style={[styles.mascotAura, won ? styles.warmAura : styles.coolAura]} />
            <View style={styles.floorGlow} />
            <Image source={won ? WIN_IMAGE : LOSE_IMAGE} style={styles.mascot} resizeMode="contain" />
          </View>
        </View>

        {/* Mot de l'ordi */}
        {won ? (
          <View style={styles.tilesRow}>
            {botWord.split('').map((l, i) => (
              <View key={i} style={styles.tile}><Text style={styles.tileText}>{l}</Text></View>
            ))}
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Le mot de l’ordi était</Text>
            <View style={[styles.tilesRow, { marginTop: 12 }]}>
              {botWord.split('').map((l, i) => {
                const found = foundPositions.has(i);
                return (
                  <View key={i} style={[styles.tileSmall, found ? styles.tileFound : styles.tileMissing]}>
                    <Text style={[styles.tileSmallText, found ? { color: '#111' } : { color: '#6B6B6B' }]}>{l}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Score */}
        <View style={styles.card}>
          <View style={styles.line}><Text style={styles.lineLabel}>Lettres trouvées</Text><Text style={styles.lineValue}>{signed(lettersFound)}</Text></View>
          <View style={styles.line}>
            <Text style={styles.lineLabel}>{won ? 'Mot deviné' : 'Mauvaise devinette'}</Text>
            <Text style={styles.lineValue}>{won ? signed(WORD_GUESSED_BONUS) : signed(0)}</Text>
          </View>
          <View style={styles.separator} />
          <View style={styles.line}><Text style={styles.totalLabel}>Total</Text><Text style={styles.totalValue}>{signed(total)} pts</Text></View>
        </View>

        {/* Rang (victoire) */}
        {won ? (
          <View style={styles.card}>
            <View style={styles.rankHeading}><MaterialCommunityIcons name={rank.icon} size={26} color={t.ink} /><Text style={styles.rankName}>{rank.name}</Text></View>
            <Text style={styles.rankPoints}>{nextRank ? `${points} / ${nextRank.minPoints} pts` : `${points} pts`}</Text>
            <View style={styles.barBg}><View style={[styles.barFill, { width: `${progress * 100}%` }]} /></View>
            {nextRank ? (
              <Text style={styles.rankHint}>Plus que <Text style={styles.bold}>{nextRank.minPoints - points} pts</Text> pour <Text style={styles.bold}>{nextRank.name}</Text></Text>
            ) : <Text style={styles.rankHint}>Rang maximum atteint</Text>}
          </View>
        ) : null}

        {/* Lettres demandÃ©es */}
        {myLetterMoves.length > 0 ? (
          <View style={styles.lettersBlock}>
            <Text style={styles.sectionTitle}>Lettres demandées</Text>
            <View style={styles.chips}>
              {myLetterMoves.map((m, i) => {
                const hit = m.result === 'HIT';
                const letter = String((m as any).letter ?? '').toUpperCase();
                return (
                  <View key={i} style={styles.chip}>
                    <View style={[styles.dot, { backgroundColor: hit ? '#22B14C' : '#D64545' }]} />
                    <Text style={[styles.chipText, !hit && styles.chipMiss]}>{letter}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {!won ? <Text style={styles.revenge}>La revanche t'attend.</Text> : null}

        {/* Actions */}
        <Pressable onPress={() => router.replace({ pathname: '/game/lobby', params: { mode: 'solo' } })} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
          <Text style={styles.primaryText}>{won ? 'Rejouer' : 'Revanche'}</Text>
        </Pressable>
        {won ? (
          <Pressable onPress={() => router.replace('/(tabs)')} style={styles.homeLink}>
            <Text style={styles.homeLinkText}>Retour à l’accueil</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => router.replace('/(tabs)')} style={({ pressed }) => [styles.outline, pressed && styles.pressed]}>
            <Text style={styles.outlineText}>Retour à l’accueil</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(t: typeof light) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: t.bg },
    content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 28 },
    centerContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },

    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: t.pill },
    username: { color: t.ink, fontSize: 18, fontWeight: '800' },
    pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.pill, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: t.border },
    pillText: { color: t.ink, fontSize: 13, fontWeight: '600' },

    hero: { flexDirection: 'row', alignItems: 'center', marginTop: 10, minHeight: 190 },
    heroText: { flex: 1, paddingRight: 4 },
    title: { color: t.ink, fontSize: 46, lineHeight: 52, fontWeight: '900', letterSpacing: -2 },
    subtitle: { color: t.muted, fontSize: 16, lineHeight: 22, marginTop: 4 },
    mascotStage: { width: 170, height: 180, alignItems: 'center', justifyContent: 'center', position: 'relative' },
    mascotAura: { position: 'absolute', top: 29, width: 120, height: 120, borderRadius: 60 },
    warmAura: { backgroundColor: '#F5D8A4', opacity: 0.18 },
    coolAura: { backgroundColor: '#CFDAE5', opacity: 0.12 },
    mascot: { width: 170, height: 180, zIndex: 1 },
    floorGlow: { position: 'absolute', bottom: 13, width: 74, height: 8, borderRadius: 4, backgroundColor: '#000000', opacity: 0.16 },
tilesRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 6, marginBottom: 14 },
    tile: { width: 42, height: 50, borderRadius: 10, backgroundColor: t.tile, alignItems: 'center', justifyContent: 'center' },
    tileText: { color: t.tileText, fontSize: 26, fontWeight: '900' },
    tileSmall: { width: 40, height: 46, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
    tileSmallText: { fontSize: 24, fontWeight: '900' },
    tileFound: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
    tileMissing: { backgroundColor: t.tileDim, borderColor: '#3A3A3A' },

    card: { backgroundColor: t.panel, borderRadius: 20, borderWidth: 1, borderColor: t.border, paddingHorizontal: 18, paddingVertical: 16, marginBottom: 14 },
    cardTitle: { color: t.ink, fontSize: 17, fontWeight: '800' },
    line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 30 },
    lineLabel: { color: t.ink, fontSize: 16 },
    lineValue: { color: t.ink, fontSize: 16, fontWeight: '500' },
    separator: { height: 1, backgroundColor: t.border, marginVertical: 8 },
    totalLabel: { color: t.ink, fontSize: 22, fontWeight: '900' },
    totalValue: { color: t.ink, fontSize: 22, fontWeight: '900' },

    rankHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    rankName: { color: t.ink, fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
    rankPoints: { color: t.muted, fontSize: 16, marginTop: 2 },
    barBg: { height: 10, borderRadius: 5, backgroundColor: t.barBg, marginTop: 12, overflow: 'hidden' },
    barFill: { height: 10, borderRadius: 5, backgroundColor: t.bar },
    rankHint: { color: t.muted, fontSize: 14, marginTop: 10 },
    bold: { fontWeight: '800' },

    lettersBlock: { marginTop: 4, marginBottom: 14 },
    sectionTitle: { color: t.ink, fontSize: 17, fontWeight: '800', marginBottom: 10 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 22, backgroundColor: t.panel, borderWidth: 1, borderColor: t.border },
    dot: { width: 10, height: 10, borderRadius: 5 },
    chipText: { color: t.ink, fontSize: 18, fontWeight: '800' },
    chipMiss: { textDecorationLine: 'line-through' },

    revenge: { color: t.muted, fontSize: 17, textAlign: 'center', marginVertical: 10 },

    primary: { alignSelf: 'stretch', minHeight: 58, borderRadius: 29, backgroundColor: t.button, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
    primaryText: { color: t.buttonText, fontSize: 20, fontWeight: '800' },
    outline: { alignSelf: 'stretch', minHeight: 54, borderRadius: 27, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
    outlineText: { color: t.ink, fontSize: 18, fontWeight: '500' },
    homeLink: { paddingVertical: 20, alignItems: 'center' },
    homeLinkText: { color: t.ink, fontSize: 18, fontWeight: '700' },
    pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  });

  
}






