import MinusSignIcon from '@hugeicons/core-free-icons/MinusSignIcon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Swipeable, {
  type SwipeableMethods,
  SwipeDirection,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import { ProductRow } from '@/components/product-row';
import { useTheme } from '@/hooks/use-theme';
import type { Product } from '@/models/restaurants';

type Props = {
  product: Product;
  quantity?: number;
  onPress: () => void;
  onChangeQuantity: (delta: 1 | -1) => void;
};

export function MenuProductRow({
  product,
  quantity = 0,
  onPress,
  onChangeQuantity,
}: Props) {
  const colors = useTheme();
  const swipeable = useRef<SwipeableMethods>(null);
  const add = { name: 'add', label: 'Adicionar uma unidade' };
  const remove = { name: 'remove', label: 'Remover uma unidade' };

  function renderAction(icon: typeof PlusSignIcon, backgroundColor: string) {
    return (
      <View aria-hidden style={[styles.action, { backgroundColor }]}>
        <HugeiconsIcon icon={icon} size={20} color={colors.onBrand} />
      </View>
    );
  }

  return (
    <Swipeable
      ref={swipeable}
      dragOffsetFromLeft={16}
      dragOffsetFromRight={-16}
      leftThreshold={48}
      rightThreshold={48}
      overshootLeft={false}
      overshootRight={false}
      childrenContainerStyle={{ backgroundColor: colors.background }}
      renderLeftActions={() => renderAction(PlusSignIcon, colors.success)}
      renderRightActions={
        quantity > 0
          ? () => renderAction(MinusSignIcon, colors.brand)
          : undefined
      }
      onSwipeableWillOpen={(direction) => {
        swipeable.current?.close();
        onChangeQuantity(direction === SwipeDirection.RIGHT ? 1 : -1);
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Selecionar quantidade"
        accessibilityActions={quantity > 0 ? [add, remove] : [add]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'add') onChangeQuantity(1);
          if (nativeEvent.actionName === 'remove') onChangeQuantity(-1);
        }}
        onPress={onPress}
        style={({ pressed }) =>
          pressed && { backgroundColor: colors.backgroundElement }
        }
      >
        <ProductRow product={product} quantity={quantity} />
      </Pressable>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  action: { width: 72, justifyContent: 'center', alignItems: 'center' },
});
