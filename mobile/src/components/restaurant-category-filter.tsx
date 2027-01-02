import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  categories: string[];
  selected: string | null;
  onChange: (category: string | null) => void;
};

export function RestaurantCategoryFilter({
  categories,
  selected,
  onChange,
}: Props) {
  const colors = useTheme();
  const chipStyle = [
    styles.chip,
    { borderColor: colors.brand, backgroundColor: colors.transparent },
  ];

  return (
    <View style={styles.row}>
      <Button.Root
        accessibilityLabel="Limpar filtro de categoria"
        disabled={selected === null}
        onPress={() => onChange(null)}
        style={[chipStyle, styles.clear]}
      >
        <HugeiconsIcon
          icon={Cancel01Icon}
          size={16}
          color={colors.brand}
          aria-hidden
        />
      </Button.Root>
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categories}
      >
        {categories.map((category) => {
          const active = selected === category;
          return (
            <Button.Root
              key={category}
              accessibilityLabel={category}
              accessibilityState={{ selected: active }}
              onPress={() => onChange(active ? null : category)}
              style={[chipStyle, active && { backgroundColor: colors.brand }]}
            >
              <Button.Label
                style={[styles.label, !active && { color: colors.brand }]}
              >
                {category}
              </Button.Label>
            </Button.Root>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categories: { gap: 8 },
  chip: {
    borderWidth: 1,
    minHeight: 32,
    paddingVertical: 4,
    paddingHorizontal: 16,
  },
  clear: { width: 32, paddingHorizontal: 0 },
  label: { fontFamily: font.sans[600], fontSize: 12 },
});
