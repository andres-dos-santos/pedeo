import { router, useLocalSearchParams } from 'expo-router';

import { CartContents } from '@/components/cart-contents';
import { useCart } from '@/hooks/use-cart';

export default function RestaurantCartScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { summary, setQuantity } = useCart();

  return (
    <CartContents
      title="Carrinho do restaurante"
      groups={summary.groups.filter((group) => group.id === id)}
      onChangeQuantity={setQuantity}
      onConfirm={() =>
        router.navigate({ pathname: '/checkout', params: { restaurantId: id } })
      }
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: '/restaurants/[id]', params: { id } })
      }
    />
  );
}
