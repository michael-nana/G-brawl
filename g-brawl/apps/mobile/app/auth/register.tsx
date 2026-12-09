import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Reanimated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Screen } from '@/components/ui';
import OwlHead from '@/src/components/OwlHead';
import { useSession } from '@/src/session/session';
import { brand, colorsFor } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';

// ───────────── IMAGE : modifie le chemin ici ─────────────
const REGISTER_IMAGE = require('../../assets/imgs/inscription.webp'); // la photo / mascotte en haut de la page
// ─────────────────────────────────────────────────────────

type Palette = ReturnType<typeof colorsFor>;
type Styles = ReturnType<typeof makeStyles>;

const STEPS = [
  { title: 'Comment on t’appelle ?', subtitle: 'Choisis un pseudo de 3 à 20 caractères.' },
  { title: 'Ton adresse e-mail', subtitle: 'Elle te servira à te connecter.' },
  { title: 'Protège ton compte', subtitle: 'Au moins 8 caractères. Le rôle joueur est attribué automatiquement.' },
];

export default function RegisterScreen() {
  const { signUp } = useSession();
  const { mode } = useAppTheme();
  const colors = colorsFor(mode);
  const styles = makeStyles(colors);
  const [step, setStep] = useState(0);
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const firstRender = useRef(true);

  const last = STEPS.length - 1;
  const valid = [
    nickname.trim().length >= 3,
    /^\S+@\S+\.\S+$/u.test(email.trim()),
    password.length >= 8,
  ];
  const canContinue = valid[step] && !busy;

  // Le formulaire réapparaît quand le hibou a fini d'atterrir
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 300, delay: LANDING_MS - 150, useNativeDriver: true }).start();
  }, [step, fade]);

  const submit = async () => {
    setError(''); setBusy(true);
    try { await signUp(email.trim(), password, nickname.trim()); router.replace('/(tabs)'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Création du compte impossible.'); }
    finally { setBusy(false); }
  };
  const next = () => {
    if (!canContinue) return;
    setError('');
    if (step < last) setStep(step + 1); else void submit();
  };
  const back = () => {
    setError('');
    if (step > 0) setStep(step - 1); else router.replace('/auth/login');
  };

  return (
    <Screen contentStyle={styles.content}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Retour */}
        <Pressable onPress={back} hitSlop={12} style={styles.back}>
          <MaterialCommunityIcons name="chevron-left" size={30} color={colors.text} />
          <Text style={styles.backText}>{step === 0 ? 'Retour à la connexion' : 'Étape précédente'}</Text>
        </Pressable>

        {/* Zone photo / mascotte */}
        <View style={styles.imageZone}>
          <Image source={REGISTER_IMAGE} style={styles.image} resizeMode="contain" />
          <View style={styles.imageShadow}><SoftShadow /></View>
        </View>

        {/* Le hibou saute d'un point à l'autre */}
        <OwlStepper step={step} total={STEPS.length} colors={colors} styles={styles} />

        {/* Titre de l'étape */}
        <Animated.View style={{ opacity: fade }}>
          <Text style={styles.title}>{STEPS[step].title}</Text>
          <Text style={styles.subtitle}>{STEPS[step].subtitle}</Text>

          <View style={styles.form}>
            {error ? <View style={styles.notice}><Text style={styles.noticeText}>{error}</Text></View> : null}

            {step === 0 ? (
              <>
                <Text style={styles.label}>Pseudo</Text>
                <TextInput key="nickname" value={nickname} onChangeText={setNickname} placeholder="3 à 20 caractères" placeholderTextColor={colors.muted} maxLength={20} autoCapitalize="words" autoComplete="nickname" returnKeyType="next" onSubmitEditing={next} style={styles.input} />
              </>
            ) : null}

            {step === 1 ? (
              <>
                <Text style={styles.label}>Adresse e-mail</Text>
                <TextInput key="email" value={email} onChangeText={setEmail} placeholder="toi@exemple.com" placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} returnKeyType="next" onSubmitEditing={next} style={styles.input} />
              </>
            ) : null}

            {step === 2 ? (
              <>
                <Text style={styles.label}>Mot de passe</Text>
                <View style={styles.passwordRow}>
                  <TextInput key="password" value={password} onChangeText={setPassword} placeholder="8 caractères minimum" placeholderTextColor={colors.muted} secureTextEntry={!showPassword} autoCapitalize="none" autoComplete="new-password" returnKeyType="done" onSubmitEditing={next} style={styles.passwordInput} />
                  <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={10}>
                    <MaterialCommunityIcons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={24} color={colors.muted} />
                  </Pressable>
                </View>
              </>
            ) : null}

            <Pressable onPress={next} disabled={!canContinue} style={({ pressed }) => [styles.primary, !canContinue && styles.disabled, pressed && styles.pressed]}>
              {busy ? <ActivityIndicator color={colors.background} /> : <Text style={styles.primaryText}>{step === last ? 'Créer mon compte' : 'Continuer'}</Text>}
            </Pressable>
          </View>
        </Animated.View>

        <View style={styles.switchLine}>
          <Text style={styles.switchText}>Déjà inscrit ? </Text>
          <Link href="/auth/login" style={styles.link}>Se connecter</Link>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/* ====================================================================== */
/*  Hibou sauteur : même mécanique que la barre d'onglets                  */
/*  accroupi → impulsion → arc → atterrissage écrasé → petit rebond        */
/* ====================================================================== */
const DOT = 18;
const BALL = 50;
const PEAK = 48; // hauteur max du saut
const CROUCH = 120; // temps d'accroupissement avant de sauter
const FLIGHT_MS = 460; // durée du saut pour une étape
const LANDING_MS = CROUCH + FLIGHT_MS;
const BALL_TOP = PEAK + 6;
const DOT_TOP = BALL_TOP + BALL + 12;
const STEPPER_H = DOT_TOP + DOT + 4;
const SHADOW_W = 30;

function OwlStepper({ step, total, colors, styles }: { step: number; total: number; colors: Palette; styles: Styles }) {
  const [width, setWidth] = useState(0);
  const [landed, setLanded] = useState(step); // étape "validée" une fois le hibou posé
  const previous = useRef(step);

  const span = Math.max(0, width - DOT);
  const centerOf = (i: number) => DOT / 2 + (total === 1 ? 0 : (i * span) / (total - 1));

  const x = useSharedValue(centerOf(step));
  const jumpY = useSharedValue(0);
  const tilt = useSharedValue(0);
  const squash = useSharedValue(1);

  // placement initial / rotation d'écran : pas d'animation
  useEffect(() => { x.value = centerOf(step); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [width]);

  useEffect(() => {
    if (previous.current === step) return;
    const dir = step > previous.current ? 1 : -1;
    const dist = Math.abs(step - previous.current);
    previous.current = step;
    if (!width) { setLanded(step); return; }

    const flight = FLIGHT_MS + (dist - 1) * 120;
    const ease = Easing.inOut(Easing.cubic);

    // horizontal
    x.value = withDelay(CROUCH, withTiming(centerOf(step), { duration: flight, easing: ease }));
    // arc : monte vite, redescend en accélérant
    jumpY.value = withDelay(CROUCH, withSequence(
      withTiming(-PEAK, { duration: flight / 2, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: flight / 2, easing: Easing.in(Easing.quad) }),
    ));
    // inclinaison dans le sens du saut
    tilt.value = withDelay(CROUCH, withSequence(
      withTiming(dir * 20, { duration: flight / 2 }),
      withTiming(0, { duration: flight / 2 }),
    ));
    // accroupi → détente → relâché en l'air → écrasement → rebond
    squash.value = withSequence(
      withTiming(0.78, { duration: CROUCH, easing: Easing.out(Easing.quad) }),
      withTiming(1.12, { duration: 110 }),
      withTiming(1, { duration: flight - 110 }),
      withTiming(0.8, { duration: 70 }),
      withSpring(1, { damping: 5, stiffness: 240 }),
    );

    const timer = setTimeout(() => setLanded(step), CROUCH + flight);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const fillStyle = useAnimatedStyle(() => ({ width: Math.max(0, x.value - DOT / 2) }));

  const ballStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value - BALL / 2 },
      // l'écrasement se fait vers le bas (les pieds restent au sol)
      { translateY: jumpY.value + ((1 - squash.value) * BALL) / 2 },
      { rotate: `${tilt.value}deg` },
      { scaleY: squash.value },
      { scaleX: 1 + (1 - squash.value) * 0.7 },
    ],
  }));

  // l'ombre rétrécit et s'estompe quand le hibou monte
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(jumpY.value, [-PEAK, 0], [0.12, 0.35]),
    transform: [
      { translateX: x.value - SHADOW_W / 2 },
      { scaleX: interpolate(jumpY.value, [-PEAK, 0], [0.45, 1]) },
    ],
  }));

  const xs = Array.from({ length: total }, (_, i) => centerOf(i));

  return (
    <View style={styles.stepper} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.track, { left: DOT / 2, right: DOT / 2 }]} />
      <Reanimated.View style={[styles.trackFill, { left: DOT / 2 }, fillStyle]} />

      {xs.map((cx, i) => (
        <View key={i} style={[styles.dot, { left: cx - DOT / 2 }, i <= landed ? styles.dotOn : styles.dotOff]}>
          {i < landed ? <MaterialCommunityIcons name="check" size={12} color={colors.background} /> : null}
        </View>
      ))}

      <Reanimated.View pointerEvents="none" style={[styles.shadow, shadowStyle]} />

      <Reanimated.View pointerEvents="none" style={[styles.ball, ballStyle]}>
        <View style={styles.ballInner}><OwlHead size={BALL - 16} /></View>
      </Reanimated.View>
    </View>
  );
}

function SoftShadow({ width = 230, height = 32, opacity = 0.4 }: { width?: number; height?: number; opacity?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 100 100" preserveAspectRatio="none">
      <Defs>
        <RadialGradient id="regSoftShadow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#000" stopOpacity={opacity} />
          <Stop offset="0.45" stopColor="#000" stopOpacity={opacity * 0.5} />
          <Stop offset="1" stopColor="#000" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill="url(#regSoftShadow)" />
    </Svg>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 40 },

  back: { flexDirection: 'row', alignItems: 'center', marginLeft: -8 },
  backText: { color: colors.text, fontSize: 16, fontWeight: '700' },

  imageZone: { alignItems: 'center', marginTop: 4 },
  image: { width: 190, height: 190 },
  imageShadow: { marginTop: -18 },

  stepper: { height: STEPPER_H, marginHorizontal: 28, marginTop: 6 },
  track: { position: 'absolute', top: DOT_TOP + DOT / 2 - 2, height: 4, borderRadius: 2, backgroundColor: colors.border },
  trackFill: { position: 'absolute', top: DOT_TOP + DOT / 2 - 2, height: 4, borderRadius: 2, backgroundColor: colors.text },
  dot: { position: 'absolute', top: DOT_TOP, width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: colors.text },
  dotOff: { backgroundColor: colors.panel, borderWidth: 2, borderColor: colors.border },

  shadow: { position: 'absolute', left: 0, top: BALL_TOP + BALL + 3, width: SHADOW_W, height: 6, borderRadius: 3, backgroundColor: '#000' },
  ball: {
    position: 'absolute', left: 0, top: BALL_TOP, width: BALL, height: BALL, borderRadius: BALL / 2,
    backgroundColor: brand.red, alignItems: 'center', justifyContent: 'center',
    shadowColor: brand.red, shadowOpacity: 0.45, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6,
  },
  ballInner: { width: BALL - 8, height: BALL - 8, borderRadius: (BALL - 8) / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },

  title: { color: colors.text, fontSize: 38, lineHeight: 44, fontWeight: '900', letterSpacing: -1.5, textAlign: 'center', marginTop: 8 },
  subtitle: { color: colors.muted, fontSize: 16, lineHeight: 22, textAlign: 'center', marginTop: 8, marginBottom: 20, paddingHorizontal: 10 },

  form: { backgroundColor: colors.panel, borderRadius: 24, borderWidth: 1, borderColor: colors.border, padding: 18 },
  notice: { backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.danger, borderRadius: 14, padding: 12, marginBottom: 14 },
  noticeText: { color: colors.danger, fontSize: 14, fontWeight: '600' },

  label: { color: colors.text, fontSize: 15, fontWeight: '700', marginBottom: 8 },
  input: { height: 56, borderRadius: 20, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 18, color: colors.text, fontSize: 17, fontWeight: '600' },
  passwordRow: { flexDirection: 'row', alignItems: 'center', height: 56, borderRadius: 20, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 18 },
  passwordInput: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '600', paddingVertical: 0 },

  primary: { minHeight: 58, borderRadius: 29, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  primaryText: { color: colors.background, fontSize: 19, fontWeight: '800' },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },

  switchLine: { flexDirection: 'row', justifyContent: 'center', marginTop: 22 },
  switchText: { color: colors.muted, fontSize: 15 },
  link: { color: colors.text, fontSize: 15, fontWeight: '800' },
});
