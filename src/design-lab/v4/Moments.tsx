// v4 moments: the drawn success mark and the lotus that opens on sign-up. Owner, 28 Oct: the
// motion "looks really boring", can we have Lottie-style animation. Only the rare, good moments
// get it (a booking done, sign-up done); everyday taps stay quiet. Drawn in code with SVG, no
// Lottie files, so they take the app's colours and need no new package.
import { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { EASE, EASE_IN_OUT, useLook } from './look';

const ACircle = Animated.createAnimatedComponent(Circle);
const APath = Animated.createAnimatedComponent(Path);

/* ───────────── a booking done ───────────── */

const SPARKS = 8;
// Room around the ring for the sparks; the mark keeps its own size in the layout.
const PAD = 26;

/**
 * After a beat (0.25 s), the ring draws itself (0.52 s), the tick follows, then sparks fly out and the mark
 * gives one small pop (from 0.6 s). Once, about a second. Reduced motion: the finished mark fades in.
 */
export function DoneMark({ size = 72, color }: { size?: number; color?: string }) {
  const L = useLook();
  const ink = color ?? L.accent;
  const still = useReducedMotion();
  const ring = useSharedValue(still ? 1 : 0);
  const tick = useSharedValue(still ? 1 : 0);
  const burst = useSharedValue(still ? 1 : 0);
  const pop = useSharedValue(1);
  const shown = useSharedValue(still ? 0 : 1);

  useEffect(() => {
    if (still) {
      shown.set(withTiming(1, { duration: 200 }));
      return;
    }
    // A beat first: the result screen fades in, and the drawing should be seen whole.
    const D = 250;
    ring.set(withDelay(D, withTiming(1, { duration: 520, easing: EASE_IN_OUT })));
    tick.set(withDelay(D + 400, withTiming(1, { duration: 260, easing: EASE })));
    burst.set(withDelay(D + 600, withTiming(1, { duration: 560, easing: EASE })));
    pop.set(
      withDelay(
        D + 600,
        withSequence(
          withTiming(1.08, { duration: 110, easing: EASE }),
          withSpring(1, { duration: 400, dampingRatio: 0.5 })
        )
      )
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const sw = Math.round(size * 0.06);
  const c = size / 2;
  const r = c - sw / 2 - 1;
  const C = 2 * Math.PI * r;
  // The tick: down to the bottom point, then up to the right (in parts of the size).
  const tickD = `M ${size * 0.3} ${size * 0.52} L ${size * 0.44} ${size * 0.65} L ${size * 0.7} ${size * 0.38}`;
  const T = size * 0.58;

  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - ring.get()) }));
  const tickProps = useAnimatedProps(() => ({ strokeDashoffset: T * (1 - tick.get()) }));
  const markStyle = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scale: pop.get() }],
  }));

  return (
    <View
      pointerEvents="none"
      style={{ width: size + PAD * 2, height: size + PAD * 2, margin: -PAD }}>
      {still
        ? null
        : Array.from({ length: SPARKS }, (_, i) => (
            <Spark
              key={i}
              at={(360 / SPARKS) * i + 22.5}
              from={r + sw + 4}
              center={c + PAD}
              color={ink}
              faint={i % 2 === 1}
              b={burst}
            />
          ))}
      <Animated.View style={[{ position: 'absolute', left: PAD, top: PAD }, markStyle]}>
        <Svg width={size} height={size}>
          <ACircle
            cx={c}
            cy={c}
            r={r}
            stroke={ink}
            strokeWidth={sw}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${C} ${C}`}
            rotation={-90}
            originX={c}
            originY={c}
            animatedProps={ringProps}
          />
          <APath
            d={tickD}
            stroke={ink}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={`${T} ${T}`}
            animatedProps={tickProps}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** One spark: a short dash that flies out along its angle, shrinks and fades. */
function Spark({
  at,
  from,
  center,
  color,
  faint,
  b,
}: {
  at: number;
  from: number;
  center: number;
  color: string;
  faint: boolean;
  b: SharedValue<number>;
}) {
  const st = useAnimatedStyle(() => {
    const t = b.get();
    return {
      opacity: (faint ? 0.5 : 1) * interpolate(t, [0, 0.2, 1], [0, 1, 0], Extrapolation.CLAMP),
      transform: [
        { rotate: `${at}deg` },
        { translateY: -(from + 12 * t) },
        { scaleY: 1 - 0.55 * t },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: center - 1.5,
          top: center - 5,
          width: 3,
          height: 10,
          borderRadius: 1.5,
          backgroundColor: color,
        },
        st,
      ]}
    />
  );
}

/* ───────────── sign-up done ───────────── */

// Two rows, as on a lotus: [angle in degrees, length, width, back row, when it opens (ms)].
// Drawn back to front and outside in; the front middle petal opens first, the back row last.
const PETALS: [number, number, number, boolean, number][] = [
  [-78, 120, 30, true, 260],
  [78, 120, 30, true, 260],
  [-52, 150, 32, true, 190],
  [52, 150, 32, true, 190],
  [-26, 165, 32, true, 120],
  [26, 165, 32, true, 120],
  [-56, 140, 38, false, 140],
  [56, 140, 38, false, 140],
  [-28, 165, 40, false, 70],
  [28, 165, 40, false, 70],
  [0, 180, 40, false, 0],
];

/** Where the lotus's base sits in its own box, and the box's size. */
export const LOTUS = { w: 380, h: 270, baseX: 190, baseY: 236 };

/**
 * A lotus opens behind the photo: the middle petal first, then each pair out, the back row last,
 * every petal with a small overshoot (about a second), over a soft white glow. White petals with
 * rose tips, so it reads on the pink backdrop. Reduced motion: the open lotus fades in.
 */
export function LotusBloom({ delay = 0, style }: { delay?: number; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const shown = useSharedValue(still ? 0 : 1);
  const glow = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) shown.set(withTiming(1, { duration: 240 }));
    else glow.set(withDelay(delay, withTiming(1, { duration: 700, easing: EASE })));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const boxStyle = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.get(),
    transform: [{ scale: 0.8 + 0.2 * glow.get() }],
  }));
  const G = 300;
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: LOTUS.w, height: LOTUS.h }, style, boxStyle]}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: LOTUS.baseX - G / 2,
            top: LOTUS.baseY - 80 - G / 2,
            width: G,
            height: G,
          },
          glowStyle,
        ]}>
        <Svg width={G} height={G}>
          <Defs>
            <RadialGradient id="lotusGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.9} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={G / 2} cy={G / 2} r={G / 2} fill="url(#lotusGlow)" />
        </Svg>
      </Animated.View>
      {PETALS.map(([angle, len, w, back, at], i) => (
        <Petal
          key={i}
          id={i}
          angle={angle}
          len={len}
          w={w}
          back={back}
          wait={delay + at}
          still={still}
        />
      ))}
    </Animated.View>
  );
}

function Petal({
  id,
  angle,
  len,
  w,
  back,
  wait,
  still,
}: {
  id: number;
  angle: number;
  len: number;
  /** Half its width. */
  w: number;
  back: boolean;
  wait: number;
  still: boolean;
}) {
  const L = useLook();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) p.set(withDelay(wait, withSpring(1, { duration: 900, dampingRatio: 0.6 })));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const st = useAnimatedStyle(() => ({
    opacity: interpolate(p.get(), [0, 0.25], [0, 1], Extrapolation.CLAMP),
    transform: [{ rotate: `${angle * p.get()}deg` }, { scale: 0.5 + 0.5 * p.get() }],
  }));
  // Base at the bottom middle of its box, tip at the top: broad below the middle, a soft point.
  const d = `M ${w} ${len} C ${w * 2.1} ${len * 0.66} ${w * 1.8} ${len * 0.14} ${w} 0 C ${w * 0.2} ${len * 0.14} ${-w * 0.1} ${len * 0.66} ${w} ${len} Z`;
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: LOTUS.baseX - w,
          top: LOTUS.baseY - len,
          width: w * 2,
          height: len,
          transformOrigin: 'bottom',
        },
        st,
      ]}>
      <Svg width={w * 2} height={len}>
        <Defs>
          <LinearGradient id={`petal${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={L.accent} stopOpacity={back ? 0.22 : 0.34} />
            <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={back ? 0.7 : 0.92} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={back ? 0.6 : 0.98} />
          </LinearGradient>
        </Defs>
        <Path
          d={d}
          fill={`url(#petal${id})`}
          stroke="#FFFFFF"
          strokeOpacity={back ? 0.5 : 0.9}
          strokeWidth={1}
        />
      </Svg>
    </Animated.View>
  );
}
