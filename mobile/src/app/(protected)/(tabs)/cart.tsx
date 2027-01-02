import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CartContents } from '@/components/cart-contents';
import { BottomModal } from '@/components/ui/bottom-modal';
import { Button } from '@/components/ui/button';
import { SectionTitle } from '@/components/ui/h2';
import { InlineButton } from '@/components/ui/inline-button';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { type CartGroup, useCart } from '@/hooks/use-cart';
import { useTheme } from '@/hooks/use-theme';
import { formatPrice } from '@/models/restaurants';

export default function GlobalCartScreen() {
  const { summary, removeRestaurant, setQuantity, pending, attempts, retry } =
    useCart();
  const [pendingGroup, setPendingGroup] = useState<CartGroup | null>(null);
  const colors = useTheme();
  return (
    <>
      <CartContents
        title="Carrinho"
        groups={summary.groups}
        onChangeQuantity={setQuantity}
        onRequestRemove={setPendingGroup}
        onConfirm={() => router.navigate('/checkout')}
        showEmpty={pending.length === 0}
      >
        {pending.map((order) => {
          const attempt = attempts[order.key];
          const total = order.body.items.reduce(
            (sum, item) => sum + item.quantity * item.unit_price_cents,
            order.body.delivery.fee_cents,
          );
          return (
            <View key={order.key} style={styles.pending}>
              <SectionTitle>
                {order.restaurantName} · {formatPrice(total)}
              </SectionTitle>
              <Text style={{ color: colors.text }}>
                {order.body.items
                  .map((item) => `${item.quantity} × ${item.name}`)
                  .join(', ')}
              </Text>
              <Text
                accessibilityLiveRegion="polite"
                style={{ color: colors.textSecondary }}
              >
                {attempt === 'sending'
                  ? 'Enviando pedido…'
                  : `Pedido salvo para envio. ${attempt?.message ?? ''}`.trim()}
              </Text>
              {attempt !== 'sending' && (
                <InlineButton
                  label="Tentar enviar novamente"
                  onPress={() => retry(order)}
                />
              )}
            </View>
          );
        })}
      </CartContents>
      {pendingGroup && (
        <BottomModal.Root>
          <BottomModal.Content
            autoPresent
            onDismiss={() => setPendingGroup(null)}
          >
            {(dismiss) => (
              <>
                <BottomModal.Title>Remover pedido?</BottomModal.Title>
                <Text style={[styles.message, { color: colors.textSecondary }]}>
                  Todos os itens do restaurante {pendingGroup.name} serão
                  removidos do carrinho.
                </Text>
                <View style={styles.actions}>
                  <Button.Root
                    variant="outline"
                    style={[
                      styles.action,
                      { backgroundColor: colors.transparent },
                    ]}
                    onPress={dismiss}
                  >
                    <Button.Label style={{ color: colors.link }}>
                      Cancelar
                    </Button.Label>
                  </Button.Root>
                  <Button.Root
                    style={styles.action}
                    onPress={() => {
                      removeRestaurant(pendingGroup.id);
                      dismiss();
                    }}
                  >
                    <Button.Label>Remover pedido</Button.Label>
                  </Button.Root>
                </View>
              </>
            )}
          </BottomModal.Content>
        </BottomModal.Root>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  pending: { marginTop: 20, gap: 6 },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1, paddingHorizontal: 8 },
  message: {
    fontFamily: font.sans[400],
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
