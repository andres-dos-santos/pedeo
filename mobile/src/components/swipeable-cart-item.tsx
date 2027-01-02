import Delete02Icon from '@hugeicons/core-free-icons/Delete02Icon';
import { HugeiconsIcon } from '@hugeicons/react-native';
import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import Swipeable, {
  SwipeDirection,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import { useTheme } from '@/hooks/use-theme';

export function SwipeableCartItem({
  children,
  onRemove,
}: PropsWithChildren<{ onRemove: () => void }>) {
  const colors = useTheme();
  return (
    <Swipeable
      dragOffsetFromLeft={16}
      leftThreshold={72}
      overshootLeft={false}
      overshootRight={false}
      childrenContainerStyle={{ backgroundColor: colors.background }}
      renderLeftActions={() => (
        <View
          aria-hidden
          style={[styles.removeAction, { backgroundColor: colors.brand }]}
        >
          <HugeiconsIcon icon={Delete02Icon} size={20} color={colors.onBrand} />
        </View>
      )}
      onSwipeableOpen={(direction) => {
        if (direction === SwipeDirection.RIGHT) onRemove();
      }}
    >
      <View
        accessible
        accessibilityActions={[{ name: 'remove', label: 'Remover item' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'remove') onRemove();
        }}
      >
        {children}
      </View>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  removeAction: { flex: 1, paddingHorizontal: 20, justifyContent: 'center' },
});
