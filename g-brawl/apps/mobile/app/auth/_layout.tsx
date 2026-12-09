import { Stack } from 'expo-router';
import { colorsFor } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';

export default function AuthLayout() {
  const { mode } = useAppTheme();
  const colors = colorsFor(mode);
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
