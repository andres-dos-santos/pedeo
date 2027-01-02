import { Redirect, useLocalSearchParams } from 'expo-router';

export default function CheckoutStreetNumberScreen() {
  const { streetNumber, restaurantId } = useLocalSearchParams<{
    streetNumber?: string;
    restaurantId?: string;
  }>();
  return (
    <Redirect
      href={{ pathname: '/checkout', params: { streetNumber, restaurantId } }}
    />
  );
}
