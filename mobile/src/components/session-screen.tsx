import type { PropsWithChildren } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { font } from '@/constants/font';

type RootProps = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
}>;

function Root({ children, style, contentContainerStyle }: RootProps) {
  return (
    <SafeAreaView style={[styles.fill, styles.page, style]}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, contentContainerStyle]}>
          <View style={styles.panel}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Brand() {
  return <Text style={styles.brand}>pedeo.</Text>;
}

function Title({ children }: PropsWithChildren) {
  return <Text accessibilityRole="header" style={styles.title}>{children}</Text>;
}

function Description({ children }: PropsWithChildren) {
  return <Text style={styles.description}>{children}</Text>;
}

export const SessionScreen = { Root, Brand, Title, Description };

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { backgroundColor: '#FFF9F1' },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  panel: { width: '100%', maxWidth: 420 },
  brand: {
    fontFamily: font.title[800],
    fontSize: 32,
    color: '#B83614',
    letterSpacing: -1,
    marginBottom: 36,
  },
  title: { fontFamily: font.title[700], fontSize: 36, letterSpacing: -1, color: '#271E19' },
  description: {
    fontFamily: font.sans[400],
    fontSize: 16,
    lineHeight: 23,
    color: '#63564D',
    marginTop: 8,
    marginBottom: 28,
  },
});
