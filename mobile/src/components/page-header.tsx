import ArrowLeft02Icon from '@hugeicons/core-free-icons/ArrowLeft02Icon';
import { HugeiconsIcon } from '@hugeicons/react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { HeaderTitle } from '@/components/ui/h2';
import { useTheme } from '@/hooks/use-theme';

type PageHeaderProps = {
  title: string;
  onBack?: () => void;
  backDisabled?: boolean;
  rightAccessory?: ReactNode;
  rightAccessoryWidth?: number;
};

export function PageHeader({
  title,
  onBack,
  backDisabled,
  rightAccessory,
  rightAccessoryWidth = 44,
}: PageHeaderProps) {
  const colors = useTheme();

  return (
    <View
      style={[
        styles.header,
        rightAccessory
          ? { paddingHorizontal: rightAccessoryWidth + 4 }
          : undefined,
      ]}
    >
      {onBack && (
        <Button.Root
          variant="icon"
          accessibilityLabel="Voltar"
          disabled={backDisabled}
          onPress={onBack}
          style={styles.back}
        >
          <HugeiconsIcon
            icon={ArrowLeft02Icon}
            size={18}
            color={colors.brand}
            aria-hidden
          />
        </Button.Root>
      )}
      <HeaderTitle>{title}</HeaderTitle>
      {rightAccessory && <View style={styles.right}>{rightAccessory}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 48 },
  right: { position: 'absolute', right: 0 },
  back: {
    position: 'absolute',
    left: 0,
    justifyContent: 'flex-start',
    width: 44,
    minHeight: 44,
    borderRadius: 22,
    padding: 0,
  },
});
