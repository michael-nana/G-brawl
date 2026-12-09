import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Screen } from '@/components/ui';
import { useSession } from '@/src/session/session';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import { brandFor, type BrandColors } from '@/src/theme';
import { useAppTheme } from '@/src/theme-context';
// ───────────── IMAGE : modifie le chemin ici ─────────────
const LOGIN_IMAGE = require('../../assets/imgs/connexion.webp'); // la photo / mascotte en haut de la page
// ─────────────────────────────────────────────────────────

export default function LoginScreen() {
  const { signIn } = useSession();
  const { mode } = useAppTheme();
  const c = brandFor(mode);
  const styles = makeStyles(c);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canSubmit = Boolean(email.trim() && password) && !busy;

  const submit = async () => {
    setError(''); setBusy(true);
    try { await signIn(email.trim(), password); router.replace('/(tabs)'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Connexion impossible.'); }
    finally { setBusy(false); }
  };

  return (
    <Screen contentStyle={styles.content}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Marque */}
        <View style={styles.brand}>
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>G</Text></View>
          <View>
            <Text style={styles.brandTitle}>G-BRAWL</Text>
            <Text style={styles.brandSub}>Arène de mots</Text>
          </View>
        </View>

        {/* Zone photo / mascotte */}
        <View style={styles.imageZone}>
          <Image source={LOGIN_IMAGE} style={styles.image} resizeMode="contain" />
          <View style={styles.imageShadow}><SoftShadow /></View>
        </View>

        {/* Titre */}
        <Text style={styles.title}>Entre dans l’arène.</Text>
        <Text style={styles.subtitle}>Connecte-toi pour retrouver tes parties et défier un joueur.</Text>

        {/* Formulaire */}
        <View style={styles.form}>
          {error ? <View style={styles.notice}><Text style={styles.noticeText}>{error}</Text></View> : null}

          <Text style={styles.label}>Adresse e-mail</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="toi@exemple.com"
            placeholderTextColor={c.muted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            style={styles.input}
          />

          <Text style={[styles.label, { marginTop: 16 }]}>Mot de passe</Text>
          <View style={styles.passwordRow}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Ton mot de passe"
              placeholderTextColor={c.muted}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="password"
              style={styles.passwordInput}
            />
            <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={10}>
              <MaterialCommunityIcons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={24} color={c.muted} />
            </Pressable>
          </View>

          <Pressable onPress={() => void submit()} disabled={!canSubmit} style={({ pressed }) => [styles.primary, !canSubmit && styles.disabled, pressed && styles.pressed]}>
            {busy ? <ActivityIndicator color={c.bg} /> : <Text style={styles.primaryText}>Se connecter</Text>}
          </Pressable>
        </View>

        <View style={styles.switchLine}>
          <Text style={styles.switchText}>Pas encore de compte ? </Text>
          <Link href="/auth/register" style={styles.link}>Créer un compte</Link>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function SoftShadow({ width = 230, height = 32, opacity = 0.4 }: { width?: number; height?: number; opacity?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 100 100" preserveAspectRatio="none">
      <Defs>
        <RadialGradient id="softShadow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#000" stopOpacity={opacity} />
          <Stop offset="0.45" stopColor="#000" stopOpacity={opacity * 0.5} />
          <Stop offset="1" stopColor="#000" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill="url(#softShadow)" />
    </Svg>
  );
}

const makeStyles = (c: BrandColors) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 40, backgroundColor: c.bg },

  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandMark: { width: 44, height: 44, borderRadius: 14, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  brandMarkText: { color: c.bg, fontWeight: '900', fontSize: 24 },
  brandTitle: { color: c.ink, fontWeight: '900', letterSpacing: 1.5, fontSize: 17 },
  brandSub: { color: c.muted, fontSize: 13, marginTop: 1 },

  imageZone: { alignItems: 'center', marginTop: 12 },
  image: { width: 230, height: 220 },
  imageShadow: { marginTop: -35 },

  title: { color: c.ink, fontSize: 44, lineHeight: 50, fontWeight: '900', letterSpacing: -2, textAlign: 'center', marginTop: 22 },
  subtitle: { color: c.muted, fontSize: 17, lineHeight: 24, textAlign: 'center', marginTop: 8, marginBottom: 22, paddingHorizontal: 10 },

  form: { backgroundColor: c.panel, borderRadius: 24, borderWidth: 1, borderColor: c.border, padding: 18 },
  notice: { backgroundColor: c.soft, borderRadius: 14, padding: 12, marginBottom: 14 },
  noticeText: { color: c.red, fontSize: 14, fontWeight: '600' },
  label: { color: c.ink, fontSize: 15, fontWeight: '700', marginBottom: 8 },
  input: { height: 56, borderRadius: 20, backgroundColor: c.bg, borderWidth: 1, borderColor: c.border, paddingHorizontal: 18, color: c.ink, fontSize: 17, fontWeight: '600' },
  passwordRow: { flexDirection: 'row', alignItems: 'center', height: 56, borderRadius: 20, backgroundColor: c.bg, borderWidth: 1, borderColor: c.border, paddingHorizontal: 18 },
  passwordInput: { flex: 1, color: c.ink, fontSize: 17, fontWeight: '600', paddingVertical: 0 },

  primary: { minHeight: 58, borderRadius: 29, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginTop: 22 },
  primaryText: { color: c.bg, fontSize: 19, fontWeight: '800' },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },

  switchLine: { flexDirection: 'row', justifyContent: 'center', marginTop: 22 },
  switchText: { color: c.muted, fontSize: 15 },
  link: { color: c.ink, fontSize: 15, fontWeight: '800' },
});
