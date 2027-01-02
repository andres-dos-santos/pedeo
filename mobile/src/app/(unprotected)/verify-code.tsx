import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  StyleSheet,
  View,
} from 'react-native';

import { useEmailChallenge } from '@/auth/email-challenge';
import { useSession } from '@/auth/session';
import { SessionScreen } from '@/components/session-screen';
import { InlineButton } from '@/components/ui/inline-button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { Toast, type ToastHandle } from '@/components/ui/toast';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';
import { AuthError, usersModel } from '@/models/users';

export default function VerifyCodeScreen() {
  const colors = useTheme();
  const { challenge, setChallenge } = useEmailChallenge();
  const { setSession } = useSession();
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const toast = useRef<ToastHandle>(null);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => back.remove();
  }, []);

  useEffect(() => {
    if (challenge?.challengeId) toast.current?.show('Código solicitado.');
  }, [challenge]);

  async function changeCode(value: string) {
    if (!challenge || inFlight.current) return;
    const digits = value.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    setFeedback(null);
    if (digits.length < 6) return;
    inFlight.current = true;
    setPending(true);
    try {
      if (challenge.challengeId === null) {
        if (__DEV__)
          await setSession({ kind: 'demo', user: { email: challenge.email } });
        return;
      }
      const session = await usersModel.verifyEmailCode(
        challenge.challengeId,
        digits,
      );
      await setSession({ kind: 'email', ...session });
    } catch (error) {
      setCode('');
      setFeedback(
        error instanceof AuthError
          ? error.message
          : 'Não foi possível entrar por e-mail.',
      );
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  async function resendCode() {
    if (!challenge?.challengeId || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFeedback(null);
    try {
      const { challengeId } = await usersModel.requestEmailCode(
        challenge.email,
      );
      setChallenge({ challengeId, email: challenge.email });
      setCode('');
    } catch (error) {
      setFeedback(
        error instanceof AuthError
          ? error.message
          : 'Não foi possível reenviar o código.',
      );
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  if (!challenge) return null;

  const isMock = challenge.challengeId === null;
  const [localPart, domain] = challenge.email.split('@');
  const maskedEmail = `${localPart.length > 1 ? localPart[0] : ''}•••@${domain}`;

  return (
    <View style={styles.page}>
      <StatusBar style="auto" />
      <SessionScreen.Root
        contentContainerStyle={styles.content}
        header={<SessionScreen.Brand />}
      >
        <Text style={[styles.instructions, { color: colors.text }]}>
          {isMock ? 'Digite um código de ' : 'Digite o código de '}
          <Text style={styles.bold}>seis dígitos</Text>
          {isMock ? ' para testar a verificação de ' : ' enviado para '}
          {maskedEmail}.
        </Text>
        <Input.Root label="Código de acesso">
          <Input.Field
            testID="login-code"
            style={[
              styles.field,
              styles.controlText,
              { backgroundColor: colors.backgroundElement, borderColor: colors.transparent },
            ]}
            value={code}
            onChangeText={changeCode}
            editable={!pending}
            autoFocus
            autoComplete="one-time-code"
            keyboardType="number-pad"
            placeholder="Código de acesso"
          />
        </Input.Root>
        {pending && (
          <ActivityIndicator
            accessibilityLabel="Aguarde"
            color={colors.brand}
            style={styles.progress}
          />
        )}
        {feedback && (
          <Text
            accessibilityRole="alert"
            style={[styles.feedback, { color: colors.error }]}
          >
            {feedback}
          </Text>
        )}
        {challenge.challengeId && (
          <InlineButton
            testID="resend-code"
            label="Reenviar código"
            disabled={pending}
            onPress={resendCode}
          />
        )}
      </SessionScreen.Root>
      <Toast ref={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { justifyContent: 'flex-start' },
  instructions: {
    fontFamily: font.sans[400],
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 12,
  },
  bold: { fontFamily: font.sans[700] },
  field: {
    textAlign: 'center',
  },
  controlText: { fontFamily: font.sans[500], fontSize: 14 },
  progress: { marginTop: 12 },
  feedback: {
    fontFamily: font.sans[400],
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 16,
  },
});
