import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSession } from '@/auth/session';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function ProfileScreen() {
  const { session, setSession } = useSession();
  const colors = useTheme();
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
  if (!session) return null;

  const name = session.kind === 'demo' ? null : session.user.name?.trim();
  const displayName = name || session.user.email.split('@')[0];
  const photoUrl = session.kind === 'google' ? session.user.photoUrl : null;

  async function signOut() {
    try {
      await setSession(null);
    } catch {
      Alert.alert('Não foi possível sair', 'Tente novamente.');
    }
  }

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.page, { backgroundColor: colors.background }]}
    >
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.account}>
          <View
            style={[
              styles.avatar,
              { backgroundColor: colors.backgroundSelected },
            ]}
          >
            {photoUrl && photoUrl !== failedPhotoUrl ? (
              <Image
                source={{ uri: photoUrl }}
                accessible={false}
                style={styles.photo}
                onError={() => setFailedPhotoUrl(photoUrl)}
              />
            ) : (
              <Text aria-hidden style={[styles.name, { color: colors.text }]}>
                {displayName.charAt(0).toUpperCase()}
              </Text>
            )}
          </View>
          <Text style={[styles.name, { color: colors.text }]}>
            {displayName}
          </Text>
        </View>
        <Button.Root testID="sign-out" onPress={signOut}>
          <Button.Label>Sair</Button.Label>
        </Button.Root>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    padding: 20,
    gap: 24,
  },
  account: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { width: '100%', height: '100%' },
  name: { flexShrink: 1, fontFamily: font.sans[600], fontSize: 16 },
});
