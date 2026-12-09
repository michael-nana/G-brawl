import { useCallback, useMemo, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Screen } from '@/components/ui';
import { getAvatars, getMyPoints, getProfile, purchaseAvatar, resolveImageUrl, updateProfile, type Avatar, type PointsSummary, type Profile } from '@/src/api';
import { useSession } from '@/src/session/session';
import { brandFor, type BrandColors } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';
import { getTabGrade } from '@/src/grades';

const categories = [
  { value: undefined, label: 'Tout' }, { value: 'HUMANS', label: 'Humains' },
  { value: 'FANTASY', label: 'Fantasy' }, { value: 'COMBAT', label: 'Combat' }, { value: 'ANIMALS', label: 'Animaux' },
] as const;

export default function ProfileScreen() {
  const { user, updateUser, signOut } = useSession();
  const { mode } = useAppTheme();
  const c = brandFor(mode);
  const styles = makeStyles(c);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [points, setPoints] = useState<PointsSummary | null>(null);
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [category, setCategory] = useState<string | undefined>();
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [avatarId, setAvatarId] = useState<string | null>(null);
  const [purchaseTarget, setPurchaseTarget] = useState<Avatar | null>(null);
  const [buyingAvatar, setBuyingAvatar] = useState(false);
  const [avatarPage, setAvatarPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const visibleAvatars = useMemo(() => category ? avatars.filter((avatar) => avatar.category === category) : avatars, [avatars, category]);
  const selectedAvatar = useMemo(() => avatars.find((avatar) => avatar.id === avatarId), [avatars, avatarId]);
  const avatarPages = Math.max(1, Math.ceil(visibleAvatars.length / 7));
  const pageAvatars = visibleAvatars.slice((avatarPage - 1) * 7, avatarPage * 7);
  const grade = profile ? getTabGrade(profile.balance) : null;
  const canSave = nickname.trim().length >= 3 && !saving;

  const load = useCallback(async () => {
    try {
      const [nextProfile, nextAvatars, nextPoints] = await Promise.all([getProfile(), getAvatars(), getMyPoints()]);
      setProfile(nextProfile); setNickname(nextProfile.nickname); setAvatarId(nextProfile.avatar?.id ?? null); setAvatars(nextAvatars); setPoints(nextPoints);
      updateUser({ nickname: nextProfile.nickname, avatarId: nextProfile.avatar?.id ?? null, avatar: nextProfile.avatar, balance: nextProfile.balance });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Impossible de charger le profil.'); }
    finally { setLoading(false); }
  }, [updateUser]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const save = async () => {
    setSaving(true); setError(''); setSuccess('');
    try {
      const updated = await updateProfile({ nickname: nickname.trim(), avatarId });
      setProfile(updated); updateUser({ nickname: updated.nickname, avatarId: updated.avatar?.id ?? null, avatar: updated.avatar, balance: updated.balance });
      setSuccess('Profil enregistre.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'La sauvegarde a echoue.'); }
    finally { setSaving(false); }
  };

  const buyAvatar = async () => {
    if (!purchaseTarget || !profile || buyingAvatar) return;
    setBuyingAvatar(true); setError(''); setSuccess('');
    try {
      const result = await purchaseAvatar(purchaseTarget.id);
      setAvatars((items) => items.map((item) => item.id === result.avatarId ? { ...item, owned: true } : item));
      setAvatarId(result.avatarId);
      setProfile((current) => current ? { ...current, balance: result.balance } : current);
      updateUser({ balance: result.balance });
      setPurchaseTarget(null);
      setSuccess('Avatar debloque. Enregistre le profil pour l’equiper.');
      void getMyPoints().then(setPoints).catch(() => undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Achat impossible.');
    } finally { setBuyingAvatar(false); }
  };

  return (
    <Screen tab="profile" contentStyle={styles.content}>
      <Text style={styles.title}>Profil</Text>
      <Text style={styles.subtitle}>Personnalise ton pseudo et ton avatar.</Text>

      {error ? <View style={[styles.notice, styles.noticeError]}><Text style={styles.noticeErrorText}>{error}</Text></View> : null}
      {success ? <View style={[styles.notice, styles.noticeSuccess]}><Text style={styles.noticeSuccessText}>{success}</Text></View> : null}
      {loading ? <ActivityIndicator color={c.ink} style={styles.loader} /> : null}

      {!loading && profile ? (
        <>
          {/* Carte profil */}
          <View style={styles.hero}>
            <View style={styles.heroAvatar}>
              {selectedAvatar?.imageUrl
                ? <Image source={{ uri: resolveImageUrl(selectedAvatar.imageUrl) }} style={styles.heroAvatarImage} />
                : <Text style={styles.heroAvatarLetter}>{nickname.slice(0, 1).toUpperCase() || 'G'}</Text>}
            </View>
            <View style={styles.heroInfo}>
              <Text style={styles.heroName} numberOfLines={1}>{profile.nickname}</Text>
              <View style={styles.gradeRow}>
                <MaterialCommunityIcons name={grade?.icon ?? 'shield-outline'} size={16} color={c.muted} />
                <Text style={styles.gradeText}>{profile.grade}</Text>
              </View>
            </View>
            <View style={styles.balance}>
              <Text style={styles.balanceNumber}>{profile.balance}</Text>
              <Text style={styles.balanceLabel}>Points</Text>
            </View>
          </View>

          {user?.role === 'ADMIN' ? (
            <Pressable onPress={() => router.push('/admin')} style={({ pressed }) => [styles.outline, pressed && styles.pressed]}>
              <MaterialCommunityIcons name="shield-account-outline" size={22} color={c.ink} />
              <Text style={styles.outlineText}>Ouvrir le back-office</Text>
            </Pressable>
          ) : null}

          {/* Activite des points */}
          <Text style={styles.section}>Activité des points</Text>
          <View style={styles.list}>
            {points?.transactions.length ? (
              <ScrollView style={styles.activityScroll} nestedScrollEnabled showsVerticalScrollIndicator>
                {points.transactions.map((transaction, index) => (
                  <View key={transaction.id} style={[styles.pointRow, index > 0 && styles.rowBorder]}>
                    <Text style={styles.pointReason}>{pointReason(transaction.reason)}</Text>
                    <Text style={[styles.pointAmount, transaction.amount < 0 && styles.pointSpent]}>
                      {transaction.amount > 0 ? '+' : transaction.amount < 0 ? '-' : ''}{Math.abs(transaction.amount)}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            ) : <Text style={styles.noPoints}>Tes gains et achats apparaitront ici.</Text>}
          </View>
          {/* Pseudo */}
          <Text style={styles.section}>Pseudonyme</Text>
          <TextInput value={nickname} onChangeText={setNickname} maxLength={20} autoCapitalize="words" placeholder="Ton pseudo" placeholderTextColor={c.muted} style={styles.input} />

          {/* Avatars */}
          <View style={styles.avatarHeading}>
            <Text style={[styles.section, { marginBottom: 0 }]}>Choisir un avatar</Text>
            <Text style={styles.avatarCount}>{visibleAvatars.length} disponibles</Text>
          </View>
          <View style={styles.categoryRow}>
            {categories.map((item) => {
              const active = category === item.value;
              return (
                <Pressable key={item.label} onPress={() => { setCategory(item.value); setAvatarPage(1); }} style={[styles.category, active && styles.categoryActive]}>
                  <Text style={[styles.categoryText, active && styles.categoryTextActive]}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.avatarGrid}>
            <Pressable onPress={() => setAvatarId(null)} style={[styles.avatarOption, avatarId === null && styles.avatarSelected]}>
              <View style={styles.avatarCircle}><Text style={styles.avatarPlaceholderText}>{nickname.slice(0, 1).toUpperCase() || 'G'}</Text></View>
              <Text style={styles.avatarName}>Initiale</Text>
            </Pressable>
            {pageAvatars.map((avatar) => (
              <Pressable key={avatar.id} onPress={() => avatar.owned ? setAvatarId(avatar.id) : setPurchaseTarget(avatar)} style={[styles.avatarOption, avatarId === avatar.id && styles.avatarSelected]}>
                <View style={styles.avatarThumbWrap}>
                  {avatar.imageUrl
                    ? <Image source={{ uri: resolveImageUrl(avatar.imageUrl) }} style={styles.avatarThumb} blurRadius={avatar.owned ? 0 : 12} />
                    : <View style={styles.avatarCircle}><Text style={styles.avatarPlaceholderText}>{avatar.name.slice(0, 1)}</Text></View>}
                  {!avatar.owned ? <View style={styles.lockOverlay}><MaterialCommunityIcons name="lock" size={19} color={c.bg} /></View> : null}
                </View>
                <Text style={styles.avatarName} numberOfLines={1}>{avatar.owned ? avatar.name : `${avatar.price} pts`}</Text>
              </Pressable>
            ))}
          </View>

          <Modal transparent visible={purchaseTarget !== null} animationType="fade" onRequestClose={() => setPurchaseTarget(null)}>
            <View style={styles.purchaseBackdrop}>
              <View style={styles.purchaseCard}>
                <MaterialCommunityIcons name="lock-open-variant" size={32} color={c.ink} />
                <Text style={styles.purchaseTitle}>Debloquer cet avatar ?</Text>
                <Text style={styles.purchaseName}>{purchaseTarget?.name}</Text>
                <Text style={styles.purchaseCost}>{purchaseTarget?.price.toLocaleString('fr-FR')} points</Text>
                <Text style={styles.purchaseBalance}>Solde : {profile.balance.toLocaleString('fr-FR')} points</Text>
                {purchaseTarget && profile.balance < purchaseTarget.price ? <Text style={styles.purchaseError}>Il te manque {(purchaseTarget.price - profile.balance).toLocaleString('fr-FR')} points.</Text> : null}
                <Pressable onPress={() => void buyAvatar()} disabled={buyingAvatar || !purchaseTarget || profile.balance < purchaseTarget.price} style={[styles.purchaseButton, (buyingAvatar || !purchaseTarget || profile.balance < purchaseTarget.price) && styles.disabled]}>
                  {buyingAvatar ? <ActivityIndicator color={c.bg} /> : <Text style={styles.purchaseButtonText}>Acheter pour {purchaseTarget?.price.toLocaleString('fr-FR')} pts</Text>}
                </Pressable>
                <Pressable onPress={() => setPurchaseTarget(null)} disabled={buyingAvatar} style={styles.purchaseCancel}><Text style={styles.purchaseCancelText}>Annuler</Text></Pressable>
              </View>
            </View>
          </Modal>
          {avatarPages > 1 ? (
            <View style={styles.avatarPagination}>
              <Pressable onPress={() => setAvatarPage((current) => Math.max(1, current - 1))} disabled={avatarPage <= 1} style={[styles.avatarPageButton, avatarPage <= 1 && styles.avatarPageDisabled]}>
                <Text style={styles.avatarPageText}>Précédent</Text>
              </Pressable>
              <Text style={styles.avatarPageCount}>Page {avatarPage} sur {avatarPages}</Text>
              <Pressable onPress={() => setAvatarPage((current) => Math.min(avatarPages, current + 1))} disabled={avatarPage >= avatarPages} style={[styles.avatarPageButton, avatarPage >= avatarPages && styles.avatarPageDisabled]}>
                <Text style={styles.avatarPageText}>Suivant</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Actions */}
          <Pressable onPress={() => void save()} disabled={!canSave} style={({ pressed }) => [styles.primary, !canSave && styles.disabled, pressed && styles.pressed]}>
            {saving ? <ActivityIndicator color={c.bg} /> : <Text style={styles.primaryText}>Enregistrer le profil</Text>}
          </Pressable>
          <Pressable onPress={() => void signOut()} style={styles.signOut}>
            <Text style={styles.signOutText}>Se déconnecter de {user?.email}</Text>
          </Pressable>
        </>
      ) : null}
    </Screen>
  );
}

function pointReason(reason: string) {
  return ({ LETTER_FOUND: 'Lettre trouvee', WIN_SOLO: 'Victoire contre le bot', WIN_MULTI: 'Victoire multijoueur', POWER_UP_PURCHASE: 'Achat bonus', AVATAR_PURCHASE: 'Achat avatar' } as Record<string, string>)[reason] ?? reason;
}

const makeStyles = (c: BrandColors) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 34, backgroundColor: c.bg },
  loader: { marginTop: 32 },

  title: { color: c.ink, fontSize: 52, lineHeight: 58, fontWeight: '900', letterSpacing: -2.5, marginTop: 8 },
  subtitle: { color: c.muted, fontSize: 16, marginTop: 2, marginBottom: 18 },

  notice: { borderRadius: 16, padding: 14, marginBottom: 14 },
  noticeError: { backgroundColor: c.soft },
  noticeErrorText: { color: c.red, fontSize: 14, fontWeight: '600' },
  noticeSuccess: { backgroundColor: c.soft },
  noticeSuccessText: { color: c.red, fontSize: 14, fontWeight: '600' },

  hero: { backgroundColor: c.ink, borderRadius: 28, padding: 20, flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  heroAvatar: { width: 68, height: 68, borderRadius: 34, overflow: 'hidden', backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' },
  heroAvatarImage: { width: 68, height: 68 },
  heroAvatarLetter: { color: c.bg, fontSize: 28, fontWeight: '900' },
  heroInfo: { flex: 1, marginLeft: 14 },
  heroName: { color: c.bg, fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  gradeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  gradeText: { color: c.muted, fontSize: 14 },
  balance: { alignItems: 'flex-end', marginLeft: 8 },
  balanceNumber: { color: c.bg, fontSize: 28, fontWeight: '900', letterSpacing: -1 },
  balanceLabel: { color: c.muted, fontSize: 13 },

  outline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 54, borderRadius: 27, borderWidth: 1, borderColor: c.border, backgroundColor: c.panel, marginBottom: 6 },
  outlineText: { color: c.ink, fontSize: 17, fontWeight: '600' },

  section: { color: c.ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.5, marginTop: 18, marginBottom: 10 },

  list: { backgroundColor: c.panel, borderRadius: 24, borderWidth: 1, borderColor: c.border, paddingHorizontal: 18, paddingVertical: 6 },
  activityScroll: { maxHeight: 270 },
  pointRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 54 },
  rowBorder: { borderTopWidth: 1, borderTopColor: c.border },
  pointReason: { color: c.ink, fontSize: 16 },
  pointAmount: { color: c.ink, fontSize: 17, fontWeight: '800' },
  pointSpent: { color: c.red },
  noPoints: { color: c.muted, fontSize: 15, paddingVertical: 16 },

  input: { color: c.ink, backgroundColor: c.panel, borderWidth: 1, borderColor: c.border, borderRadius: 22, paddingHorizontal: 20, height: 58, fontSize: 18, fontWeight: '600' },

  avatarHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 18, marginBottom: 12 },
  avatarCount: { color: c.muted, fontSize: 13, marginBottom: 4 },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  category: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20, backgroundColor: c.soft },
  categoryActive: { backgroundColor: c.ink },
  categoryText: { color: c.ink, fontSize: 14, fontWeight: '600' },
  categoryTextActive: { color: c.bg },

  avatarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 22 },
  avatarOption: { width: '22%', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 20, borderWidth: 2, borderColor: 'transparent', backgroundColor: c.panel },
  avatarSelected: { borderColor: c.ink },
  avatarThumb: { width: 52, height: 52, borderRadius: 26 },
  avatarThumbWrap: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden' },
  lockOverlay: { ...StyleSheet.absoluteFill, backgroundColor: '#0007', alignItems: 'center', justifyContent: 'center' },
  avatarCircle: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: c.soft },
  avatarPlaceholderText: { color: c.ink, fontWeight: '900', fontSize: 20 },
  avatarName: { color: c.muted, fontSize: 12, marginTop: 6 },
  purchaseBackdrop: { flex: 1, backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center', padding: 22 },
  purchaseCard: { width: '100%', maxWidth: 380, alignItems: 'center', backgroundColor: c.panel, borderRadius: 26, padding: 24, borderWidth: 1, borderColor: c.border },
  purchaseTitle: { color: c.ink, fontSize: 22, fontWeight: '900', marginTop: 12, textAlign: 'center' },
  purchaseName: { color: c.muted, fontSize: 16, marginTop: 6 },
  purchaseCost: { color: c.ink, fontSize: 25, fontWeight: '900', marginTop: 18 },
  purchaseBalance: { color: c.muted, fontSize: 14, marginTop: 4 },
  purchaseError: { color: c.red, fontSize: 14, fontWeight: '700', textAlign: 'center', marginTop: 10 },
  purchaseButton: { width: '100%', minHeight: 54, borderRadius: 27, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  purchaseButtonText: { color: c.bg, fontSize: 16, fontWeight: '800' },
  purchaseCancel: { padding: 12, marginTop: 4 },
  purchaseCancelText: { color: c.muted, fontSize: 15, fontWeight: '700' },
  avatarPagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -10, marginBottom: 22 },
  avatarPageButton: { minWidth: 92, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 20, backgroundColor: c.ink, alignItems: 'center' },
  avatarPageDisabled: { opacity: 0.35 },
  avatarPageText: { color: c.bg, fontSize: 13, fontWeight: '700' },
  avatarPageCount: { color: c.muted, fontSize: 13 },

  primary: { minHeight: 58, borderRadius: 29, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: c.bg, fontSize: 19, fontWeight: '800' },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },

  signOut: { alignItems: 'center', paddingVertical: 20, marginTop: 4 },
  signOutText: { color: c.red, fontSize: 15, fontWeight: '700' },
});





