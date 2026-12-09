import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { colorsFor } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';

export default function NotFoundScreen() {
  const { mode } = useAppTheme();
  const colors = colorsFor(mode);
  const styles = makeStyles(colors);
  return (
    <>
      <Stack.Screen options={{ title: 'Introuvable' }} />
      <View style={styles.container}>
        <Text style={styles.title}>Cette page n’existe pas.</Text>

        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Retour à l’accueil</Text>
        </Link>
      </View>
    </>
  );
}

const makeStyles = (colors: ReturnType<typeof colorsFor>) => StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: colors.background },
  title: {
    fontSize: 20, fontWeight: 'bold', color: colors.text,
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
  linkText: {
    fontSize: 14,
    color: colors.accent,
  },
});
