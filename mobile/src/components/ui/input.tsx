import { createContext, useContext, useState, type ComponentProps } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';

type InputDescription = { label: string; error?: string; hint?: string };
const InputContext = createContext<InputDescription | null>(null);

function useInput() {
  const input = useContext(InputContext);
  if (!input) throw new Error('Input parts must be inside Input.Root');
  return input;
}

type RootProps = ComponentProps<typeof View> & InputDescription;

function Root({ label, error, hint, ...props }: RootProps) {
  return (
    <InputContext.Provider value={{ label, error, hint }}>
      <View {...props} />
    </InputContext.Provider>
  );
}

function Label({ style, ...props }: ComponentProps<typeof Text>) {
  const colors = useTheme();
  const { label } = useInput();
  return (
    <Text {...props} style={[styles.label, { color: colors.text }, style]}>
      {label}
    </Text>
  );
}

type FieldProps = ComponentProps<typeof TextInput> & {
  focusedStyle?: ComponentProps<typeof TextInput>['style'];
};

function Field({ style, focusedStyle, onFocus, onBlur, ...props }: FieldProps) {
  const colors = useTheme();
  const { label, error, hint } = useInput();
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      accessibilityLabel={label}
      accessibilityHint={error ?? hint}
      placeholderTextColor={colors.textPlaceholder}
      selectionColor={colors.brand}
      underlineColorAndroid={colors.transparent}
      {...props}
      allowFontScaling={false}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={[
        styles.field,
        {
          backgroundColor: colors.background,
          color: colors.text,
          borderColor: colors.border,
        },
        style,
        focused && { borderColor: colors.brand },
        focused && focusedStyle,
        !!error && { borderColor: colors.error },
      ]}
    />
  );
}

function ErrorMessage({ style, ...props }: ComponentProps<typeof Text>) {
  const colors = useTheme();
  const { error } = useInput();
  if (!error) return null;
  return (
    <Text
      accessibilityRole="alert"
      {...props}
      style={[styles.error, { color: colors.error }, style]}
    >
      {error}
    </Text>
  );
}

function Hint() {
  const colors = useTheme();
  const { hint } = useInput();
  if (!hint) return null;
  return <Text style={[styles.hint, { color: colors.textSecondary }]}>{hint}</Text>;
}

export const Input = { Root, Label, Field, Error: ErrorMessage, Hint };

const styles = StyleSheet.create({
  label: { fontFamily: font.sans[600], fontSize: 15, marginBottom: 8 },
  field: {
    fontFamily: font.sans[400],
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    fontSize: 16,
    minHeight: 54,
  },
  error: { fontFamily: font.sans[400], marginTop: 8 },
  hint: { marginTop: 4, fontFamily: font.sans[400], fontSize: 12, lineHeight: 18 },
});
