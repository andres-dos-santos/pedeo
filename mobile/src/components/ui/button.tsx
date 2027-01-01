import { createContext, useContext, type ComponentProps } from 'react';
import { Image, Pressable, StyleSheet, Text } from 'react-native';

import { font } from '@/constants/font';

type Variant = 'primary' | 'outline' | 'link';
type RootProps = ComponentProps<typeof Pressable> & { variant?: Variant };

const VariantContext = createContext<Variant>('primary');

function Root({ variant = 'primary', style, disabled, ...props }: RootProps) {
  return (
    <VariantContext.Provider value={variant}>
      <Pressable
        accessibilityRole="button"
        {...props}
        disabled={disabled}
        style={(state) => [
          styles.root,
          styles[variant],
          state.pressed && styles.pressed,
          disabled && styles.disabled,
          typeof style === 'function' ? style(state) : style,
        ]}
      />
    </VariantContext.Provider>
  );
}

function Label({ style, ...props }: ComponentProps<typeof Text>) {
  const variant = useContext(VariantContext);
  return <Text {...props} style={[styles.label, { color: colors[variant] }, style]} />;
}

function Icon({ style, ...props }: ComponentProps<typeof Image>) {
  return <Image accessible={false} {...props} style={[styles.icon, style]} />;
}

export const Button = { Root, Label, Icon };

const colors = { primary: '#FFFFFF', outline: '#241E1B', link: '#A93112' };
const styles = StyleSheet.create({
  root: {
    minHeight: 54, padding: 14, borderRadius: 9999, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 12,
  },
  primary: { backgroundColor: '#000000' },
  outline: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#928880' },
  link: { backgroundColor: 'transparent' },
  icon: { width: 20, height: 20, resizeMode: 'contain' },
  label: { fontFamily: font.sans[600], fontSize: 16, flexShrink: 1, textAlign: 'center' },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
