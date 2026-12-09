import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { brandFor, type BrandColors } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';

type TopAlertProps = { message: string; version: number; onDismiss: () => void };

export function TopAlert({ message, version, onDismiss }: TopAlertProps) {
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const styles = makeStyles(brand);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    opacity.stopAnimation();
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 1400, useNativeDriver: true }).start(({ finished }) => {
        if (finished) {
          onDismiss();
        }
      });
    }, 2400);
    return () => { clearTimeout(timer); opacity.stopAnimation(); };
  }, [message, version, opacity, onDismiss]);

  if (!message) return null;
  const translateY = opacity.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] });
  return (
    <Animated.View pointerEvents="none" style={[styles.alert, { opacity, transform: [{ translateY }] }]}>
      <View style={styles.icon}><MaterialCommunityIcons name="alert-circle-outline" size={22} color="#FFFFFF" /></View>
      <Text style={styles.message}>{message}</Text>
    </Animated.View>
  );
}

const makeStyles = (brand: BrandColors) => StyleSheet.create({
  alert: {
    position: 'absolute', top: 8, left: 18, right: 18, zIndex: 1000, elevation: 12,
    minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 11,
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18,
    backgroundColor: brand.ink, shadowColor: '#000', shadowOpacity: 0.18,
    shadowRadius: 14, shadowOffset: { width: 0, height: 5 },
  },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.red },
  message: { flex: 1, color: brand.bg, fontSize: 14, fontWeight: '700', lineHeight: 19 },
});


