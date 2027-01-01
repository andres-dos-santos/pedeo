import { DMSans_100Thin } from '@expo-google-fonts/dm-sans/100Thin';
import { DMSans_200ExtraLight } from '@expo-google-fonts/dm-sans/200ExtraLight';
import { DMSans_300Light } from '@expo-google-fonts/dm-sans/300Light';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { DMSans_800ExtraBold } from '@expo-google-fonts/dm-sans/800ExtraBold';
import { DMSans_900Black } from '@expo-google-fonts/dm-sans/900Black';
import { PlusJakartaSans_200ExtraLight } from '@expo-google-fonts/plus-jakarta-sans/200ExtraLight';
import { PlusJakartaSans_300Light } from '@expo-google-fonts/plus-jakarta-sans/300Light';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';

export const font = {
  sans: {
    100: 'DMSans_100Thin',
    200: 'DMSans_200ExtraLight',
    300: 'DMSans_300Light',
    400: 'DMSans_400Regular',
    500: 'DMSans_500Medium',
    600: 'DMSans_600SemiBold',
    700: 'DMSans_700Bold',
    800: 'DMSans_800ExtraBold',
    900: 'DMSans_900Black',
  },
  title: {
    200: 'PlusJakartaSans_200ExtraLight',
    300: 'PlusJakartaSans_300Light',
    400: 'PlusJakartaSans_400Regular',
    500: 'PlusJakartaSans_500Medium',
    600: 'PlusJakartaSans_600SemiBold',
    700: 'PlusJakartaSans_700Bold',
    800: 'PlusJakartaSans_800ExtraBold',
  },
} as const;

export const fontAssets = {
  [font.sans[100]]: DMSans_100Thin,
  [font.sans[200]]: DMSans_200ExtraLight,
  [font.sans[300]]: DMSans_300Light,
  [font.sans[400]]: DMSans_400Regular,
  [font.sans[500]]: DMSans_500Medium,
  [font.sans[600]]: DMSans_600SemiBold,
  [font.sans[700]]: DMSans_700Bold,
  [font.sans[800]]: DMSans_800ExtraBold,
  [font.sans[900]]: DMSans_900Black,
  [font.title[200]]: PlusJakartaSans_200ExtraLight,
  [font.title[300]]: PlusJakartaSans_300Light,
  [font.title[400]]: PlusJakartaSans_400Regular,
  [font.title[500]]: PlusJakartaSans_500Medium,
  [font.title[600]]: PlusJakartaSans_600SemiBold,
  [font.title[700]]: PlusJakartaSans_700Bold,
  [font.title[800]]: PlusJakartaSans_800ExtraBold,
};
