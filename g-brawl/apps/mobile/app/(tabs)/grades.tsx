import { Image, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Screen } from '@/components/ui';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { getMyPoints } from '@/src/api';
import { TAB_GRADES, getTabGrade, getNextTabGrade } from '@/src/grades';
import { useSession } from '@/src/session/session';
import { brandFor, type BrandColors } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ IMAGES : modifie les chemins ici â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const GRADE_MASCOT = require('../../assets/imgs/accueil.webp');
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€


export default function GradesScreen() {
  const { user, updateUser } = useSession();
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const c = { bg: brand.bg, ink: brand.ink, muted: brand.muted, panel: brand.panel, border: brand.border, pill: brand.soft, iconBg: brand.soft, barBg: mode === 'dark' ? '#454545' : '#3A3A3A' };
  const styles = makeStyles(c, brand);
  useFocusEffect(useCallback(() => {
    let active = true;
    void getMyPoints().then((summary) => {
      if (active) updateUser({ balance: summary.balance });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [updateUser]));
  const points = user?.balance ?? 0;
  const username = user?.nickname ?? '';
  const current = getTabGrade(points);
  const next = getNextTabGrade(current);
  const progress = next ? Math.max(0, Math.min(1, (points - current.minPoints) / (next.minPoints - current.minPoints))) : 1;

  return (
    <Screen tab="grades" contentStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.userRow}>
          <Text style={styles.username}>{username}</Text>
        </View>
        <View style={styles.pill}><MaterialCommunityIcons name={current.icon} size={16} color={c.ink} /><Text style={styles.pillText}>{current.name} · {points} pts</Text></View>
      </View>

      <Text style={styles.title}>Grades</Text>

      {/* Carte grade actuel */}
        <View style={styles.hero}>
        <View style={styles.heroLeft}>
          <Text style={styles.heroLabel}>Ton grade</Text>
          <View style={styles.heroGrade}><MaterialCommunityIcons name={current.icon} size={28} color={brand.bg} /><Text style={styles.heroName}>{current.name}</Text></View>
          <Text style={styles.heroPoints}>{points} pts</Text>
          <View style={styles.barBg}><View style={[styles.barFill, { width: `${progress * 100}%` }]} /></View>
          {next ? (
            <>
              <Text style={styles.heroProgress}>{points} / {next.minPoints}</Text>
              <Text style={styles.heroNext}>Prochain : {next.name}</Text>
            </>
          ) : <Text style={styles.heroNext}>Grade maximum atteint</Text>}
        </View>
        <Image source={GRADE_MASCOT} style={styles.heroMascot} resizeMode="contain" />
      </View>

      {/* Liste des grades */}
      <View style={styles.list}>
        {TAB_GRADES.map((grade, index) => {
          const unlocked = points >= grade.minPoints;
          const isCurrent = grade.name === current.name;
          return (
            <View key={grade.name} style={[styles.row, index > 0 && styles.rowBorder]}>
              <View style={styles.iconBox}>
              <MaterialCommunityIcons name={grade.icon} size={26} color={unlocked ? c.ink : c.muted} />
              </View>
              <Text style={[styles.gradeName, !unlocked && styles.locked]}>{grade.name}</Text>
              <Text style={[styles.gradePoints, !unlocked && styles.locked]}>{grade.minPoints} pts</Text>
              <View style={styles.statusBox}>
                {isCurrent ? (
                  <View style={styles.badge}><Text style={styles.badgeText}>Actuel</Text></View>
                ) : unlocked ? (
                  <MaterialCommunityIcons name="check" size={26} color={c.muted} />
                ) : (
                  <MaterialCommunityIcons name="lock" size={24} color={c.muted} />
                )}
              </View>
            </View>
          );
        })}
      </View>

      <Text style={styles.footer}>+1 par lettre trouvée · bonus de victoire selon le mode · aucune perte sur une mauvaise devinette</Text>
    </Screen>
  );
}

const makeStyles = (c: { bg: string; ink: string; muted: string; panel: string; border: string; pill: string; iconBg: string; barBg: string }, brand: BrandColors) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 34, backgroundColor: c.bg },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.pill },
  username: { color: c.ink, fontSize: 18, fontWeight: '800' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.pill, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9 },
  pillText: { color: c.ink, fontSize: 13, fontWeight: '600' },

  title: { color: c.ink, fontSize: 52, lineHeight: 58, fontWeight: '900', letterSpacing: -2.5, marginTop: 18, marginBottom: 16 },

  hero: { backgroundColor: brand.ink, borderRadius: 28, padding: 22, flexDirection: 'row', alignItems: 'center', marginBottom: 16, overflow: 'hidden', minHeight: 200 },
  heroLeft: { flex: 1 },
  heroLabel: { color: brand.muted, fontSize: 15 },
  heroGrade: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroName: { color: brand.bg, fontSize: 30, fontWeight: '900', letterSpacing: -1, marginTop: 2 },
  heroPoints: { color: brand.bg, fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  barBg: { height: 9, borderRadius: 5, backgroundColor: c.barBg, marginTop: 14, overflow: 'hidden' },
  barFill: { height: 9, borderRadius: 5, backgroundColor: brand.bg },
  heroProgress: { color: brand.bg, fontSize: 15, fontWeight: '700', marginTop: 8 },
  heroNext: { color: brand.muted, fontSize: 14, marginTop: 4 },
  heroMascot: { width: 140, height: 170, marginRight: -6 },

  list: { backgroundColor: c.panel, borderRadius: 24, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 66, paddingVertical: 6 },
  rowBorder: { borderTopWidth: 1, borderTopColor: c.border },
  iconBox: { width: 48, height: 48, borderRadius: 24, backgroundColor: c.iconBg, alignItems: 'center', justifyContent: 'center' },
  gradeName: { flex: 1, color: c.ink, fontSize: 19, fontWeight: '700', marginLeft: 14 },
  gradePoints: { color: c.ink, fontSize: 17, marginRight: 10 },
  locked: { color: c.muted },
  statusBox: { minWidth: 56, alignItems: 'flex-end', justifyContent: 'center' },
  badge: { backgroundColor: brand.ink, borderRadius: 16, paddingHorizontal: 13, paddingVertical: 7 },
  badgeText: { color: brand.bg, fontSize: 14, fontWeight: '700' },

  footer: { color: c.muted, fontSize: 13, textAlign: 'center', marginTop: 18 },
});




