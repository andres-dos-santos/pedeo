import Home01Icon from '@hugeicons/core-free-icons/Home01Icon';
import Notification01Icon from '@hugeicons/core-free-icons/Notification01Icon';
import ShoppingCart02Icon from '@hugeicons/core-free-icons/ShoppingCart02Icon';
import UserIcon from '@hugeicons/core-free-icons/UserIcon';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { Tabs } from 'expo-router/js-tabs';

import { useSession } from '@/auth/session';
import { useCart } from '@/hooks/use-cart';
import { useDeviceRegistration } from '@/hooks/use-device-registration';
import { useTheme } from '@/hooks/use-theme';

const tabs = [
  { name: 'index', title: 'Início', icon: Home01Icon },
  { name: 'cart', title: 'Carrinho', icon: ShoppingCart02Icon },
  { name: 'notifications', title: 'Notificações', icon: Notification01Icon },
  { name: 'profile', title: 'Perfil', icon: UserIcon },
];

export default function TabLayout() {
  const colors = useTheme();
  const { summary, pending } = useCart();
  const restaurantCount = new Set([
    ...summary.groups.map((group) => group.id),
    ...pending.map((order) => order.body.restaurant_id),
  ]).size;
  const { session } = useSession();
  useDeviceRegistration(
    session && session.kind !== 'demo' ? session.accessToken : undefined,
  );

  return (
    <Tabs
      backBehavior="firstRoute"
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarAllowFontScaling: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarIconStyle: { marginVertical: 'auto' },
        tabBarBadgeStyle: {
          backgroundColor: colors.brand,
          color: colors.onBrand,
        },
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.backgroundSelected,
          paddingHorizontal: '12%',
        },
      }}
    >
      {tabs.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarAccessibilityLabel:
              name === 'cart' && restaurantCount > 0
                ? `${title}, ${restaurantCount} ${restaurantCount === 1 ? 'restaurante' : 'restaurantes'}`
                : title,
            tabBarBadge:
              name === 'cart' && restaurantCount > 0
                ? restaurantCount
                : undefined,
            tabBarIcon: ({ color, focused, size }) => (
              <HugeiconsIcon
                icon={icon}
                size={size}
                color={color}
                strokeWidth={focused ? 2 : 1.5}
                aria-hidden
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
