import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { getMyGames, type GameHistoryItem } from '@/src/api';
import { Card, EmptyState, Notice, PageTitle, Screen } from '@/components/ui';
import { useSession } from '@/src/session/session';
import { colorsFor } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';

export default function GamesScreen() {
  const { user } = useSession();
  const { mode } = useAppTheme();
  const colors = colorsFor(mode);
  const styles = makeStyles(colors);
  const [items, setItems] = useState<GameHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async (pull = false) => {
    if (pull) { setRefreshing(true); setError(''); }
    try { setItems((await getMyGames()).items); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Impossible de charger tes parties.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  // API state updates happen after the request settles, not synchronously in this effect.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.accent} />}>
      <PageTitle eyebrow="HISTORIQUE" title="Tes parties" subtitle="Retrouve tes salles et reprends une partie en cours." />
      {error ? <Notice>{error}</Notice> : null}{loading ? <ActivityIndicator color={colors.accent} style={styles.loader} /> : null}
      {!loading && !error && items.length === 0 ? <EmptyState title="Ton historique est vide" message="Les parties que tu rejoins apparaîtront ici." /> : null}
      {items.map((game) => {
        const opponent = game.players.find((player) => player.userId !== user?.id);
        return <Pressable key={game.id} onPress={() => router.push({ pathname: '/game/[gameId]', params: { gameId: game.id } })}>
          <Card style={styles.card}><Text style={styles.mark}>{game.status === 'FINISHED' ? '✓' : '↗'}</Text><Text style={styles.info}>
            <Text style={styles.name}>{opponent?.nickname ?? (game.status === 'WAITING' ? 'Salle à rejoindre' : 'Partie')}</Text>{'\n'}
            <Text style={styles.meta}>{labelFor(game.status)} · {new Date(game.createdAt).toLocaleDateString('fr-FR')}</Text>
          </Text><Text style={styles.arrow}>›</Text></Card>
        </Pressable>;
      })}
    </Screen>
  );
}
function labelFor(status: string) { return ({ WAITING: 'En attente', SETUP: 'Choix des mots', IN_PROGRESS: 'En cours', FINISHED: 'Terminée', ABANDONED: 'Abandonnée', CANCELLED: 'Annulée' } as Record<string, string>)[status] ?? status; }
const makeStyles = (colors: ReturnType<typeof colorsFor>) => StyleSheet.create({ card: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, padding: 14 }, mark: { width: 43, height: 43, borderRadius: 14, backgroundColor: colors.panel2, color: colors.accent, textAlign: 'center', textAlignVertical: 'center', overflow: 'hidden', fontSize: 21, fontWeight: '900' }, info: { flex: 1, marginLeft: 12 }, name: { color: colors.text, fontWeight: '800', fontSize: 14 }, meta: { color: colors.muted, fontSize: 11 }, arrow: { color: colors.muted, fontSize: 24 }, loader: { marginTop: 34 } });
