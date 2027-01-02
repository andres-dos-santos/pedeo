import MinusSignIcon from '@hugeicons/core-free-icons/MinusSignIcon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomModal } from '@/components/ui/bottom-modal';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  name: string;
  description: string;
  initialQuantity: number;
  onDismiss: (quantity: number) => void;
};

export function ProductQuantityModal({
  name,
  description,
  initialQuantity,
  onDismiss,
}: Props) {
  const colors = useTheme();
  const [quantity, setQuantity] = useState(initialQuantity);

  return (
    <BottomModal.Root>
      <BottomModal.Content
        autoPresent
        backdropAccessibilityHint="Fecha o painel e confirma a quantidade selecionada."
        onDismiss={() => onDismiss(quantity)}
      >
        {(dismiss) => (
          <>
            <View style={styles.header}>
              <View style={styles.titleRow}>
                <Button.Root
                  variant="icon"
                  accessibilityLabel="Confirmar quantidade no carrinho"
                  onPress={dismiss}
                  style={[styles.control, styles.confirm]}
                >
                  <HugeiconsIcon
                    icon={PlusSignIcon}
                    size={18}
                    color={colors.brand}
                    aria-hidden
                  />
                </Button.Root>
                <BottomModal.Title>{name}</BottomModal.Title>
              </View>
              <Text
                style={[styles.description, { color: colors.textSecondary }]}
              >
                {description}
              </Text>
            </View>
            <View style={styles.row}>
              <Text style={[styles.label, { color: colors.text }]}>
                Quantidade
              </Text>
              <View
                style={[
                  styles.stepper,
                  { backgroundColor: colors.backgroundElement },
                ]}
              >
                <Button.Root
                  variant="icon"
                  style={styles.control}
                  accessibilityLabel="Diminuir quantidade"
                  disabled={quantity <= 1}
                  onPress={() =>
                    setQuantity((current) => Math.max(1, current - 1))
                  }
                >
                  <HugeiconsIcon
                    icon={MinusSignIcon}
                    size={18}
                    color={colors.brand}
                    aria-hidden
                  />
                </Button.Root>
                <Text
                  accessibilityLiveRegion="polite"
                  style={[styles.count, { color: colors.text }]}
                >
                  {quantity}
                </Text>
                <Button.Root
                  variant="icon"
                  style={styles.control}
                  accessibilityLabel="Aumentar quantidade"
                  onPress={() => setQuantity((current) => current + 1)}
                >
                  <HugeiconsIcon
                    icon={PlusSignIcon}
                    size={18}
                    color={colors.brand}
                    aria-hidden
                  />
                </Button.Root>
              </View>
            </View>
          </>
        )}
      </BottomModal.Content>
    </BottomModal.Root>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4 },
  titleRow: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 48,
  },
  confirm: { position: 'absolute', left: 0 },
  description: {
    marginHorizontal: 48,
    fontFamily: font.sans[400],
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  label: { fontFamily: font.sans[500], fontSize: 14 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 12 },
  control: { width: 44, minHeight: 44, padding: 0 },
  count: {
    minWidth: 24,
    fontFamily: font.sans[500],
    fontSize: 16,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
