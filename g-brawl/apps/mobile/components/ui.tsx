import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewProps, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colorsFor } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';
import { TabSwipeArea, type SwipeTab } from '@/components/TabSwipeArea';

export function Screen({ children, contentStyle, refreshControl, tab }: { children: ReactNode; contentStyle?: ViewStyle; refreshControl?: ScrollViewProps['refreshControl']; tab?: SwipeTab }) {
  const { styles } = useThemeStyles();
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}><TabSwipeArea tab={tab}><ScrollView contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>{children}</ScrollView></TabSwipeArea></SafeAreaView>;
}
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) { const { styles } = useThemeStyles(); return <View style={[styles.card, style]}>{children}</View>; }
export function PageTitle({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
  const { styles } = useThemeStyles();
  return <View style={styles.pageTitle}><Text style={styles.eyebrow}>{eyebrow}</Text><Text style={styles.title}>{title}</Text>{subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}</View>;
}
export function Button({ title, onPress, disabled, loading, variant = 'primary', style }: { title: string; onPress: () => void; disabled?: boolean; loading?: boolean; variant?: 'primary' | 'secondary' | 'quiet'; style?: ViewStyle }) {
  const { colors, styles } = useThemeStyles();
  return <Pressable onPress={onPress} disabled={disabled || loading} style={({ pressed }) => [styles.button, variant === 'secondary' && styles.secondaryButton, variant === 'quiet' && styles.quietButton, (disabled || loading) && styles.disabledButton, pressed && !disabled && styles.pressed, style]}>{loading ? <ActivityIndicator color={variant === 'primary' ? colors.background : colors.accent} /> : <Text style={[styles.buttonText, variant !== 'primary' && styles.secondaryButtonText]}>{title}</Text>}</Pressable>;
}
export function Field({ label, containerStyle, ...props }: TextInputProps & { label: string; containerStyle?: ViewStyle }) {
  const { colors, styles } = useThemeStyles();
  return <View style={[styles.field, containerStyle]}><Text style={styles.fieldLabel}>{label}</Text><TextInput placeholderTextColor={colors.muted} selectionColor={colors.accent} style={styles.input} {...props} /></View>;
}
export function EmptyState({ title, message }: { title: string; message: string }) {
  const { styles } = useThemeStyles();
  return <Card style={styles.empty}><View style={styles.emptyGlyph}><Text style={styles.emptyGlyphText}>✳</Text></View><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyMessage}>{message}</Text></Card>;
}
export function Notice({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'success' }) {
  const { styles } = useThemeStyles();
  return <View style={[styles.notice, tone === 'success' && styles.successNotice]}><Text style={[styles.noticeText, tone === 'success' && styles.successText]}>{children}</Text></View>;
}

function useThemeStyles() {
  const { mode } = useAppTheme();
  const colors = colorsFor(mode);
  return { colors, styles: makeStyles(colors) };
}

const makeStyles = (colors: ReturnType<typeof colorsFor>) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, content: { paddingHorizontal: 20, paddingTop: 21, paddingBottom: 30, flexGrow: 1 },
  card: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 15 },
  pageTitle: { marginBottom: 22 }, eyebrow: { color: colors.accent, fontWeight: '900', fontSize: 9, letterSpacing: 2.2, marginBottom: 7 },
  title: { color: colors.text, fontSize: 29, lineHeight: 34, fontWeight: '900' }, subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 8, maxWidth: 320 },
  button: { minHeight: 48, paddingHorizontal: 17, paddingVertical: 13, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.accent },
  secondaryButton: { backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.border }, quietButton: { backgroundColor: 'transparent' },
  buttonText: { color: colors.background, fontWeight: '900', fontSize: 13 }, secondaryButtonText: { color: colors.text },
  disabledButton: { opacity: 0.5 }, pressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  field: { marginBottom: 15 }, fieldLabel: { color: colors.text, fontWeight: '800', fontSize: 12, marginBottom: 8 },
  input: { minHeight: 49, color: colors.text, backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: 13, paddingHorizontal: 14, fontSize: 14 },
  empty: { alignItems: 'center', padding: 23, marginTop: 8 }, emptyGlyph: { width: 47, height: 47, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  emptyGlyphText: { color: colors.accent, fontSize: 25 }, emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '900', marginTop: 13 },
  emptyMessage: { color: colors.muted, textAlign: 'center', fontSize: 12, lineHeight: 18, marginTop: 5, maxWidth: 260 },
  notice: { padding: 12, borderRadius: 12, backgroundColor: '#371F2A', borderWidth: 1, borderColor: '#693443', marginBottom: 14 },
  noticeText: { color: colors.danger, fontSize: 12, lineHeight: 18 }, successNotice: { backgroundColor: colors.accentSoft, borderColor: '#414F2B' }, successText: { color: colors.accent },
});
