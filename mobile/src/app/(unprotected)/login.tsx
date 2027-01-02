import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { type EmailChallenge, useEmailChallenge } from '@/auth/email-challenge';
import { signInWithGoogle } from '@/auth/google-sign-in';
import { useSession } from '@/auth/session';
import { SessionScreen } from '@/components/session-screen';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';
import { AuthError, usersModel } from '@/models/users';
import { loginEmailSchema } from '@/schemas/login';

const sendButtonEntrance = FadeIn.duration(160);
const defaultEmail = 'andres.dosantosbritoamaral@gmail.com';

export default function LoginScreen() {
  const colors = useTheme();
  const mediaText = { color: colors.onMedia };
  const player = useVideoPlayer(
    require('@/assets/images/login-background.mp4'),
    (player) => {
      player.muted = true;
      player.loop = true;
      player.keepScreenOnWhilePlaying = false;
    },
  );
  const { setSession } = useSession();
  const { setChallenge } = useEmailChallenge();
  const [email, setEmail] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [touched, setTouched] = useState(false);
  const [emailRejected, setEmailRejected] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, setPending] = useState<'google' | 'email' | null>(null);
  const inFlight = useRef(false);
  const result = loginEmailSchema.safeParse(email);
  const showSendButton = emailFocused && email.length > 0;

  useEffect(() => {
    player.play();
  }, [player]);

  function openVerification(challenge: EmailChallenge) {
    Keyboard.dismiss();
    setChallenge(challenge);
  }

  async function continueWithEmail() {
    if (inFlight.current) return;
    setTouched(true);
    setFeedback(null);
    if (!result.success) return;

    inFlight.current = true;
    setPending('email');
    try {
      const { challengeId } = await usersModel.requestEmailCode(result.data);
      openVerification({ challengeId, email: result.data });
    } catch (error) {
      if (error instanceof AuthError && error.status === 400) {
        setEmailRejected(true);
        return;
      }
      setFeedback(
        error instanceof AuthError
          ? error.message
          : 'Não foi possível entrar por e-mail.',
      );
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  async function continueWithGoogle() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending('google');
    setFeedback(null);

    try {
      const session = await signInWithGoogle();
      if (session) await setSession({ kind: 'google', ...session });
    } catch (error) {
      setFeedback(
        error instanceof AuthError
          ? error.message
          : 'Não foi possível entrar com o Google. Tente novamente.',
      );
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  return (
    <View style={[styles.page, { backgroundColor: colors.backdrop }]}>
      <VideoView
        player={player}
        style={styles.video}
        contentFit="cover"
        nativeControls={false}
        pointerEvents="none"
        accessible={false}
        playsInline
      />
      <SessionScreen.Root
        style={{ backgroundColor: colors.mediaOverlay }}
        contentContainerStyle={styles.content}
        header={<SessionScreen.Brand style={mediaText} />}
      >
        <StatusBar style="light" />

        {!emailFocused && (
          <>
            <Button.Root
              variant="outline"
              disabled={!!pending}
              onPress={continueWithGoogle}
            >
              <Button.Icon source={require('@/assets/images/google-g.png')} />
              <Button.Label style={styles.controlText}>
                {pending === 'google' ? 'Entrando…' : 'Continuar com o Google'}
              </Button.Label>
            </Button.Root>
            <Text style={[styles.caption, styles.separator, mediaText]}>ou</Text>
          </>
        )}

        <Input.Root
          label="E-mail"
          error={
            (touched && !result.success) || emailRejected
              ? 'E-mail inválido.'
              : undefined
          }
        >
          <View style={styles.emailRow}>
            <Input.Field
              testID="login-email"
              style={[
                styles.emailField,
                {
                  backgroundColor: colors.mediaInputBackground,
                  borderColor: colors.transparent,
                  color: colors.mediaInputText,
                },
                showSendButton && styles.emailWithAction,
                styles.controlText,
              ]}
              focusedStyle={{ borderColor: colors.onMedia }}
              value={email}
              editable={!pending}
              onFocus={() => {
                setEmailFocused(true);
                setEmail((current) => current || defaultEmail);
              }}
              onBlur={() => {
                setEmailFocused(false);
                setTouched(true);
              }}
              onChangeText={(value) => {
                setEmail(value);
                setEmailRejected(false);
                setFeedback(null);
              }}
              placeholder="Digite seu e-mail"
              placeholderTextColor={colors.mediaInputPlaceholder}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              returnKeyType="go"
              onSubmitEditing={continueWithEmail}
            />
            {showSendButton && (
              <Animated.View
                entering={sendButtonEntrance}
                style={styles.sendButtonPosition}
              >
                <Button.Root
                  testID="request-code"
                  style={styles.sendButton}
                  accessibilityLabel="Enviar código por e-mail"
                  accessibilityState={{
                    busy: pending === 'email',
                    disabled: !!pending,
                  }}
                  disabled={!!pending}
                  onPointerDown={
                    Platform.OS === 'web'
                      ? (event) => event.preventDefault()
                      : undefined
                  }
                  onPress={continueWithEmail}
                >
                  {pending === 'email' ? (
                    <ActivityIndicator size="small" color={colors.onBrand} />
                  ) : (
                    <SymbolView
                      name={{
                        ios: 'arrow.right',
                        android: 'arrow_forward',
                        web: 'arrow_forward',
                      }}
                      size={22}
                      tintColor={colors.onBrand}
                    />
                  )}
                </Button.Root>
              </Animated.View>
            )}
          </View>
        </Input.Root>

        <Text style={[styles.caption, styles.terms, mediaText]}>
          Ao continuar, você aceita os{' '}
          <Text style={styles.termsTitle}>termos &amp; condições</Text>.
        </Text>

        {feedback && (
          <Text accessibilityRole="alert" style={[styles.notice, mediaText]}>
            {feedback}
          </Text>
        )}
      </SessionScreen.Root>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  video: { position: 'absolute', width: '100%', height: '100%' },
  content: { justifyContent: 'space-between' },
  controlText: { fontFamily: font.sans[500], fontSize: 14 },
  separator: { marginVertical: 12 },
  emailField: {
    textAlign: 'center',
  },
  emailRow: { justifyContent: 'center' },
  emailWithAction: { paddingRight: 54 },
  sendButtonPosition: { position: 'absolute', right: 5 },
  sendButton: {
    width: 44,
    height: 44,
    minHeight: 44,
    padding: 0,
    borderWidth: 0,
    borderRadius: 9,
  },
  caption: {
    fontFamily: font.sans[400],
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  terms: { marginTop: 12 },
  termsTitle: { textDecorationLine: 'underline' },
  notice: {
    fontFamily: font.sans[400],
    textAlign: 'center',
    marginTop: 16,
    lineHeight: 21,
  },
});
