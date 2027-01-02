import type { ComponentProps } from 'react';
import { Image, Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';

type Variant = 'primary' | 'outline' | 'link' | 'icon';
type RootProps = ComponentProps<typeof Pressable> & { variant?: Variant };

function Root({ variant = 'primary', style, disabled, ...props }: RootProps) {
  const colors = useTheme();
  const variants = {
    primary: { backgroundColor: colors.brand },
    outline: {
      backgroundColor: colors.secondaryButton,
      borderWidth: 1,
      borderColor: colors.border,
    },
    link: { backgroundColor: colors.transparent },
    icon: { backgroundColor: colors.transparent },
  };
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      disabled={disabled}
      style={(state) => [
        styles.root,
        variants[variant],
        state.pressed && styles.pressed,
        disabled && styles.disabled,
        typeof style === 'function' ? style(state) : style,
      ]}
    />
  );
}

function Label({ style, ...props }: ComponentProps<typeof Text>) {
  const colors = useTheme();
  return (
    <Text {...props} style={[styles.label, { color: colors.onBrand }, style]} />
  );
}

function Icon({ style, ...props }: ComponentProps<typeof Image>) {
  return <Image accessible={false} {...props} style={[styles.icon, style]} />;
}

export const Button = { Root, Label, Icon };

const styles = StyleSheet.create({
  root: {
    minHeight: 54, padding: 14, borderRadius: 9999, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 12,
  },
  icon: { width: 20, height: 20, resizeMode: 'contain' },
  label: { fontFamily: font.sans[500], fontSize: 16, flexShrink: 1, textAlign: 'center' },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
