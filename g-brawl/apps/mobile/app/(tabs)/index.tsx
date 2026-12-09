import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getProfile, resolveImageUrl } from '@/src/api';
import { useSession } from '@/src/session/session';
import { brandFor, type BrandColors } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';
import { getGrade, getNextGrade } from '@/src/grades';
import { TabSwipeArea } from '@/components/TabSwipeArea';

const MASCOT = require('../../assets/imgs/accueil.webp');

export default function HomeScreen() {
  const { user, updateUser } = useSession();
  const { mode, toggleTheme } = useAppTheme();
  const brand = brandFor(mode);
  const styles = makeStyles(brand);
  useFocusEffect(useCallback(() => {
    let active = true;
    void getProfile().then((profile) => {
      if (active) updateUser({ nickname: profile.nickname, avatarId: profile.avatar?.id ?? null, avatar: profile.avatar, balance: profile.balance });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [updateUser]));
  const points = user?.balance ?? 0;
  const grade = getGrade(points);
  const nextGrade = getNextGrade(grade);
  const progress = nextGrade ? Math.max(0, Math.min(1, (points - grade.minPoints) / (nextGrade.minPoints - grade.minPoints))) : 1;
  const go = (mode: 'solo' | 'create' | 'join') => router.push({ pathname: '/game/lobby', params: { mode } });

  return (
    <TabSwipeArea tab="home"><SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topbar}>
          <Link href="/(tabs)/profile" asChild><Pressable style={styles.player}>
            <View style={styles.avatar}>{user?.avatar?.imageUrl ? <Image source={{ uri: resolveImageUrl(user.avatar.imageUrl) }} style={styles.avatarImage} /> : <Text style={styles.avatarText}>{user?.nickname?.slice(0, 1).toUpperCase() ?? '?'}</Text>}</View>
            <Text style={styles.nickname} numberOfLines={1}>{user?.nickname ?? 'Mon profil'}</Text>
          </Pressable></Link>
          <View style={styles.topActions}>
            <Link href="/(tabs)/grades" asChild><Pressable style={styles.rankPill}>
              <MaterialCommunityIcons name={grade.icon} size={16} color={brand.red} />
              <Text style={styles.rankText}>{grade.name} · {points.toLocaleString('fr-FR')} pts</Text>
            </Pressable></Link>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={mode === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre'}
              onPress={toggleTheme}
              style={({ pressed }) => [styles.themeToggle, pressed && styles.pressed]}
            >
              <MaterialCommunityIcons name={mode === 'dark' ? 'white-balance-sunny' : 'moon-waning-crescent'} size={20} color={brand.ink} />
            </Pressable>
          </View>
        </View>
        <View style={styles.hero}><View style={styles.heroText}><Text style={styles.word}>Word</Text><Text style={styles.brawl}>Brawl</Text><Text style={styles.tagline}>Le duel de mots</Text></View><Image source={MASCOT} style={styles.mascot} resizeMode="contain" /></View>
        <Text style={styles.progressLabel}><Text style={styles.progressStrong}>{points}</Text>{nextGrade ? ` / ${nextGrade.minPoints} pts vers ` : ' pts · '}<Text style={styles.progressStrong}>{nextGrade ? nextGrade.name : 'Grade maximum'}</Text></Text>
        <View style={styles.track}><View style={[styles.fill, { width: `${progress * 100}%` }]} /></View>
        <Pressable onPress={() => go('solo')} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}><View style={styles.primaryIcon}><MaterialCommunityIcons name="robot-outline" size={22} color={brand.bg} /></View><Text style={styles.primaryTitle}>Jouer contre l’ordi</Text><MaterialCommunityIcons name="arrow-right" size={28} color={brand.bg} /></Pressable>
        <Pressable onPress={() => go('create')} style={({ pressed }) => [styles.card, pressed && styles.pressed]}><View style={styles.cardIcon}><MaterialCommunityIcons name="account-multiple-plus-outline" size={24} color={brand.red} /></View><View style={styles.cardText}><Text style={styles.cardTitle}>Jouer avec un ami</Text><Text style={styles.cardHint}>Crée une salle</Text></View><MaterialCommunityIcons name="chevron-right" size={28} color={brand.ink} /></Pressable>
        <Pressable onPress={() => go('join')} style={({ pressed }) => [styles.card, pressed && styles.pressed]}><View style={styles.cardIcon}><MaterialCommunityIcons name="key-variant" size={24} color={brand.red} /></View><View style={styles.cardText}><Text style={styles.cardTitle}>Rejoindre un ami</Text><Text style={styles.cardHint}>Entre un code</Text></View><MaterialCommunityIcons name="chevron-right" size={28} color={brand.ink} /></Pressable>
        <View style={styles.bottomLinks}>
          <Link href="/(tabs)/leaderboard" asChild><Pressable style={styles.bottomLink}><MaterialCommunityIcons name="trophy-outline" size={18} color={brand.ink} /><Text style={styles.bottomText}>Classement</Text></Pressable></Link>
          <Link href="/(tabs)/games" asChild><Pressable style={styles.bottomLink}><MaterialCommunityIcons name="clipboard-text-clock-outline" size={18} color={brand.ink} /><Text style={styles.bottomText}>Mes parties</Text></Pressable></Link>
        </View>
      </ScrollView>
    </SafeAreaView></TabSwipeArea>
  );
}

const makeStyles = (brand: BrandColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.bg }, content: { paddingHorizontal: 22, paddingTop: 10, paddingBottom: 40 },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, player: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: '42%' }, topActions: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 }, themeToggle: { width: 38, height: 38, borderRadius: 19, backgroundColor: brand.soft, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden', backgroundColor: brand.ink, alignItems: 'center', justifyContent: 'center' }, avatarImage: { width: 46, height: 46 }, avatarText: { color: brand.bg, fontSize: 18, fontWeight: '900' }, nickname: { color: brand.ink, fontSize: 20, fontWeight: '800' },
  rankPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 9, paddingHorizontal: 10, borderRadius: 20, backgroundColor: brand.soft, maxWidth: 180 }, rankText: { color: brand.ink, fontSize: 11, fontWeight: '700', flexShrink: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', marginTop: 14, minHeight: 210 }, heroText: { flex: 1.05, zIndex: 1 }, word: { color: brand.ink, fontSize: 56, fontWeight: '900', letterSpacing: -3, lineHeight: 56 }, brawl: { color: brand.ink, fontSize: 56, fontWeight: '900', letterSpacing: -3, lineHeight: 58 }, tagline: { color: brand.muted, fontSize: 18, marginTop: 8 }, mascot: { flex: 2, height: 250 },
  progressLabel: { color: brand.muted, fontSize: 14, marginTop: 18, marginBottom: 10 }, progressStrong: { color: brand.ink, fontWeight: '800' }, track: { height: 9, borderRadius: 5, backgroundColor: brand.soft, overflow: 'hidden', marginBottom: 24 }, fill: { height: '100%', backgroundColor: brand.ink, borderRadius: 5 },
  primary: { flexDirection: 'row', alignItems: 'center', minHeight: 72, paddingHorizontal: 18, borderRadius: 24, backgroundColor: brand.ink, marginBottom: 14 }, primaryIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: brand.red, alignItems: 'center', justifyContent: 'center', marginRight: 14 }, primaryTitle: { flex: 1, color: brand.bg, fontSize: 20, fontWeight: '800' },
  card: { flexDirection: 'row', alignItems: 'center', minHeight: 82, paddingHorizontal: 18, borderRadius: 22, backgroundColor: brand.panel, borderWidth: 1, borderColor: brand.border, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 }, cardIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#FDECEC', alignItems: 'center', justifyContent: 'center' }, cardText: { flex: 1, marginLeft: 14 }, cardTitle: { color: brand.ink, fontSize: 18, fontWeight: '800' }, cardHint: { color: brand.muted, fontSize: 14, marginTop: 3 }, pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },
  bottomLinks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingHorizontal: 4 }, bottomLink: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 10 }, bottomText: { color: brand.ink, fontSize: 13, fontWeight: '700' },
});

