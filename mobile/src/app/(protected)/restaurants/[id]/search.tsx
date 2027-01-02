import ArrowLeft02Icon from '@hugeicons/core-free-icons/ArrowLeft02Icon';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RestaurantProducts } from '@/components/restaurant-products';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { filterMenuSections, restaurants } from '@/models/restaurants';

export default function RestaurantSearchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RestaurantSearch key={id} id={id} />;
}

function RestaurantSearch({ id }: { id: string }) {
  const restaurant = restaurants.find((item) => item.id === id);
  const colors = useTheme();
  const [query, setQuery] = useState('');
  const input = useRef<ComponentRef<typeof Input.Field>>(null);
  const sections = filterMenuSections(restaurant?.sections ?? [], null, query);

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: colors.background }]}>
      <StatusBar style="auto" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.page}
      >
        <View style={styles.header}>
          <Button.Root
            variant="icon"
            accessibilityLabel="Voltar"
            onPress={() =>
              router.canGoBack()
                ? router.back()
                : router.replace({
                    pathname: '/restaurants/[id]',
                    params: { id },
                  })
            }
            style={styles.back}
          >
            <HugeiconsIcon
              icon={ArrowLeft02Icon}
              size={18}
              color={colors.brand}
              aria-hidden
            />
          </Button.Root>
          {restaurant && (
            <Input.Root
              label={`Buscar no cardápio de ${restaurant.name}`}
              style={[
                styles.search,
                { backgroundColor: colors.backgroundElement },
              ]}
            >
              <Text
                accessible={false}
                onPress={() => input.current?.focus()}
                style={[styles.prefix, { color: colors.text }]}
              >
                em <Text style={styles.name}>{restaurant.name}</Text> encontrar
              </Text>
              <Input.Field
                ref={input}
                autoFocus
                value={query}
                onChangeText={setQuery}
                placeholder="Pesquise"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                clearButtonMode="while-editing"
                style={[styles.field, { backgroundColor: colors.transparent }]}
              />
            </Input.Root>
          )}
        </View>
        <RestaurantProducts
          restaurantId={id}
          sections={sections}
          emptyMessage={restaurant ? undefined : 'Restaurante não encontrado.'}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 4,
  },
  back: { width: 44, minHeight: 44, padding: 0 },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    borderRadius: 28,
    paddingHorizontal: 14,
    gap: 4,
  },
  prefix: { flexShrink: 1, fontFamily: font.sans[400], fontSize: 14 },
  name: { fontFamily: font.sans[600] },
  field: {
    flexGrow: 1,
    flexBasis: 82,
    minHeight: 48,
    padding: 0,
    borderWidth: 0,
    fontSize: 14,
  },
});
