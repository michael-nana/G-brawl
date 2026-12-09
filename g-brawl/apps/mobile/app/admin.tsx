import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Notice, PageTitle, Screen } from '@/components/ui';
import { createAvatar, deleteAvatar, getAdminPowerUps, getAudit, getAvatars, importDictionaryWords, updateAvatar, updatePowerUp, type AdminPowerUp, type AuditPage, type Avatar, type ImportWordsResult } from '@/src/api';
import { useSession } from '@/src/session/session';
import { colorsFor } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';

const avatarCategories = [
  { value: 'HUMANS', label: 'Humains' }, { value: 'FANTASY', label: 'Fantasy' },
  { value: 'COMBAT', label: 'Combat' }, { value: 'ANIMALS', label: 'Animaux' },
];

export default function AdminScreen() {
  const { hydrated, user } = useSession();
  const { mode } = useAppTheme();
  const colors = colorsFor(mode);
  const styles = makeStyles(colors);
  const [catalog, setCatalog] = useState<AdminPowerUp[]>([]);
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [audit, setAudit] = useState<AuditPage | null>(null);
  const [auditPage, setAuditPage] = useState(1);
  const [costs, setCosts] = useState<Record<string, string>>({});
  const [wordText, setWordText] = useState('');
  const [wordResult, setWordResult] = useState<ImportWordsResult | null>(null);
  const [avatarName, setAvatarName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarPrice, setAvatarPrice] = useState('0');
  const [avatarCategory, setAvatarCategory] = useState('HUMANS');
  const [avatarEdits, setAvatarEdits] = useState<Record<string, { name: string; imageUrl: string; price: string }>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [nextCatalog, nextAvatars, nextAudit] = await Promise.all([getAdminPowerUps(), getAvatars(), getAudit(auditPage)]);
      setCatalog(nextCatalog); setAvatars(nextAvatars); setAudit(nextAudit);
      setCosts(Object.fromEntries(nextCatalog.map((item) => [item.code, String(item.cost)])));
      setAvatarEdits(Object.fromEntries(nextAvatars.map((avatar) => [avatar.id, { name: avatar.name, imageUrl: avatar.imageUrl, price: String(avatar.price) }])));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Impossible de charger le back-office.'); }
    finally { setLoading(false); }
  }, [auditPage]);
  // Load protected administration data only for an authenticated administrator.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (user?.role === 'ADMIN') void load(); }, [user?.role, load]);

  const savePowerUp = async (item: AdminPowerUp) => {
    const cost = Number(costs[item.code]);
    if (!Number.isInteger(cost) || cost < 0 || cost > 10000) { setError('Le coût doit être un entier entre 0 et 10 000.'); return; }
    setSaving(item.code); setError(''); setSuccess('');
    try {
      await updatePowerUp(item.code, { cost });
      setSuccess(`Coût de « ${item.name} » mis à jour.`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Mise à jour impossible.'); }
    finally { setSaving(''); }
  };

  const togglePowerUp = async (item: AdminPowerUp) => {
    setSaving(item.code); setError(''); setSuccess('');
    try {
      await updatePowerUp(item.code, { active: !item.active });
      setSuccess(`« ${item.name} » ${item.active ? 'désactivé' : 'activé'}.`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Mise à jour impossible.'); }
    finally { setSaving(''); }
  };

  const toggleAvailability = async (item: AdminPowerUp, mode: 'availableInSolo' | 'availableInMulti') => {
    setSaving(item.code); setError(''); setSuccess('');
    try {
      await updatePowerUp(item.code, { [mode]: !item[mode] });
      setSuccess(`Disponibilité de « ${item.name} » mise à jour.`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Mise à jour impossible.'); }
    finally { setSaving(''); }
  };

  const submitWords = async () => {
    if (!wordText.trim()) return;
    setSaving('words'); setError(''); setSuccess(''); setWordResult(null);
    try {
      const result = await importDictionaryWords(wordText);
      setWordResult(result); setWordText(''); setSuccess(`${result.addedCount} mot(s) ajouté(s), ${result.duplicateCount} doublon(s), ${result.rejectedWords.length} rejet(s).`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Import impossible.'); }
    finally { setSaving(''); }
  };

  const submitAvatar = async () => {
    if (!avatarName.trim() || !avatarUrl.trim()) return;
    const price = Number(avatarPrice);
    if (!avatarPrice.trim() || !Number.isSafeInteger(price) || price < 0 || price > 1000000) { setError('Le prix doit être un entier entre 0 et 1 000 000.'); return; }
    setSaving('avatar'); setError(''); setSuccess('');
    try {
      const created = await createAvatar({ name: avatarName.trim(), category: avatarCategory, imageUrl: avatarUrl.trim(), price });
      setAvatars((items) => [...items, created].sort((a, b) => a.name.localeCompare(b.name)));
      setAvatarEdits((items) => ({ ...items, [created.id]: { name: created.name, imageUrl: created.imageUrl, price: String(created.price) } }));
      setAvatarName(''); setAvatarUrl(''); setAvatarPrice('0'); setSuccess('Avatar ajouté au catalogue.');
      await refreshAudit();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Création de l’avatar impossible.'); }
    finally { setSaving(''); }
  };

  const refreshAudit = async () => { try { setAudit(await getAudit(auditPage)); } catch { /* keep the current audit list */ } };
  const saveAvatar = async (avatar: Avatar) => {
    const edit = avatarEdits[avatar.id];
    if (!edit?.name.trim() || !edit.imageUrl.trim()) { setError('Le nom et l’URL de l’image sont obligatoires.'); return; }
    const price = Number(edit.price);
    if (!edit.price.trim() || !Number.isSafeInteger(price) || price < 0 || price > 1000000) { setError('Le prix doit être un entier entre 0 et 1 000 000.'); return; }
    setSaving(`avatar-edit-${avatar.id}`); setError(''); setSuccess('');
    try {
      const updated = await updateAvatar(avatar.id, { name: edit.name.trim(), imageUrl: edit.imageUrl.trim(), price });
      setAvatars((items) => items.map((item) => item.id === updated.id ? updated : item));
      setSuccess(`« ${updated.name} » mis à jour.`);
      await refreshAudit();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Mise à jour de l’avatar impossible.'); }
    finally { setSaving(''); }
  };
  const deactivateAvatar = async (avatar: Avatar) => {
    setSaving(`avatar-${avatar.id}`); setError(''); setSuccess('');
    try {
      await deleteAvatar(avatar.id);
      setAvatars((items) => items.filter((item) => item.id !== avatar.id));
      setSuccess(`« ${avatar.name} » retiré du catalogue.`);
      await refreshAudit();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Désactivation impossible.'); }
    finally { setSaving(''); }
  };

  if (!hydrated) return <Screen><ActivityIndicator color={colors.accent} style={styles.loader} /></Screen>;
  if (user?.role !== 'ADMIN') return <Screen><PageTitle eyebrow="ADMINISTRATION" title="Accès réservé." /><Notice>Cette page est accessible uniquement avec un compte ADMIN.</Notice><Button title="Retour" variant="secondary" onPress={() => router.back()} /></Screen>;

  return (
    <Screen contentStyle={styles.content}>
      <Pressable onPress={() => router.back()}><Text style={styles.back}>‹  Retour</Text></Pressable>
      <PageTitle eyebrow="BACK-OFFICE" title="Administration" subtitle="Gère les bonus, les avatars, le dictionnaire et consulte les actions administratives." />
      {error ? <Notice>{error}</Notice> : null}
      {success ? <Notice tone="success">{success}</Notice> : null}
      {loading ? <ActivityIndicator color={colors.accent} style={styles.inlineLoader} /> : null}

      <Text style={styles.sectionTitle}>Catalogue des bonus</Text>
      {catalog.map((item) => <Card key={item.code} style={styles.card}>
        <View style={styles.rowHeading}><Text style={styles.itemTitle}>{item.name}</Text><Text style={[styles.status, item.active ? styles.active : styles.inactive]}>{item.active ? 'ACTIF' : 'INACTIF'}</Text></View>
        <Text style={styles.muted}>{item.description}</Text>
        <Text style={styles.label}>Coût en points</Text>
        <TextInput value={costs[item.code] ?? String(item.cost)} onChangeText={(value) => setCosts((current) => ({ ...current, [item.code]: value.replace(/[^0-9]/gu, '') }))} keyboardType="number-pad" style={styles.input} />
        <View style={styles.buttonRow}>
          <Button title={`Solo · ${item.availableInSolo ? 'Oui' : 'Non'}`} variant="quiet" onPress={() => void toggleAvailability(item, 'availableInSolo')} loading={saving === item.code} style={styles.flexButton} />
          <Button title={`Multi · ${item.availableInMulti ? 'Oui' : 'Non'}`} variant="quiet" onPress={() => void toggleAvailability(item, 'availableInMulti')} loading={saving === item.code} style={styles.flexButton} />
        </View>
        <View style={styles.buttonRow}>
          <Button title="Enregistrer le coût" variant="secondary" onPress={() => void savePowerUp(item)} loading={saving === item.code} style={styles.flexButton} />
          <Button title={item.active ? 'Désactiver' : 'Activer'} variant="quiet" onPress={() => void togglePowerUp(item)} loading={saving === item.code} style={styles.flexButton} />
        </View>
      </Card>)}

      <Text style={styles.sectionTitle}>Catalogue d’avatars</Text>
      <Card style={styles.card}>
        <TextInput value={avatarName} onChangeText={setAvatarName} placeholder="Nom de l’avatar" placeholderTextColor={colors.muted} style={styles.input} />
        <TextInput value={avatarUrl} onChangeText={setAvatarUrl} placeholder="URL de l’image" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={styles.input} />
        <TextInput value={avatarPrice} onChangeText={(value) => setAvatarPrice(value.replace(/[^0-9]/gu, ''))} placeholder="Prix en points (0 = gratuit)" placeholderTextColor={colors.muted} keyboardType="number-pad" style={styles.input} />
        <View style={styles.categoryRow}>{avatarCategories.map((category) => <Pressable key={category.value} onPress={() => setAvatarCategory(category.value)} style={[styles.category, avatarCategory === category.value && styles.categorySelected]}><Text style={[styles.categoryText, avatarCategory === category.value && styles.categoryTextSelected]}>{category.label}</Text></Pressable>)}</View>
        <Button title="Ajouter l’avatar" onPress={() => void submitAvatar()} loading={saving === 'avatar'} disabled={!avatarName.trim() || !avatarUrl.trim()} />
      </Card>
      {avatars.map((avatar) => <Card key={avatar.id} style={styles.avatarRow}>
        <View style={styles.avatarInfo}>
          <TextInput value={avatarEdits[avatar.id]?.name ?? avatar.name} onChangeText={(value) => setAvatarEdits((items) => ({ ...items, [avatar.id]: { ...items[avatar.id], name: value, imageUrl: items[avatar.id]?.imageUrl ?? avatar.imageUrl } }))} placeholder="Nom" placeholderTextColor={colors.muted} style={styles.input} />
          <TextInput value={avatarEdits[avatar.id]?.imageUrl ?? avatar.imageUrl} onChangeText={(value) => setAvatarEdits((items) => ({ ...items, [avatar.id]: { ...items[avatar.id], name: items[avatar.id]?.name ?? avatar.name, imageUrl: value } }))} placeholder="URL de l’image" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={styles.input} />
          <TextInput value={avatarEdits[avatar.id]?.price ?? String(avatar.price)} onChangeText={(value) => setAvatarEdits((items) => ({ ...items, [avatar.id]: { ...items[avatar.id], name: items[avatar.id]?.name ?? avatar.name, imageUrl: items[avatar.id]?.imageUrl ?? avatar.imageUrl, price: value.replace(/[^0-9]/gu, '') } }))} placeholder="Prix en points (0 = gratuit)" placeholderTextColor={colors.muted} keyboardType="number-pad" style={styles.input} />
          <Text style={styles.muted}>{avatar.category}</Text>
        </View>
        <View style={styles.avatarActions}><Button title="Enregistrer" variant="secondary" onPress={() => void saveAvatar(avatar)} loading={saving === `avatar-edit-${avatar.id}`} /><Button title="Retirer" variant="quiet" onPress={() => void deactivateAvatar(avatar)} loading={saving === `avatar-${avatar.id}`} /></View>
      </Card>)}

      <Text style={styles.sectionTitle}>Importer des mots</Text>
      <Card style={styles.card}>
        <Text style={styles.muted}>Sépare les mots par des espaces, virgules ou retours à la ligne. Seuls les mots valides de 4 à 20 lettres sont ajoutés.</Text>
        <TextInput value={wordText} onChangeText={setWordText} multiline textAlignVertical="top" placeholder="GALAXIE, BATEAU, CHOCOLAT…" placeholderTextColor={colors.muted} autoCapitalize="characters" style={[styles.input, styles.textarea]} />
        <Button title="Importer les mots" onPress={() => void submitWords()} loading={saving === 'words'} disabled={!wordText.trim()} />
        {wordResult?.rejectedWords.length ? <Text style={styles.rejected}>Rejets : {wordResult.rejectedWords.slice(0, 8).map((word) => word.word).join(', ')}</Text> : null}
      </Card>

      <Text style={styles.sectionTitle}>Journal d’audit</Text>
      {audit?.items.length ? audit.items.map((entry) => <Card key={entry.id} style={styles.auditRow}>
        <View style={styles.auditHeading}><Text style={styles.auditAction}>{entry.action}</Text><Text style={styles.auditDate}>{new Date(entry.createdAt).toLocaleString('fr-FR')}</Text></View>
        <Text style={styles.muted}>{entry.user?.nickname ?? 'Système'} · {entry.entity ?? 'Action'}{entry.entityId ? ` · ${entry.entityId.slice(0, 8)}` : ''}</Text>
      </Card>) : <Card style={styles.card}><Text style={styles.muted}>Aucune action administrative enregistrée.</Text></Card>}
      {audit ? <>
        <Text style={styles.auditMore}>Page {audit.page} sur {audit.totalPages} · {audit.total} actions</Text>
        {audit.totalPages > 1 ? <View style={styles.buttonRow}>
          <Button title="Précédent" variant="secondary" onPress={() => setAuditPage((value) => Math.max(1, value - 1))} disabled={auditPage <= 1} style={styles.flexButton} />
          <Button title="Suivant" variant="secondary" onPress={() => setAuditPage((value) => Math.min(audit.totalPages, value + 1))} disabled={auditPage >= audit.totalPages} style={styles.flexButton} />
        </View> : null}
      </> : null}
    </Screen>
  );
}

const makeStyles = (colors: ReturnType<typeof colorsFor>) => StyleSheet.create({
  content: { paddingBottom: 42 }, loader: { marginTop: 70 }, inlineLoader: { marginBottom: 14 }, back: { color: colors.muted, fontSize: 13, fontWeight: '800', marginBottom: 18 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '900', marginTop: 12, marginBottom: 11 },
  card: { padding: 15, marginBottom: 10 }, rowHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }, itemTitle: { color: colors.text, fontSize: 13, fontWeight: '900' }, muted: { color: colors.muted, fontSize: 10, lineHeight: 16 },
  status: { fontSize: 8, fontWeight: '900', letterSpacing: 1 }, active: { color: colors.success }, inactive: { color: colors.danger }, label: { color: colors.text, fontSize: 10, fontWeight: '800', marginTop: 11, marginBottom: 5 },
  input: { color: colors.text, backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.border, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 10, marginTop: 8, marginBottom: 7, fontSize: 12 }, textarea: { minHeight: 105, marginTop: 14, paddingTop: 12 },
  buttonRow: { flexDirection: 'row', gap: 8, marginTop: 7 }, flexButton: { flex: 1 }, categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginVertical: 8 },
  category: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 18, backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.border }, categorySelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft }, categoryText: { color: colors.muted, fontSize: 9, fontWeight: '800' }, categoryTextSelected: { color: colors.accent },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, paddingHorizontal: 13, paddingVertical: 8 }, avatarInfo: { flex: 1 }, avatarActions: { gap: 4 }, rejected: { color: colors.danger, fontSize: 10, marginTop: 9 }, auditRow: { padding: 13, marginBottom: 8 }, auditHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 5 }, auditAction: { color: colors.text, fontSize: 10, fontWeight: '900', flex: 1 }, auditDate: { color: colors.muted, fontSize: 8 }, auditMore: { color: colors.muted, fontSize: 10, textAlign: 'center', marginVertical: 9 },
});
