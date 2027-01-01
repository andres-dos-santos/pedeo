import { createContext } from 'react';

export const DemoSession = createContext<(signedIn: boolean) => void>(() => {
  throw new Error('Missing DemoSession provider');
});
