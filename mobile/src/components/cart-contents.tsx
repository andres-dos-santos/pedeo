import MinusSignIcon from '@hugeicons/core-free-icons/MinusSignIcon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import ShoppingCart02Icon from '@hugeicons/core-free-icons/ShoppingCart02Icon';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PageHeader } from '@/components/page-header';
import { ProductRow } from '@/components/product-row';
import { SwipeableCartItem } from '@/components/swipeable-cart-item';
import { Button } from '@/components/ui/button';
import { SectionTitle } from '@/components/ui/h2';
import { Text } from '@/components/ui/text';
import { Toast, type ToastHandle } from '@/components/ui/toast';
import { font } from '@/constants/font';
import { MaxContentWidth } from '@/constants/theme';
import type { CartGroup, SetCartQuantity } from '@/hooks/use-cart';
import { useTheme } from '@/hooks/use-theme';
import { formatPrice } from '@/models/restaurants';

type Props = {
  title: string;
  groups: CartGroup[];
  onBack?: () => void;
  onRequestRemove?: (group: CartGroup) => void;
  onChangeQuantity?: SetCartQuantity;
  onConfirm?: () => void;
  confirmLabel?: string;
  showEmpty?: boolean;
  children?: ReactNode;
};

export function CartContents({
  title,
  groups,
  onBack,
  onRequestRemove,
  onChangeQuantity,
  onConfirm,
  confirmLabel = 'Confirmar pedido',
  showEmpty = true,
  children,
}: Props) {
  const colors = useTheme();
  const toast = useRef<ToastHandle>(null);
  const dividerStyle = [
    styles.divider,
    { backgroundColor: colors.backgroundSelected },
  ];
  const subtotalCents = groups.reduce(
    (sum, group) => sum + group.subtotalCents,
    0,
  );
  const deliveryFeeCents = groups.reduce(
    (sum, group) => sum + group.deliveryFeeCents,
    0,
  );

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <StatusBar style="auto" />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.column}>
            <PageHeader title={title} onBack={onBack} />
            {children}
          </View>
          {groups.length === 0 && showEmpty ? (
            <View style={[styles.column, styles.empty]}>
              <HugeiconsIcon
                icon={ShoppingCart02Icon}
                size={32}
                color={colors.brand}
                aria-hidden
              />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Seu carrinho está vazio.
              </Text>
            </View>
          ) : (
            groups.map((group) => (
              <View key={group.id} style={styles.order}>
                <View style={[styles.column, styles.groupHeader]}>
                  <SectionTitle style={styles.groupName}>
                    {group.name}
                  </SectionTitle>
                  {onRequestRemove && (
                    <Button.Root
                      variant="icon"
                      accessibilityLabel={`Remover pedido de ${group.name}`}
                      onPress={() => onRequestRemove(group)}
                      style={styles.removeButton}
                    >
                      <HugeiconsIcon
                        icon={MinusSignIcon}
                        size={16}
                        color={colors.brand}
                        aria-hidden
                      />
                    </Button.Root>
                  )}
                </View>
                {group.items.map(({ product, quantity }) => {
                  const row = (
                    <ProductRow
                      key={product.id}
                      variant="cart"
                      product={product}
                      quantity={quantity}
                    />
                  );
                  if (!onChangeQuantity) return row;
                  return (
                    <SwipeableCartItem
                      key={product.id}
                      onRemove={() => {
                        onChangeQuantity(group.id, product.id, 0);
                        toast.current?.show('Item removido', {
                          label: 'Desfazer',
                          onPress: () =>
                            onChangeQuantity(
                              group.id,
                              product.id,
                              (current) => current + quantity,
                            ),
                        });
                      }}
                    >
                      {row}
                    </SwipeableCartItem>
                  );
                })}
              </View>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
      {groups.length > 0 && (
        <SafeAreaView
          edges={onBack ? ['bottom'] : []}
          style={[styles.footer, { borderTopColor: colors.backgroundSelected }]}
        >
          <View style={styles.summary}>
            <SummaryRow label="Subtotal" cents={subtotalCents} />
            <SummaryRow label="Frete" cents={deliveryFeeCents} />
            <View style={styles.dividerRow} aria-hidden>
              <View style={dividerStyle} />
              <HugeiconsIcon
                icon={PlusSignIcon}
                size={12}
                color={colors.textSecondary}
              />
              <View style={dividerStyle} />
            </View>
            <SummaryRow
              label="Total"
              cents={subtotalCents + deliveryFeeCents}
              valueFontSize={14}
            />
            {onConfirm && (
              <SafeAreaView edges={['left', 'right']}>
                <View style={styles.column}>
                  <Button.Root onPress={onConfirm} style={styles.confirmButton}>
                    <Button.Label>{confirmLabel}</Button.Label>
                  </Button.Root>
                </View>
              </SafeAreaView>
            )}
          </View>
        </SafeAreaView>
      )}
      {onChangeQuantity && <Toast ref={toast} />}
    </View>
  );
}

function SummaryRow({
  label,
  cents,
  valueFontSize = 12,
}: {
  label: string;
  cents: number;
  valueFontSize?: number;
}) {
  const colors = useTheme();
  return (
    <SafeAreaView edges={['left', 'right']}>
      <View style={[styles.column, styles.summaryRow]}>
        <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
          {label}
        </Text>
        <Text
          style={[
            styles.summaryValue,
            { color: colors.text, fontSize: valueFontSize },
          ]}
        >
          {formatPrice(cents)}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  column: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: 20,
  },
  content: { flexGrow: 1, paddingVertical: 20 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyText: { fontFamily: font.sans[400], fontSize: 16, textAlign: 'center' },
  order: { marginTop: 24 },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  groupName: { flexShrink: 1 },
  removeButton: {
    width: 44,
    minHeight: 44,
    padding: 0,
    justifyContent: 'flex-end',
  },
  footer: { borderTopWidth: StyleSheet.hairlineWidth },
  summary: { paddingVertical: 16, gap: 8 },
  confirmButton: { alignSelf: 'center', marginTop: 16, width: '90%' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  divider: { flex: 1, height: StyleSheet.hairlineWidth },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryLabel: { fontFamily: font.sans[400], fontSize: 12 },
  summaryValue: {
    fontFamily: font.sans[500],
    fontVariant: ['tabular-nums'],
  },
});
