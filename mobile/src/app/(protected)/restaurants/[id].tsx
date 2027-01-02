import MoreHorizontalIcon from '@hugeicons/core-free-icons/MoreHorizontalIcon';
import Search01Icon from '@hugeicons/core-free-icons/Search01Icon';
import ShoppingCart02Icon from '@hugeicons/core-free-icons/ShoppingCart02Icon';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PageHeader } from '@/components/page-header';
import { RestaurantCategoryFilter } from '@/components/restaurant-category-filter';
import { RestaurantProducts } from '@/components/restaurant-products';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { MaxContentWidth } from '@/constants/theme';
import { useCart } from '@/hooks/use-cart';
import { useStore } from '@/hooks/use-stores';
import { useTheme } from '@/hooks/use-theme';
import { filterMenuSections, restaurants } from '@/models/restaurants';

const headerButtonWidth = 44;

export default function RestaurantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RestaurantMenu key={id} id={id} />;
}

function RestaurantMenu({ id }: { id: string }) {
  const { data: store, isPending, error } = useStore(id);
  const menu = restaurants.find((item) => item.id === id);
  const colors = useTheme();
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const sections = (store && menu?.sections) ?? [];
  const visibleSections = filterMenuSections(sections, selectedCategory, '');
  const { summary } = useCart();
  const productCount =
    summary.groups.find((group) => group.id === id)?.items.length ?? 0;

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: colors.background }]}>
      <StatusBar style="auto" />
      <View style={[styles.column, styles.header]}>
        <PageHeader
          title={store?.name ?? 'Restaurante'}
          rightAccessoryWidth={2 * headerButtonWidth}
          rightAccessory={
            store && (
              <View style={styles.headerActions}>
                <Link
                  href={{
                    pathname: '/restaurants/[id]/cart',
                    params: { id },
                  }}
                  asChild
                >
                  <Button.Root
                    variant="icon"
                    accessibilityRole="link"
                    accessibilityLabel={`Carrinho, ${productCount} ${productCount === 1 ? 'produto' : 'produtos'}`}
                    style={styles.headerButton}
                  >
                    <HugeiconsIcon
                      icon={ShoppingCart02Icon}
                      size={20}
                      color={colors.brand}
                      aria-hidden
                    />
                    {productCount > 0 && (
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: colors.brand },
                        ]}
                      >
                        <Text
                          style={[styles.badgeText, { color: colors.onBrand }]}
                        >
                          {productCount}
                        </Text>
                      </View>
                    )}
                  </Button.Root>
                </Link>
                <Link
                  href={{
                    pathname: '/restaurants/[id]/info',
                    params: { id },
                  }}
                  asChild
                >
                  <Button.Root
                    variant="icon"
                    accessibilityRole="link"
                    accessibilityLabel="Informações do restaurante"
                    style={styles.headerButton}
                  >
                    <HugeiconsIcon
                      icon={MoreHorizontalIcon}
                      size={20}
                      color={colors.brand}
                      aria-hidden
                    />
                  </Button.Root>
                </Link>
              </View>
            )
          }
          onBack={() =>
            router.canGoBack() ? router.back() : router.replace('/')
          }
        />
        {sections.length > 0 && (
          <RestaurantCategoryFilter
            categories={sections.map((section) => section.title)}
            selected={selectedCategory}
            onChange={setSelectedCategory}
          />
        )}
      </View>
      <RestaurantProducts
        restaurantId={id}
        sections={visibleSections}
        emptyMessage={
          isPending
            ? 'Carregando loja…'
            : (error?.message ?? 'Nenhum produto disponível.')
        }
      />
      {sections.length > 0 && (
        <Link
          href={{ pathname: '/restaurants/[id]/search', params: { id } }}
          asChild
        >
          <Button.Root
            variant="icon"
            accessibilityRole="link"
            accessibilityLabel="Pesquisar no cardápio"
            style={StyleSheet.flatten([
              styles.searchButton,
              { backgroundColor: colors.backgroundElement },
            ])}
          >
            <HugeiconsIcon
              icon={Search01Icon}
              size={20}
              color={colors.textSecondary}
              aria-hidden
            />
            <Text style={[styles.searchLabel, { color: colors.textSecondary }]}>
              Pesquise
            </Text>
          </Button.Root>
        </Link>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: { paddingTop: 20, gap: 16 },
  headerActions: { flexDirection: 'row' },
  headerButton: { width: headerButtonWidth, minHeight: 44, padding: 0 },
  badge: {
    position: 'absolute',
    top: 3,
    right: 1,
    minWidth: 16,
    minHeight: 16,
    paddingHorizontal: 4,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: font.sans[700],
    fontSize: 10,
    lineHeight: 14,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  column: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: 20,
  },
  searchButton: {
    alignSelf: 'center',
    width: '50%',
    minHeight: 56,
    marginVertical: 8,
    gap: 10,
  },
  searchLabel: { fontFamily: font.sans[400], fontSize: 14 },
});
