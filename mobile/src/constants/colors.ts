// Tailwind's neutral and red scales, with the exact Pedeo brand color.
const neutral = {
  white: '#ffffff',
  50: '#fafafa',
  100: '#f5f5f5',
  200: '#e5e5e5',
  300: '#d4d4d4',
  400: '#a3a3a3',
  500: '#737373',
  600: '#525252',
  800: '#262626',
  900: '#171717',
  950: '#0a0a0a',
  black: '#000000',
} as const;

const shared = {
  brand: '#dc2626',
  success: '#15803d',
  onBrand: neutral.white,
  backdrop: neutral.black,
  mediaOverlay: 'rgba(0, 0, 0, 0.65)',
  onMedia: neutral.white,
  mediaInputBackground: '#1e1e1e',
  mediaInputText: neutral[100],
  mediaInputPlaceholder: '#adadad',
  transparent: 'transparent',
} as const;

const light = {
  ...shared,
  background: neutral.white,
  backgroundElement: neutral[100],
  backgroundSelected: neutral[200],
  shimmerHighlight: neutral[50],
  secondaryButton: neutral[900],
  text: neutral[950],
  textSecondary: neutral[600],
  textPlaceholder: neutral[600],
  textPlaceholderLarge: '#909090',
  border: neutral[500],
  link: neutral.black,
  error: '#991b1b',
} as const;

const dark = {
  ...shared,
  background: neutral[950],
  backgroundElement: neutral[900],
  backgroundSelected: neutral[800],
  shimmerHighlight: neutral[600],
  secondaryButton: neutral[800],
  text: neutral[50],
  textSecondary: neutral[300],
  textPlaceholder: neutral[400],
  textPlaceholderLarge: neutral[400],
  border: neutral[500],
  link: neutral[50],
  error: '#fca5a5',
} as const satisfies Record<keyof typeof light, string>;

export const Colors = { light, dark } as const;
export type ThemeColor = keyof typeof light;
