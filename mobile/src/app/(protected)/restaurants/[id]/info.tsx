import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PageHeader } from '@/components/page-header';
import { SimpleItem } from '@/components/ui/simple-item';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { MaxContentWidth } from '@/constants/theme';
import { useStore } from '@/hooks/use-stores';
import { useTheme } from '@/hooks/use-theme';
import { formatPrice, restaurants } from '@/models/restaurants';

export default function RestaurantInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: store, isPending, error } = useStore(id);
  const menu = restaurants.find((item) => item.id === id);
  const colors = useTheme();
  const bodyStyle = [styles.body, { color: colors.textSecondary }];

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: colors.background }]}>
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <PageHeader
            title={store?.name ?? 'Restaurante'}
            onBack={() =>
              router.canGoBack()
                ? router.back()
                : router.replace({
                    pathname: '/restaurants/[id]',
                    params: { id },
                  })
            }
          />
          {store && menu && <Text style={bodyStyle}>{menu.description}</Text>}
          {!store && (
            <Text style={bodyStyle}>
              {isPending ? 'Carregando loja…' : error?.message}
            </Text>
          )}
        </View>
        {store && (
          <SimpleItem.Section>
            {menu && (
              <SimpleItem
                label="Cardápio"
                value={menu.sections.map((section) => section.title).join(', ')}
              />
            )}
            <SimpleItem
              label="Endereço"
              alignItems="flex-start"
              value={`${store.address.street}, ${store.address.streetNumber} · ${store.address.neighborhood}, ${store.address.city} - ${store.address.state}`}
            />
            <SimpleItem
              label="Taxa de entrega"
              value={
                store.deliveryFeeCents === null
                  ? 'Somente retirada'
                  : formatPrice(store.deliveryFeeCents)
              }
            />
          </SimpleItem.Section>
        )}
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
  intro: { gap: 8 },
  body: {
    fontFamily: font.sans[400],
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
