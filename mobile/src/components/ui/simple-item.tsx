import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  label: string;
  value?: string;
  loading?: boolean;
  alignItems?: 'center' | 'flex-start';
};

export function SimpleItem({
  label,
  value,
  loading = false,
  alignItems = 'center',
}: Props) {
  const colors = useTheme();
  if (!loading && !value) return null;

  return (
    <View
      style={[
        styles.row,
        { alignItems, backgroundColor: colors.backgroundElement },
      ]}
    >
      <Text style={[styles.label, { color: colors.textSecondary }]}>
        {label}
      </Text>
      {loading ? (
        <Skeleton />
      ) : (
        <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
      )}
    </View>
  );
}

function Section({ children }: PropsWithChildren) {
  return <View style={styles.section}>{children}</View>;
}

SimpleItem.Section = Section;

const styles = StyleSheet.create({
  section: {
    borderRadius: 14,
    overflow: 'hidden',
    gap: StyleSheet.hairlineWidth,
  },
  row: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
  },
  label: { fontFamily: font.sans[400], fontSize: 13 },
  value: {
    fontFamily: font.sans[500],
    fontSize: 14,
    textAlign: 'right',
    flexShrink: 1,
  },
});
