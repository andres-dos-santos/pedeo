import {
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';

type ToastAction = { label: string; onPress: () => void };
type Notice = { message: string; action?: ToastAction };
export type ToastHandle = {
  show: (message: string, action?: ToastAction) => void;
};

const enter = FadeInUp.duration(220);
const exit = FadeOutUp.duration(160);

export function Toast({ ref }: { ref: Ref<ToastHandle> }) {
  const colors = useTheme();
  const { top } = useSafeAreaInsets();
  const [notice, setNotice] = useState<Notice | null>(null);
  const activeAction = useRef<ToastAction | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useImperativeHandle(
    ref,
    () => ({
      show(message, action) {
        clearTimeout(timer.current);
        activeAction.current = action;
        setNotice({ message, action });
        timer.current = setTimeout(
          () => {
            activeAction.current = undefined;
            setNotice(null);
          },
          action ? 6000 : 4000,
        );
      },
    }),
    [],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!notice) return null;
  const { message, action } = notice;
  return (
    <Animated.View
      entering={enter}
      exiting={exit}
      pointerEvents={action ? 'box-none' : 'none'}
      style={[
        styles.toast,
        { top: top + 8, backgroundColor: colors.backgroundSelected },
      ]}
    >
      <Text
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.text, { color: colors.text }]}
      >
        {message}
      </Text>
      {action && (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            if (activeAction.current !== action) return;
            activeAction.current = undefined;
            clearTimeout(timer.current);
            setNotice(null);
            action.onPress();
          }}
        >
          <Text style={[styles.text, styles.action, { color: colors.text }]}>
            {action.label}
          </Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '90%',
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 18,
  },
  text: { fontFamily: font.sans[500], fontSize: 12, textAlign: 'center' },
  action: { fontFamily: font.sans[600], textDecorationLine: 'underline' },
});
