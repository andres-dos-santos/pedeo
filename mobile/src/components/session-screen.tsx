import type { PropsWithChildren, ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type StyleProp,
  StyleSheet,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';

type RootProps = PropsWithChildren<{
  header?: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
}>;

function Root({ children, header, style, contentContainerStyle }: RootProps) {
  const colors = useTheme();
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }, style]}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, contentContainerStyle]}>
          {header}
          <View style={styles.panel}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Brand({ style }: { style?: StyleProp<TextStyle> }) {
  const colors = useTheme();
  return <Text style={[styles.brand, { color: colors.brand }, style]}>pedeo.</Text>;
}

function Title({ children }: PropsWithChildren) {
  const colors = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
      {children}
    </Text>
  );
}

function Description({ children }: PropsWithChildren) {
  const colors = useTheme();
  return (
    <Text style={[styles.description, { color: colors.textSecondary }]}>
      {children}
    </Text>
  );
}

export const SessionScreen = { Root, Brand, Title, Description };

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  panel: { width: '100%', maxWidth: 420 },
  brand: {
    fontFamily: font.title[800],
    fontSize: 32,
    letterSpacing: -1,
    marginBottom: 36,
  },
  title: { fontFamily: font.title[700], fontSize: 36, letterSpacing: -1 },
  description: {
    fontFamily: font.sans[400],
    fontSize: 16,
    lineHeight: 23,
    marginTop: 8,
    marginBottom: 28,
  },
});
