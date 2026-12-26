// Living backdrop for the gate and the success moment only. Tone-on-tone of the brand hue,
// drifting slowly. Reduce Motion: it holds still.
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useLook } from './look';

function Blob({
  id,
  color,
  size,
  x,
  y,
  dx,
  dy,
  ms,
  opacity = 0.9,
  hold,
}: {
  id: string;
  color: string;
  size: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  ms: number;
  opacity?: number;
  hold?: boolean;
}) {
  const still = useReducedMotion() || !!hold;
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    t.set(withRepeat(withTiming(1, { duration: ms, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [still, ms, t]);
  const st = useAnimatedStyle(() => ({
    transform: [
      { translateX: t.get() * dx },
      { translateY: t.get() * dy },
      { scale: 1 + t.get() * 0.08 },
    ],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size },
        st,
      ]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="0.55" stopColor={color} stopOpacity={opacity * 0.45} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** The Home blush: brand, brandLight and brandDark, each a quarter of the way to white. */
export const SOFT = { brand: '#FFEBE6', brandLight: '#FFF5F3', brandDark: '#FFDED7' };

/** `still`: the blobs hold their place, for a screen opened many times a day (the Book tab). */
export function Backdrop({
  dim = 0,
  still,
  soft,
}: {
  dim?: number;
  still?: boolean;
  /** Home: the blush a little lighter (owner, 23 Oct). */
  soft?: boolean;
}) {
  const B = useLook();
  const L = soft ? { ...B, ...SOFT } : B;
  const { width: w, height: h } = useWindowDimensions();
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: L.brand, overflow: 'hidden' }]}>
      <Blob
        id="b1"
        color={L.brandLight}
        size={w * 1.5}
        x={w * 0.15}
        y={h * 0.12}
        dx={w * 0.18}
        dy={h * 0.06}
        ms={17000}
        hold={still}
      />
      <Blob
        id="b2"
        color={L.brandDark}
        size={w * 1.4}
        x={w * 0.95}
        y={h * 0.42}
        dx={-w * 0.2}
        dy={h * 0.05}
        ms={21000}
        hold={still}
      />
      <Blob
        id="b3"
        color={L.brandLight}
        size={w * 1.2}
        x={w * 0.55}
        y={h * 0.8}
        dx={w * 0.12}
        dy={-h * 0.08}
        ms={19000}
        hold={still}
        opacity={0.7}
      />
      {dim > 0 ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${dim})` }]} />
      ) : null}
    </View>
  );
}
