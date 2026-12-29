// v4 one tap: an extra that books from its chip. Owner, 17 Dec: "if a booking is possible to do
// in 1 tap then why make them do 5 taps". Meals for a stay you already have are free for a
// Mumukshu and need no choice (docs 05-food: free, and allowed because the stay covers the days),
// so the chip on Home's Coming up card books them at once. Drawn in code like Moments.tsx.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { create } from 'zustand';

import { Press, haptic } from './kit';
import { EASE, EASE_IN_OUT, R, useLook } from './look';

const APath = Animated.createAnimatedComponent(Path);

/** The extras added with one tap this session, by `<booking id>:<what>`. */
export const useQuickAdded = create<{ done: Record<string, boolean> }>(() => ({ done: {} }));
export function quickAdd(key: string) {
  useQuickAdded.setState((s) => ({ done: { ...s.done, [key]: true } }));
}
/** Forgets every one-tap add, so the offers show again (the lab's switch, each time it opens). */
export function resetQuickAdds() {
  useQuickAdded.setState({ done: {} });
}

const TICK = 15;
// The tick's length in its 15-point box: 4.7 down, then 8.9 up.
const TICK_LEN = 14;

/**
 * A chip that books with one tap. Open, it reads as an offer (tinted, a plus). Tapped, it fills
 * with the accent while a tick draws itself, gives one small pop and a soft ring, then settles as
 * a plain booked chip like its neighbours. The words are the same in both states, so nothing
 * around it moves. About 0.9 s, once. Reduced motion: it turns into the booked chip at once.
 *
 * `children(done)` draws the chip for each state, so the caller keeps its own icons and type.
 * `filled` is the chip's words in white, shown beside the tick while the chip is full.
 */
export function QuickAddChip({
  done,
  onAdd,
  label,
  doneLabel,
  children,
  filled,
}: {
  done: boolean;
  /** Called once, at the tap: the booking is made here. */
  onAdd: () => void;
  /** Spoken while it is an offer, e.g. "Add 9 meals to this stay". */
  label: string;
  /** Spoken once it is booked, e.g. "Meals · 9, booked". */
  doneLabel: string;
  children: (done: boolean) => ReactNode;
  filled: ReactNode;
}) {
  const L = useLook();
  const still = useReducedMotion();
  // What the chip under the fill shows. It flips while the fill hides it.
  const [shown, setShown] = useState(done);
  const busy = useRef(false);
  const fill = useSharedValue(0);
  const tick = useSharedValue(0);
  const pop = useSharedValue(1);
  const ring = useSharedValue(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const list = timers.current;
    return () => list.forEach(clearTimeout);
  }, []);

  // Follows the store before paint. Booked without a tap here (another screen): show it booked,
  // with no show. Unbooked (the lab's switch starts it over): the offer again, ready for a tap.
  useLayoutEffect(() => {
    if (done) {
      if (!busy.current) setShown(true);
      return;
    }
    // A tap's pending "show it booked" must not land after the reset (same array: the unmount
    // cleanup holds it).
    timers.current.forEach(clearTimeout);
    timers.current.length = 0;
    busy.current = false;
    setShown(false);
    fill.set(0);
    tick.set(0);
    pop.set(1);
    ring.set(0);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = () => {
    if (busy.current || shown) return;
    busy.current = true;
    onAdd();
    haptic.success();
    if (still) {
      // The system skips every animation, so there is nothing to wait for.
      setShown(true);
      return;
    }
    fill.set(
      withSequence(
        withTiming(1, { duration: 140, easing: EASE }),
        withDelay(520, withTiming(0, { duration: 280, easing: EASE_IN_OUT }))
      )
    );
    tick.set(withDelay(120, withTiming(1, { duration: 240, easing: EASE })));
    pop.set(
      withDelay(
        300,
        withSequence(
          withTiming(1.07, { duration: 110, easing: EASE }),
          withSpring(1, { duration: 380, dampingRatio: 0.55 })
        )
      )
    );
    ring.set(withDelay(300, withTiming(1, { duration: 520, easing: EASE })));
    // The chip under the fill turns into its booked self while the fill is solid.
    timers.current.push(setTimeout(() => setShown(true), 360));
  };

  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.get() }));
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ring.get(), [0, 0.15, 1], [0, 0.28, 0], Extrapolation.CLAMP),
    transform: [
      { scaleX: interpolate(ring.get(), [0, 1], [1, 1.16]) },
      { scaleY: interpolate(ring.get(), [0, 1], [1, 1.6]) },
    ],
  }));
  const tickProps = useAnimatedProps(() => ({ strokeDashoffset: TICK_LEN * (1 - tick.get()) }));

  const cover = {
    position: 'absolute' as const,
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: R.pill,
    backgroundColor: L.accent,
  };
  const body = (
    <>
      {children(shown)}
      <Animated.View
        pointerEvents="none"
        style={[
          cover,
          { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 },
          fillStyle,
        ]}>
        <Svg width={TICK} height={TICK} viewBox="0 0 15 15">
          <APath
            d="M 3 8 L 6.4 11.2 L 12.2 4.4"
            stroke={L.accentInk}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={`${TICK_LEN} ${TICK_LEN}`}
            animatedProps={tickProps}
          />
        </Svg>
        {filled}
      </Animated.View>
    </>
  );

  return (
    <Animated.View style={popStyle}>
      <Animated.View pointerEvents="none" style={[cover, ringStyle]} />
      {/* One element in both states, so the drawn tick is never rebuilt mid-way (a rebuild drops
          it for a frame). Booked, it is off: a tap on it is the card's, like the chips beside it. */}
      <Press
        label={shown ? doneLabel : label}
        testID={label}
        onPress={run}
        disabled={shown}
        scaleTo={0.94}
        hitSlop={8}>
        {body}
      </Press>
    </Animated.View>
  );
}
