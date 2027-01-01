import { useContext } from 'react';

import { SessionScreen } from '@/components/session-screen';
import { Button } from '@/components/ui/button';
import { DemoSession } from '@/demo-session';

export default function HomeScreen() {
  const setSignedIn = useContext(DemoSession);

  return (
    <SessionScreen.Root>
      <SessionScreen.Brand />
      <SessionScreen.Title>Home</SessionScreen.Title>
      <SessionScreen.Description>Welcome to Pedeo. You’re using a demo account.</SessionScreen.Description>
      <Button.Root onPress={() => setSignedIn(false)}>
        <Button.Label>Sign out</Button.Label>
      </Button.Root>
    </SessionScreen.Root>
  );
}
