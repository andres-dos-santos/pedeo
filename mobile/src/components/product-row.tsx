import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatPrice, type Product } from '@/models/restaurants';

type Props = {
  product: Product;
  quantity?: number;
  variant?: 'menu' | 'cart';
};

export function ProductRow({
  product,
  quantity = 0,
  variant = 'menu',
}: Props) {
  const colors = useTheme();
  const unitPrice = formatPrice(product.priceCents);
  const inCart = variant === 'cart';
  const nameStyle = [styles.name, { color: colors.text }];
  const quantityPrefix = quantity > 0 && (
    <Text style={nameStyle}>
      {quantity}
      <Text style={{ color: colors.brand }}>×</Text>{' '}
    </Text>
  );
  return (
    <View
      style={[styles.divider, { borderBottomColor: colors.backgroundSelected }]}
    >
      <View style={styles.row}>
        <View style={styles.details}>
          <Text style={nameStyle}>
            {!inCart && quantityPrefix}
            {product.name}
          </Text>
          <Text style={[styles.description, { color: colors.textSecondary }]}>
            {inCart && quantityPrefix}
            {inCart ? unitPrice : product.description}
          </Text>
        </View>
        <Text style={[styles.price, { color: colors.text }]}>
          {inCart ? formatPrice(quantity * product.priceCents) : unitPrice}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  divider: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 16,
    paddingVertical: 16,
  },
  details: { flex: 1, gap: 4 },
  name: { fontFamily: font.sans[500], fontSize: 13 },
  description: { fontFamily: font.sans[300], fontSize: 12, lineHeight: 17 },
  price: {
    fontFamily: font.sans[500],
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
