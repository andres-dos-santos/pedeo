import { useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';

import { MenuProductRow } from '@/components/menu-product-row';
import { ProductQuantityModal } from '@/components/product-quantity-modal';
import { SectionTitle } from '@/components/ui/h2';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { MaxContentWidth } from '@/constants/theme';
import { useCart } from '@/hooks/use-cart';
import { useTheme } from '@/hooks/use-theme';
import type { Product, restaurants } from '@/models/restaurants';

type Props = {
  restaurantId: string;
  sections: (typeof restaurants)[number]['sections'];
  emptyMessage?: string;
};

export function RestaurantProducts({
  restaurantId,
  sections,
  emptyMessage = 'Nenhum produto encontrado.',
}: Props) {
  const colors = useTheme();
  const { carts, setQuantity } = useCart();
  const quantities = carts[restaurantId] ?? {};
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  return (
    <>
      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {sections.length === 0 && (
          <Text
            style={[
              styles.column,
              styles.empty,
              { color: colors.textSecondary },
            ]}
          >
            {emptyMessage}
          </Text>
        )}
        {sections.map((section) => (
          <View key={section.title}>
            <SectionTitle style={styles.column}>{section.title}</SectionTitle>
            {section.products.map((product) => (
              <MenuProductRow
                key={product.id}
                product={product}
                quantity={quantities[product.id]}
                onChangeQuantity={(delta) =>
                  setQuantity(restaurantId, product.id, (current) =>
                    Math.max(0, current + delta),
                  )
                }
                onPress={() => {
                  Keyboard.dismiss();
                  setSelectedProduct(product);
                }}
              />
            ))}
          </View>
        ))}
      </ScrollView>
      {selectedProduct && (
        <ProductQuantityModal
          key={selectedProduct.id}
          name={selectedProduct.name}
          description={selectedProduct.description}
          initialQuantity={quantities[selectedProduct.id] ?? 1}
          onDismiss={(quantity) => {
            setQuantity(restaurantId, selectedProduct.id, quantity);
            setSelectedProduct(null);
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingVertical: 20, gap: 20 },
  column: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: 20,
  },
  empty: { fontFamily: font.sans[400], fontSize: 12, lineHeight: 17 },
});
