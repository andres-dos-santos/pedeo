import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { Session } from '@/auth/session';
import { persistSession, restoreSession } from '@/auth/session-storage';

export function useStoredSession() {
  const [session, updateSession] = useState<Session | null>();
  const writes = useRef(Promise.resolve());

  useEffect(() => {
    let active = true;
    restoreSession()
      .catch(() => null)
      .then((restored) => {
        if (active) updateSession(restored);
      });
    return () => {
      active = false;
    };
  }, []);

  const save = useCallback((next: Session | null) => {
    const write = writes.current.then(() => persistSession(next));
    // A failed write must not prevent a later login or logout.
    writes.current = write.catch(() => {});
    return write;
  }, []);

  const setSession = useCallback(
    async (next: Session | null) => {
      await save(next);
      updateSession(next);
    },
    [save],
  );

  useEffect(() => {
    if (!session || session.kind === 'demo') return;
    function expire() {
      updateSession(null);
      // Restore also checks expiry if the device is locked during cleanup.
      void save(null).catch(() => {});
    }
    const timer = setTimeout(
      expire,
      Math.max(0, session.expiresAt - Date.now()),
    );
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() >= session.expiresAt) expire();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [session, save]);

  return { session, setSession };
}
