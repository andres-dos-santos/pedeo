import type { ComponentProps, ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/use-theme';

type Props = Omit<
  ComponentProps<typeof Button.Root>,
  'children' | 'variant' | 'style'
> & {
  label: string;
  icon?: ReactElement;
};

export function InlineButton({ label, icon, ...props }: Props) {
  const colors = useTheme();
  return (
    <Button.Root
      accessibilityLabel={label}
      {...props}
      variant="link"
      style={styles.root}
    >
      {icon}
      <Button.Label style={[styles.label, { color: colors.link }]}>
        {label}
      </Button.Label>
    </Button.Root>
  );
}

const styles = StyleSheet.create({
  root: {
    alignSelf: 'center',
    maxWidth: '100%',
    minWidth: 44,
    minHeight: 44,
    padding: 4,
    gap: 6,
  },
  label: { fontSize: 14 },
});
