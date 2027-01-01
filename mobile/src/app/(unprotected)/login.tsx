import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { signInWithGoogle } from '@/auth/google-sign-in';
import { useSession } from '@/auth/session';
import { GoogleSignInError } from '@/auth/users-api';
import { SessionScreen } from '@/components/session-screen';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { font } from '@/constants/font';
import { loginEmailSchema } from '@/schemas/login';

export default function LoginScreen() {
  const player = useVideoPlayer(require('@/assets/images/login-background.mp4'), (player) => {
    player.muted = true;
    player.loop = true;
    player.keepScreenOnWhilePlaying = false;
  });
  const { setSession } = useSession();
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [googlePending, setGooglePending] = useState(false);
  const googleRequest = useRef(false);
  const result = loginEmailSchema.safeParse(email);

  useEffect(() => {
    player.play();
  }, [player]);

  function continueWithEmail() {
    if (googleRequest.current) return;
    setTouched(true);
    setFeedback(result.success ? 'Email sign-in is currently unavailable.' : null);
  }

  async function continueWithGoogle() {
    if (googleRequest.current) return;
    googleRequest.current = true;
    setGooglePending(true);
    setFeedback(null);

    try {
      const session = await signInWithGoogle();
      if (session) setSession({ kind: 'google', ...session });
    } catch (error) {
      setFeedback(
        error instanceof GoogleSignInError ? error.message : 'Could not sign in with Google. Try again.',
      );
    } finally {
      googleRequest.current = false;
      setGooglePending(false);
    }
  }

  return (
    <View style={styles.page}>
      <VideoView
        player={player}
        style={styles.video}
        contentFit="cover"
        nativeControls={false}
        pointerEvents="none"
        accessible={false}
        playsInline
      />
      <SessionScreen.Root style={styles.foreground} contentContainerStyle={styles.content}>
        <StatusBar style="light" />
        <SessionScreen.Brand />

        <Button.Root variant="outline" disabled={googlePending} onPress={continueWithGoogle}>
          <Button.Icon source={require('@/assets/images/google-g.png')} />
          <Button.Label>{googlePending ? 'Signing in…' : 'Continue with Google'}</Button.Label>
        </Button.Root>

        <Input.Root
          style={styles.email}
          label="Email address"
          error={touched ? result.error?.issues[0]?.message : undefined}>
          <Input.Field
            value={email}
            onBlur={() => setTouched(true)}
            onChangeText={(value) => {
              setEmail(value);
              setFeedback(null);
            }}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            returnKeyType="go"
            onSubmitEditing={continueWithEmail}
          />
          <Input.Error style={styles.error} />
        </Input.Root>

        <Button.Root style={styles.emailSubmit} disabled={googlePending} onPress={continueWithEmail}>
          <Button.Label>Continue with email</Button.Label>
        </Button.Root>

        {feedback && (
          <Text accessibilityRole="alert" style={styles.notice}>
            {feedback}
          </Text>
        )}
      </SessionScreen.Root>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#000000' },
  video: { position: 'absolute', width: '100%', height: '100%' },
  foreground: { backgroundColor: 'rgba(0, 0, 0, 0.18)' },
  content: { justifyContent: 'flex-end' },
  email: { marginTop: 12 },
  emailSubmit: { marginTop: 12, borderWidth: 1, borderColor: '#928880' },
  error: { color: '#FFA39B' },
  notice: { fontFamily: font.sans[400], color: '#DADADA', textAlign: 'center', marginTop: 16, lineHeight: 21 },
});
