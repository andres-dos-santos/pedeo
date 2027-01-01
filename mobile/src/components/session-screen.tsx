import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

function Root({ children }: PropsWithChildren) {
  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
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
  page: { flex: 1, backgroundColor: '#FFF9F1' },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  panel: { width: '100%', maxWidth: 420 },
  brand: { fontSize: 32, fontWeight: '900', color: '#B83614', letterSpacing: -1, marginBottom: 36 },
  title: { fontSize: 36, fontWeight: '700', letterSpacing: -1, color: '#271E19' },
  description: { fontSize: 16, lineHeight: 23, color: '#63564D', marginTop: 8, marginBottom: 28 },
});
