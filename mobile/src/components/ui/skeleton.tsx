import { useEffect } from 'react';
import { StyleSheet, type StyleProp, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  type CSSAnimationKeyframes,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/hooks/use-theme';

const sweep = {
  from: { transform: [{ translateX: '-100%' }] },
  to: { transform: [{ translateX: '100%' }] },
} satisfies CSSAnimationKeyframes;

export function Shimmer({ style }: { style: StyleProp<ViewStyle> }) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();

  return (
    <View
      aria-hidden
      style={[
        styles.shimmer,
        { backgroundColor: colors.backgroundSelected },
        style,
      ]}
    >
      {!reduceMotion && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundImage: `linear-gradient(90deg, ${colors.backgroundSelected}, ${colors.shimmerHighlight}, ${colors.backgroundSelected})`,
              animationName: sweep,
              animationDuration: 1400,
              animationTimingFunction: 'linear',
              animationIterationCount: 'infinite',
            },
          ]}
        />
      )}
    </View>
  );
}

export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const colors = useTheme();
  const opacity = useSharedValue(1);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion) return;
    opacity.set(withRepeat(withTiming(0.45, { duration: 800 }), -1, true));
    return () => cancelAnimation(opacity);
  }, [opacity, reduceMotion]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View
      aria-hidden
      style={[
        styles.block,
        { backgroundColor: colors.backgroundSelected },
        style,
        pulse,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  block: { width: '40%', maxWidth: 160, height: 14, borderRadius: 7 },
  shimmer: { overflow: 'hidden', borderRadius: 6 },
});
