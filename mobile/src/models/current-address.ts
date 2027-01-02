import {
  type AddressDetails,
  formatPostalCode,
  lookupPostalCode,
} from '@/models/postal-code';

export async function locateDeliveryAddress(): Promise<AddressDetails | null> {
  // Load on first use so a device without the native module can fall back to CEP.
  const Location = require('expo-location') as typeof import('expo-location');
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted || !(await Location.hasServicesEnabledAsync())) return null;

  async function lookup() {
    const { coords } = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
      mayShowUserSettingsDialog: false,
    });
    const places = await Location.reverseGeocodeAsync(coords);
    const place = places.find(
      (item) =>
        (!item.isoCountryCode || item.isoCountryCode.toUpperCase() === 'BR') &&
        /^\d{5}-?\d{3}$/.test(item.postalCode?.trim() ?? ''),
    );
    if (!place?.postalCode) return null;
    const postalCode = formatPostalCode(place.postalCode);
    let street = place.street?.trim();
    let neighborhood = place.district?.trim();
    let city = place.city?.trim();
    const region = place.region?.trim().toUpperCase() ?? '';
    let state = /^[A-Z]{2}$/.test(region) ? region : undefined;
    if (!street || !neighborhood || !city || !state) {
      const postal = await lookupPostalCode(postalCode);
      street ||= postal?.street;
      neighborhood ||= postal?.neighborhood;
      city ||= postal?.city;
      state ||= postal?.state;
    }
    if (!street || !neighborhood || !city || !state) return null;
    return { street, neighborhood, city, state, postalCode };
  }

  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lookup(),
      new Promise<null>((resolve) => {
        timeout = setTimeout(() => resolve(null), 20_000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
