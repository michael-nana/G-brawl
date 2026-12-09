import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Screen } from '@/components/ui';
import { getLeaderboard, resolveImageUrl, type LeaderboardPage } from '@/src/api';
import { useSession } from '@/src/session/session';
import { brandFor, type BrandColors } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';

// ------------- IMAGES : modifie les chemins ici -------------
const LEADERBOARD_MASCOT = require('../../assets/imgs/rang.webp');
// -------------------------------------------------------------

export default function LeaderboardScreen() {
  const { user } = useSession();
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const c = { ...brand, pill: brand.soft, iconBg: brand.soft };
  const styles = makeStyles(c);
  const [result, setResult] = useState<LeaderboardPage | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setResult(await getLeaderboard(page)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Impossible de charger le classement.'); }
    finally { setLoading(false); }
  }, [page]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const points = result?.myBalance ?? user?.balance ?? 0;
  const myAvatarUrl = user?.avatar?.imageUrl;
  const username = user?.nickname ?? 'Joueur';

  return (
    <Screen tab="leaderboard" contentStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.userRow}>
          <Text style={styles.username}>{username}</Text>
        </View>
        <View style={styles.pill}>
          <Text style={styles.pillText}>{result?.myRank ? `#${result.myRank} - ` : ''}{points.toLocaleString('fr-FR')} pts</Text>
        </View>
      </View>

      <Text style={styles.title}>Classement</Text>

      {/* Carte "Ta place" */}
      {result?.myRank ? (
        <View style={styles.hero}>
          <View style={styles.heroLeft}>
            <Text style={styles.heroLabel}>Ta place</Text>
            <Text style={styles.heroRank}>#{result.myRank}</Text>
            <Text style={styles.heroPoints}>{points.toLocaleString('fr-FR')} pts</Text>
            <Text style={styles.heroHint}>Points disponibles</Text>
          </View>
          <Image source={LEADERBOARD_MASCOT} style={styles.heroMascot} resizeMode="contain" />
        </View>
      ) : null}

      {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}
      {loading ? <ActivityIndicator color={c.ink} style={styles.loader} /> : null}

      {!loading && !error && result?.items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Le classement est vide</Text>
          <Text style={styles.emptyText}>Joue une partie pour apparaître ici.</Text>
        </View>
      ) : null}

      {!loading && !error && result?.items.length ? (
        <>
          {/* Liste */}
          <View style={styles.list}>
            {result.items.map((entry, index) => {
              const isMe = entry.id === user?.id;
              const avatar = isMe ? user?.avatar : entry.avatar;
              const top = entry.rank <= 3;
              return (
                <View key={entry.id} style={[styles.row, index > 0 && styles.rowBorder, isMe && styles.myRow]}>
                  <Text style={[styles.rank, top && styles.topRank, isMe && styles.onDark]}>{entry.rank}</Text>
                  <View style={[styles.avatar, isMe && styles.myAvatar]}>
                    {avatar?.imageUrl
                      ? <Image source={{ uri: resolveImageUrl(avatar.imageUrl) }} style={styles.avatarImage} />
                      : <Text style={[styles.avatarText, isMe && styles.onDark]}>{entry.nickname.slice(0, 1).toUpperCase()}</Text>}
                  </View>
                  <View style={styles.player}>
                    <Text style={[styles.nickname, isMe && styles.onDark]} numberOfLines={1}>{entry.nickname}</Text>
                    <Text style={[styles.points, isMe && styles.onDarkMuted]}>{entry.balance.toLocaleString('fr-FR')} pts</Text>
                  </View>
                  {isMe ? (
                    <View style={styles.meBadge}><Text style={styles.meBadgeText}>Toi</Text></View>
                  ) : entry.rank === 1 ? (
                    <MaterialCommunityIcons name="crown" size={24} color={c.ink} />
                  ) : top ? (
                    <MaterialCommunityIcons name="medal" size={24} color="#8A8A8A" />
                  ) : null}
                </View>
              );
            })}
          </View>

          <Text style={styles.pageText}>Page {result.page} sur {result.totalPages} – {result.total} joueurs</Text>

          {/* Pagination */}
          <View style={styles.pagination}>
            <Pressable
              onPress={() => setPage((value) => Math.max(1, value - 1))}
              disabled={page <= 1}
              style={({ pressed }) => [styles.pageButton, styles.pageOutline, page <= 1 && styles.disabled, pressed && styles.pressed]}
            >
              <Text style={styles.pageOutlineText}>Précédent</Text>
            </Pressable>
            <Pressable
              onPress={() => setPage((value) => Math.min(result.totalPages, value + 1))}
              disabled={page >= result.totalPages}
              style={({ pressed }) => [styles.pageButton, styles.pagePrimary, page >= result.totalPages && styles.disabled, pressed && styles.pressed]}
            >
              <Text style={styles.pagePrimaryText}>Suivant</Text>
            </Pressable>
          </View>
        </>
      ) : null}

      <Text style={styles.footer}>Le classement suit tes points actuels, après les gains et les achats de bonus.</Text>
    </Screen>
  );
}

const makeStyles = (c: BrandColors & { pill: string; iconBg: string }) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 34, backgroundColor: c.bg },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.pill },
  username: { color: c.ink, fontSize: 18, fontWeight: '800' },
  pill: { backgroundColor: c.pill, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9 },
  pillText: { color: c.ink, fontSize: 13, fontWeight: '600' },

  title: { color: c.ink, fontSize: 52, lineHeight: 58, fontWeight: '900', letterSpacing: -2.5, marginTop: 18, marginBottom: 16 },

  hero: { backgroundColor: c.ink, borderRadius: 28, padding: 22, flexDirection: 'row', alignItems: 'center', marginBottom: 16, overflow: 'hidden', minHeight: 170 },
  heroLeft: { flex: 1 },
  heroLabel: { color: c.muted, fontSize: 15 },
  heroRank: { color: c.bg, fontSize: 52, lineHeight: 58, fontWeight: '900', letterSpacing: -2, marginTop: 2 },
  heroPoints: { color: c.bg, fontSize: 20, fontWeight: '800' },
  heroHint: { color: c.muted, fontSize: 13, marginTop: 6 },
  heroMascot: { width: 30, height: 150, marginRight: -6, flex:1 },

  loader: { marginTop: 36 },
  errorBox: { backgroundColor: c.soft, borderRadius: 16, padding: 14, marginBottom: 14 },
  errorText: { color: c.red, fontSize: 14, fontWeight: '600' },
  empty: { backgroundColor: c.panel, borderRadius: 24, borderWidth: 1, borderColor: c.border, padding: 24, alignItems: 'center' },
  emptyTitle: { color: c.ink, fontSize: 18, fontWeight: '800' },
  emptyText: { color: c.muted, fontSize: 14, marginTop: 6, textAlign: 'center' },

  list: { backgroundColor: c.panel, borderRadius: 24, borderWidth: 1, borderColor: c.border, paddingHorizontal: 10, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 66, paddingVertical: 6, paddingHorizontal: 6 },
  rowBorder: { borderTopWidth: 1, borderTopColor: c.border },
  myRow: { backgroundColor: c.ink, borderRadius: 18, borderTopWidth: 0 },
  rank: { width: 32, color: c.muted, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  topRank: { color: c.ink, fontWeight: '900', fontSize: 18 },
  avatar: { width: 46, height: 46, borderRadius: 23, marginHorizontal: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: c.iconBg },
  myAvatar: { backgroundColor: c.soft },
  avatarImage: { width: 46, height: 46 },
  avatarText: { color: c.ink, fontSize: 18, fontWeight: '800' },
  player: { flex: 1 },
  nickname: { color: c.ink, fontSize: 18, fontWeight: '700' },
  points: { color: c.muted, fontSize: 14, marginTop: 2 },
  onDark: { color: c.bg },
  onDarkMuted: { color: c.muted },
  meBadge: { backgroundColor: c.bg, borderRadius: 16, paddingHorizontal: 13, paddingVertical: 7, marginRight: 4 },
  meBadgeText: { color: c.ink, fontSize: 14, fontWeight: '700' },

  pageText: { color: c.muted, fontSize: 13, textAlign: 'center', marginVertical: 16 },
  pagination: { flexDirection: 'row', gap: 12 },
  pageButton: { flex: 1, minHeight: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  pageOutline: { borderWidth: 1, borderColor: c.border, backgroundColor: c.panel },
  pageOutlineText: { color: c.ink, fontSize: 17, fontWeight: '600' },
  pagePrimary: { backgroundColor: c.ink },
  pagePrimaryText: { color: c.bg, fontSize: 17, fontWeight: '800' },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },

  footer: { color: c.muted, fontSize: 13, textAlign: 'center', marginTop: 18, lineHeight: 19 },
});


