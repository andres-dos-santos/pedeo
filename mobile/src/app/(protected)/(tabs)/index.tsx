import { Link, router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { InlineButton } from '@/components/ui/inline-button';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { MaxContentWidth } from '@/constants/theme';
import { useStores } from '@/hooks/use-stores';
import { useTheme } from '@/hooks/use-theme';

export default function HomeScreen() {
  const colors = useTheme();
  const stores = useStores();
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener(
        'hardwareBackPress',
        () => true,
      );
      return () => back.remove();
    }, []),
  );
  const cardColor = { backgroundColor: colors.backgroundElement };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.page, { backgroundColor: colors.background }]}
    >
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Informar endereço do pedido"
          onPress={() => router.navigate('/checkout')}
          style={[styles.largeCard, cardColor]}
        />
        <View style={styles.cardRow}>
          {[1, 2, 3].map((slot) => (
            <View key={slot} style={[styles.smallCard, cardColor]} />
          ))}
        </View>
        <View
          style={[
            styles.restaurants,
            { borderTopColor: colors.backgroundSelected },
          ]}
        >
          {stores.isPending && (
            <Text style={{ color: colors.textSecondary }}>
              Carregando lojas…
            </Text>
          )}
          {stores.isError && (
            <View>
              <Text style={{ color: colors.textSecondary }}>
                Não foi possível carregar as lojas.
              </Text>
              <InlineButton
                label="Tentar novamente"
                onPress={() => stores.refetch()}
              />
            </View>
          )}
          {stores.isSuccess && stores.data.length === 0 && (
            <Text style={{ color: colors.textSecondary }}>
              Nenhuma loja cadastrada.
            </Text>
          )}
          {stores.data?.map(({ id, name, address }) => (
            <Link
              key={id}
              href={{ pathname: '/restaurants/[id]', params: { id } }}
              asChild
            >
              <TouchableOpacity
                testID={`restaurant-${id}`}
                accessibilityRole="link"
                activeOpacity={0.7}
                style={styles.restaurant}
              >
                <View aria-hidden style={[styles.thumbnail, cardColor]} />
                <View style={styles.details}>
                  <Text style={[styles.name, { color: colors.text }]}>
                    {name}
                  </Text>
                  <Text
                    style={[
                      styles.description,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {address.neighborhood} · {address.city}
                  </Text>
                </View>
              </TouchableOpacity>
            </Link>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: 20,
  },
  largeCard: { width: '100%', aspectRatio: 16 / 10, borderRadius: 18 },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 12,
  },
  smallCard: { flex: 1, aspectRatio: 1, borderRadius: 14 },
  restaurants: { marginTop: 24, borderTopWidth: 1, paddingTop: 20, gap: 18 },
  restaurant: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  thumbnail: { width: 76, height: 76, borderRadius: 12 },
  details: { flex: 1, gap: 4 },
  name: { fontFamily: font.sans[600], fontSize: 14 },
  description: { fontFamily: font.sans[400], fontSize: 12, lineHeight: 17 },
});
