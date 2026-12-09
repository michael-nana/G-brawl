import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

export type SwipeTab = 'home' | 'leaderboard' | 'grades' | 'profile';

const routes: SwipeTab[] = ['home', 'leaderboard', 'grades', 'profile'];
const hrefs: Record<SwipeTab, '/(tabs)' | '/(tabs)/leaderboard' | '/(tabs)/grades' | '/(tabs)/profile'> = {
  home: '/(tabs)',
  leaderboard: '/(tabs)/leaderboard',
  grades: '/(tabs)/grades',
  profile: '/(tabs)/profile',
};

type PendingSlide = { tab: SwipeTab; direction: -1 | 1 };
const TabSwipeContext = createContext<React.MutableRefObject<PendingSlide | null> | null>(null);

export function TabSwipeProvider({ children }: { children: ReactNode }) {
  const pendingSlide = useRef<PendingSlide | null>(null);
  return <TabSwipeContext.Provider value={pendingSlide}>{children}</TabSwipeContext.Provider>;
}

export function TabSwipeArea({ children, tab }: { children: ReactNode; tab?: SwipeTab }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const pendingSlideRef = useContext(TabSwipeContext);
  const [translateX] = useState(() => new Animated.Value(0));
  const { width } = useWindowDimensions();

  useFocusEffect(useCallback(() => {
    const pending = pendingSlideRef?.current;
    const incoming = pending?.tab === tab ? pending : null;
    if (pendingSlideRef) pendingSlideRef.current = null;
    if (!incoming) {
      translateX.setValue(0);
      return;
    }
    translateX.setValue(-incoming.direction * width);
    Animated.timing(translateX, {
      toValue: 0,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [pendingSlideRef, tab, translateX, width]));

  const onTouchStart = (event: GestureResponderEvent) => {
    translateX.stopAnimation();
    const touch = event.nativeEvent.touches[0];
    if (touch) {
      start.current = { x: touch.pageX, y: touch.pageY };
      translateX.setValue(0);
    }
  };

  const onTouchMove = (event: GestureResponderEvent) => {
    const origin = start.current;
    const touch = event.nativeEvent.touches[0];
    if (!tab || !origin || !touch) return;
    const dx = touch.pageX - origin.x;
    const dy = touch.pageY - origin.y;
    if (Math.abs(dx) <= Math.abs(dy) * 1.15) return;
    const current = routes.indexOf(tab);
    const hasDestination = routes[current + (dx < 0 ? 1 : -1)] !== undefined;
    if (hasDestination) translateX.setValue(Math.max(-width, Math.min(width, dx)));
  };

  const onTouchEnd = (event: GestureResponderEvent) => {
    const origin = start.current;
    start.current = null;
    if (!tab || !origin) return;
    const touch = event.nativeEvent.changedTouches[0];
    if (!touch) {
      snapBack();
      return;
    }
    const dx = touch.pageX - origin.x;
    const dy = touch.pageY - origin.y;
    const isHorizontal = Math.abs(dx) >= Math.abs(dy) * 1.15;
    const current = routes.indexOf(tab);
    const direction = (dx < 0 ? -1 : 1) as -1 | 1;
    const next = isHorizontal && Math.abs(dx) > width * 0.2 ? routes[current + (direction < 0 ? 1 : -1)] : undefined;

    if (!next) {
      snapBack();
      return;
    }
    if (pendingSlideRef) pendingSlideRef.current = { tab: next, direction };
    Animated.timing(translateX, {
      toValue: direction * width,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) router.navigate(hrefs[next]);
    });
  };

  const snapBack = () => Animated.spring(translateX, { toValue: 0, speed: 16, bounciness: 3, useNativeDriver: true }).start();

  return <Animated.View style={[styles.fill, { transform: [{ translateX }] }]} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={() => { start.current = null; snapBack(); }}>{children}</Animated.View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
