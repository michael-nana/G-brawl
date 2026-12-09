import { Stack } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider, useSession } from '@/src/session/session';
import { colorsFor } from '@/src/theme';
import { ThemeProvider, useAppTheme } from '@/src/theme-context';

export { ErrorBoundary } from 'expo-router';

function Navigation() {
  const { hydrated, token } = useSession();
  const { mode, ready } = useAppTheme();
  const colors = colorsFor(mode);
  if (!hydrated || !ready) return <View style={[styles.loading, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.accent} size="large" /></View>;
  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={Boolean(token)}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="game" />
        </Stack.Protected>
        <Stack.Protected guard={!token}>
          <Stack.Screen name="auth" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return <SafeAreaProvider><ThemeProvider><SessionProvider><Navigation /></SessionProvider></ThemeProvider></SafeAreaProvider>;
}

const styles = StyleSheet.create({ loading: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
