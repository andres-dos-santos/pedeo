import { StyleSheet, type TextProps } from 'react-native';

import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';

export function H2({ style, ...props }: TextProps) {
  const colors = useTheme();

  return (
    <Text
      {...props}
      accessibilityRole="header"
      aria-level={2}
      style={[styles.heading, { color: colors.text }, style]}
    />
  );
}

export function HeaderTitle({ style, ...props }: TextProps) {
  return <H2 {...props} style={[styles.headerTitle, style]} />;
}

export function SectionTitle({ style, ...props }: TextProps) {
  const colors = useTheme();
  return (
    <H2
      {...props}
      style={[styles.sectionTitle, { color: colors.textSecondary }, style]}
    />
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: font.title[700], fontSize: 22 },
  headerTitle: { fontSize: 14, textAlign: 'center' },
  sectionTitle: {
    fontSize: 10,
    textTransform: 'uppercase',
    marginVertical: 12,
  },
});
