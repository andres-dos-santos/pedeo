import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PageHeader } from '@/components/page-header';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function NotificationsScreen() {
  const colors = useTheme();

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.page, { backgroundColor: colors.background }]}
    >
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={styles.content}>
        <PageHeader title="Notificações" />
        <View style={styles.empty}>
          <Text style={[styles.message, { color: colors.textSecondary }]}>
            Nenhuma notificação por aqui.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    flexGrow: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    padding: 20,
  },
  empty: { flex: 1, justifyContent: 'center' },
  message: { fontFamily: font.sans[400], fontSize: 16, textAlign: 'center' },
});
