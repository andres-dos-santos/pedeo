import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SessionScreen } from '@/components/session-screen';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DemoSession } from '@/demo-session';
import { loginEmailSchema } from '@/schemas/login';

export default function LoginScreen() {
  const setSignedIn = useContext(DemoSession);
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [feedback, setFeedback] = useState<'email' | 'google' | null>(null);
  const result = loginEmailSchema.safeParse(email);

  function continueWithEmail() {
    setTouched(true);
    setFeedback(result.success ? 'email' : null);
  }

  return (
    <SessionScreen.Root>
      <SessionScreen.Brand />
      <SessionScreen.Title>Sign in</SessionScreen.Title>
      <SessionScreen.Description>Continue with Google or your email address.</SessionScreen.Description>

      <Button.Root variant="outline" onPress={() => setFeedback('google')}>
        <Button.Icon source={require('@/assets/images/google-g.png')} />
        <Button.Label>Continue with Google</Button.Label>
      </Button.Root>

      <View style={styles.divider}>
        <View style={styles.line} />
        <Text style={styles.or}>or</Text>
        <View style={styles.line} />
      </View>

      <Input.Root
        label="Email address"
        error={touched ? result.error?.issues[0]?.message : undefined}>
        <Input.Label />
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
        <Input.Error />
      </Input.Root>

      <Button.Root style={styles.submit} onPress={continueWithEmail}>
        <Button.Label>Continue with email</Button.Label>
      </Button.Root>
      {(feedback === 'email' || feedback === 'google') && (
        <Text accessibilityRole="alert" style={styles.notice}>
          {feedback === 'email' ? 'Email' : 'Google'} sign-in isn’t connected yet. Try the demo below.
        </Text>
      )}
      <Button.Root variant="link" style={styles.demo} onPress={() => setSignedIn(true)}>
        <Button.Label>Explore the demo</Button.Label>
      </Button.Root>
    </SessionScreen.Root>
  );
}

const styles = StyleSheet.create({
  divider: { flexDirection: 'row', alignItems: 'center', gap: 16, marginVertical: 22 },
  line: { flex: 1, height: 1, backgroundColor: '#DED4CA' },
  or: { color: '#63564D' },
  submit: { marginTop: 16 },
  notice: { color: '#63564D', textAlign: 'center', marginTop: 16, lineHeight: 21 },
  demo: { marginTop: 10 },
});
