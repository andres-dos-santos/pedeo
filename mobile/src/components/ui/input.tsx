import { createContext, useContext, useState, type ComponentProps } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { font } from '@/constants/font';

const InputContext = createContext<{ label: string; error?: string } | null>(null);

function useInput() {
  const input = useContext(InputContext);
  if (!input) throw new Error('Input parts must be inside Input.Root');
  return input;
}

type RootProps = ComponentProps<typeof View> & { label: string; error?: string };

function Root({ label, error, ...props }: RootProps) {
  return (
    <InputContext.Provider value={{ label, error }}>
      <View {...props} />
    </InputContext.Provider>
  );
}

function Label({ style, ...props }: ComponentProps<typeof Text>) {
  const { label } = useInput();
  return <Text {...props} style={[styles.label, style]}>{label}</Text>;
}

function Field({ style, onFocus, onBlur, ...props }: ComponentProps<typeof TextInput>) {
  const { label, error } = useInput();
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      accessibilityLabel={label}
      accessibilityHint={error}
      placeholderTextColor="#81766E"
      {...props}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={[styles.field, focused && styles.focus, !!error && styles.invalid, style]}
    />
  );
}

function ErrorMessage({ style, ...props }: ComponentProps<typeof Text>) {
  const { error } = useInput();
  if (!error) return null;
  return <Text accessibilityRole="alert" {...props} style={[styles.error, style]}>{error}</Text>;
}

export const Input = { Root, Label, Field, Error: ErrorMessage };

const styles = StyleSheet.create({
  label: { fontFamily: font.sans[600], color: '#271E19', fontSize: 15, marginBottom: 8 },
  field: {
    fontFamily: font.sans[400],
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#928880',
    color: '#271E19',
    fontSize: 16,
    minHeight: 54,
  },
  focus: { borderColor: '#B83614' },
  invalid: { borderColor: '#A41616' },
  error: { fontFamily: font.sans[400], color: '#A41616', marginTop: 8 },
});
