import { useSession } from '@/auth/session';
import { SessionScreen } from '@/components/session-screen';
import { Button } from '@/components/ui/button';

export default function HomeScreen() {
  const { session, setSession } = useSession();
  const greeting = session?.kind === 'google'
    ? `Welcome to Pedeo, ${session.user.name || session.user.email}.`
    : 'Welcome to Pedeo. You’re using a demo account.';

  return (
    <SessionScreen.Root>
      <SessionScreen.Brand />
      <SessionScreen.Title>Home</SessionScreen.Title>
      <SessionScreen.Description>{greeting}</SessionScreen.Description>
      <Button.Root onPress={() => setSession(null)}>
        <Button.Label>Sign out</Button.Label>
      </Button.Root>
    </SessionScreen.Root>
  );
}
