import type { ComponentProps } from 'react';
import { Text as NativeText } from 'react-native';

export function Text(props: ComponentProps<typeof NativeText>) {
  return <NativeText {...props} allowFontScaling={false} />;
}
