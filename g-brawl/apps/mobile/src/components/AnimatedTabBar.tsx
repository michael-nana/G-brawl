// src/components/AnimatedTabBar.tsx
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { brandFor } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';

type AnimatedTabBarProps = {
  state: { routes: { key: string; name: string; params?: object }[]; index: number };
  descriptors: Record<string, { options: {
    href?: unknown;
    title?: string;
    tabBarIcon?: (props: { focused: boolean; color: ColorValue; size: number }) => React.ReactNode;
  } }>;
  emitter: {
    emit(event: { type: 'tabPress'; target: string; canPreventDefault: true }): unknown;
    emit(event: { type: 'tabLongPress'; target: string }): unknown;
  };
  navigateToTab(routeKey: string): void;
};

const BAR_H = 64; // hauteur de la barre (hors zone de sécurité)
const BALL = 60; // diamètre de la boule
const BALL_TOP = -BALL / 2 + 4; // position verticale de la boule au repos
const NOTCH_HALF = 46; // demi-largeur de l'encoche
const NOTCH_DEPTH = 38; // profondeur de l'encoche

/* ------------------------------------------------------------------ */
/*  Tête de hibou (style noir & blanc, oreilles pointues)             */
/* ------------------------------------------------------------------ */
function OwlHead({ size = 44 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {/* tête + oreilles */}
      <Path
        d="M10 34 L18 6 L40 22 Q50 19 60 22 L82 6 L90 34 Q96 50 89 66 Q80 90 50 92 Q20 90 11 66 Q4 50 10 34 Z"
        fill="#222"
      />
      {/* masque blanc */}
      <Ellipse cx="50" cy="56" rx="38" ry="29" fill="#fff" />
      {/* yeux */}
      <Circle cx="34" cy="54" r="13" fill="#1a1a1a" />
      <Circle cx="66" cy="58" r="13" fill="#1a1a1a" />
      <Circle cx="38" cy="49" r="4.5" fill="#fff" />
      <Circle cx="70" cy="53" r="4.5" fill="#fff" />
      {/* bec */}
      <Path d="M43 64 Q50 60 57 64 L53 76 Q50 79 47 76 Z" fill="#808080" />
      <Path d="M46 69 Q50 67 54 69 L52 75 Q50 77 48 75 Z" fill="#555" />
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Un onglet                                                         */
/* ------------------------------------------------------------------ */
function TabItem({
  label,
  focused,
  icon,
  onPress,
  onLongPress,
  width,
}: {
  label: string;
  focused: boolean;
  icon: React.ReactNode;
  onPress: () => void;
  onLongPress: () => void;
  width: number;
}) {
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const iconStyle = useAnimatedStyle(() => ({
    opacity: withTiming(focused ? 0 : 1, { duration: 150 }),
    transform: [{ translateY: withTiming(focused ? 10 : 0, { duration: 200 }) }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={{ width, height: BAR_H, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="button"
      accessibilityState={focused ? { selected: true } : {}}
    >
      <Animated.View style={[{ height: 26, justifyContent: 'center' }, iconStyle]}>{icon}</Animated.View>
      <Text
        style={{
          fontSize: 11,
          fontWeight: '700',
          marginTop: 2,
          color: focused ? brand.ink : brand.muted,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/*  Barre complète                                                    */
/* ------------------------------------------------------------------ */
export function AnimatedTabBar({ state, descriptors, emitter, navigateToTab }: AnimatedTabBarProps) {
  const { mode } = useAppTheme();
  const brand = brandFor(mode);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // On ignore les écrans cachés (ex: "games" avec href: null)
  const routes = state.routes.filter((route) => descriptors[route.key].options.href !== null);

  const tabW = width / routes.length;
  const centerOf = (i: number) => tabW * i + tabW / 2;

  const currentKey = state.routes[state.index].key;
  const found = routes.findIndex((r) => r.key === currentKey);
  const activeIndex = Math.max(found, 0);

  // Valeurs animées
  const ballX = useSharedValue(centerOf(activeIndex));
  const notchX = useSharedValue(centerOf(activeIndex));
  const jumpY = useSharedValue(0);
  const tilt = useSharedValue(0);
  const squash = useSharedValue(1);
  const prevIndex = useRef(activeIndex);

  useEffect(() => {
    const target = centerOf(activeIndex);
    const dir = activeIndex >= prevIndex.current ? 1 : -1;
    prevIndex.current = activeIndex;

    const FLIGHT = 420;
    const ease = Easing.inOut(Easing.cubic);

    // déplacement horizontal de la boule
    ballX.value = withTiming(target, { duration: FLIGHT, easing: ease });
    // l'encoche suit un peu après (la boule est en l'air)
    notchX.value = withDelay(120, withTiming(target, { duration: FLIGHT - 120, easing: ease }));

    // arc du saut : monte vite, redescend
    jumpY.value = withSequence(
      withTiming(-50, { duration: FLIGHT / 2, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: FLIGHT / 2, easing: Easing.in(Easing.quad) }),
    );

    // petite rotation pendant le vol
    tilt.value = withSequence(
      withTiming(dir * 22, { duration: FLIGHT / 2 }),
      withTiming(0, { duration: FLIGHT / 2 }),
    );

    // écrasement à l'atterrissage
    squash.value = withDelay(
      FLIGHT,
      withSequence(withTiming(0.78, { duration: 70 }), withSpring(1, { damping: 5, stiffness: 220 })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, width]);

  const SVG_W = width * 2;
  const totalH = BAR_H + insets.bottom;

  const notchStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: notchX.value - SVG_W / 2 }],
  }));

  const ballStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: ballX.value - BALL / 2 },
      { translateY: jumpY.value },
      { rotate: `${tilt.value}deg` },
      { scaleY: squash.value },
      { scaleX: 1 + (1 - squash.value) * 0.7 },
    ],
  }));

  // Forme de la barre avec encoche arrondie au centre du SVG
  const m = SVG_W / 2;
  const d = [
    `M0 0`,
    `H${m - NOTCH_HALF}`,
    `C${m - NOTCH_HALF + 22} 0 ${m - 32} ${NOTCH_DEPTH} ${m} ${NOTCH_DEPTH}`,
    `C${m + 32} ${NOTCH_DEPTH} ${m + NOTCH_HALF - 22} 0 ${m + NOTCH_HALF} 0`,
    `H${SVG_W}`,
    `V${totalH}`,
    `H0`,
    `Z`,
  ].join(' ');

  return (
    <View style={{ height: totalH, width }}>
      {/* fond avec encoche (clippé pour ne pas déborder) */}
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        <Animated.View style={[{ width: SVG_W, height: totalH }, notchStyle]}>
          <Svg width={SVG_W} height={totalH}>
            <Path d={d} fill={brand.panel} stroke={brand.border} strokeWidth={1} />
          </Svg>
        </Animated.View>
      </View>

      {/* la boule hibou */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: BALL_TOP,
            left: 0,
            width: BALL,
            height: BALL,
            borderRadius: BALL / 2,
            backgroundColor: brand.red,
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: brand.red,
            shadowOpacity: 0.5,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 4 },
            elevation: 8,
          },
          ballStyle,
        ]}
      >
        <View
          style={{
            width: BALL - 10,
            height: BALL - 10,
            borderRadius: (BALL - 10) / 2,
            backgroundColor: '#fff',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <OwlHead size={BALL - 16} />
        </View>
      </Animated.View>

      {/* onglets */}
      <View style={{ flexDirection: 'row', height: BAR_H }}>
        {routes.map((route, i) => {
          const { options } = descriptors[route.key];
          const focused = i === activeIndex && found !== -1;
          const label = (options.title ?? route.name) as string;

          const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true }) as { defaultPrevented?: boolean };
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
        const onLongPress = () => emitter.emit({ type: 'tabLongPress', target: route.key });

          return (
            <TabItem
              key={route.key}
              label={label}
              focused={focused}
              width={tabW}
              onPress={onPress}
              onLongPress={onLongPress}
              icon={options.tabBarIcon?.({
                focused,
                color: focused ? brand.ink : brand.muted,
                size: 24,
              })}
            />
          );
        })}
      </View>
    </View>
  );
}
