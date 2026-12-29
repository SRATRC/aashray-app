// v4 look. One sans family, Plus Jakarta Sans, for headings and body (owner, 19 Oct: the serif headings
// were the "odd one out", then DM Sans had no real bold). Weight makes the hierarchy: Bold headings,
// SemiBold card lines, Regular text. The lab layout loads the four files.
// Colour is blush, the only palette (owner, 13 Oct: "remove other palettes. i love the pink/blush").
import { Easing, withDelay, withSpring, withTiming } from 'react-native-reanimated';

export type Look = {
  // surfaces (fill steps, no borders)
  bg: string;
  card: string;
  fill: string;
  fillPressed: string;
  // ink (one grey family per look)
  ink: string;
  ink2: string;
  ink3: string;
  hair: string;
  // THE accent: actions, active state, progress. Nothing else.
  accent: string;
  accentInk: string;
  accentTint: string;
  // brand surface: living backdrop + success moment (tone-on-tone of the accent)
  brand: string;
  brandLight: string;
  brandDark: string;
  onBrand: string;
  onBrand2: string;
  // see-through fill on the brand surface, and the label on a white pill over it
  glass: string;
  brandInk: string;
  avatar: string;
  avatarInk: string;
  danger: string;
  // thought card: a soft backdrop and a deeper glow behind Guruji, so the cut-out sits in the app's colour
  photoBase: string;
  photoGlow: string;
  // type
  display: string;
  sans: string;
  sansMedium: string;
  sansSemi: string;
  sansBold: string;
};

// Soft blush surface, coral only for actions (coral deepened so small text on the tint passes 4.5:1)
const LOOK: Look = {
  bg: '#FBF7F6',
  card: '#FFFFFF',
  fill: '#F3ECEA',
  fillPressed: '#EADFDC',
  ink: '#2A1D1F',
  ink2: '#6E6163',
  ink3: '#9D9193',
  hair: '#EBE1DF',
  accent: '#CC1F48',
  accentInk: '#FFFFFF',
  accentTint: '#FDE6EA',
  brand: '#FFE4DE',
  brandLight: '#FFF2EF',
  brandDark: '#FFD3CA',
  onBrand: '#2A1D1F',
  onBrand2: 'rgba(42,29,31,0.7)',
  glass: 'rgba(255,255,255,0.6)',
  brandInk: '#CC1F48',
  avatar: '#CC1F48',
  avatarInk: '#FFFFFF',
  danger: '#B3261E',
  // between the hero pink and his saffron robe
  photoBase: '#FFF1EB',
  photoGlow: '#FFD5C6',
  display: 'PlusJakartaSans-Bold',
  sans: 'PlusJakartaSans-Regular',
  sansMedium: 'PlusJakartaSans-Medium',
  sansSemi: 'PlusJakartaSans-SemiBold',
  sansBold: 'PlusJakartaSans-Bold',
};

export function useLook(): Look {
  return LOOK;
}

// Shape lock: actions + chips are pills, sheets 36 (bottom follows the device curve),
// cards 24, tiles 20, inputs 16, icon tiles are circles.
export const R = { pill: 999, sheet: 36, sheetBottom: 46, card: 24, tile: 20, input: 16 };

// Motion vocabulary
export const EASE = Easing.bezier(0.23, 1, 0.32, 1);
// Something moving across the screen (a ring drawing itself), not entering or leaving.
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
export const PRESS_MS = 120;
export const STEP_IN_MS = 260;
export const STEP_OUT_MS = 140;
export const SHEET_MS = 320;
// A list row's highlight: in fast so the tap feels heard, out slower, like iOS lists.
export const HILITE_IN_MS = 100;
export const HILITE_OUT_MS = 200;
// A tick or a radio dot: in, then out a little faster.
export const MARK_IN_MS = 150;
export const MARK_OUT_MS = 100;

/**
 * A rare, good moment (a booking done, sign-up done): the mark settles in from 0.9 with a soft
 * spring, never from nothing. Reduced motion uses a plain fade instead.
 */
export function settleIn(delay = 0) {
  return () => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ scale: 0.9 }] },
      animations: {
        opacity: withDelay(
          delay,
          withTiming(1, { duration: 200, easing: Easing.bezier(0.23, 1, 0.32, 1) })
        ),
        transform: [
          { scale: withDelay(delay, withSpring(1, { duration: 450, dampingRatio: 0.6 })) },
        ],
      },
    };
  };
}

// S10a: status pills (Bookings). Green confirmed, orange waiting on someone, red cancelled. The
// same three as Pending payments' time chips. Status colour carries meaning, not action, so it
// is the one exception to "one accent".
export const TONE = {
  ok: { ink: '#1E6B3A', bg: '#E3F1E7' },
  wait: { ink: '#9A4A00', bg: '#FCEBD9' },
  bad: { ink: '#B3261E', bg: '#FBE4E2' },
} as const;

export const shadowSheet = '0px 18px 48px rgba(20, 12, 4, 0.18)';
export const shadowCard = '0px 1px 2px rgba(20, 12, 4, 0.04), 0px 8px 24px rgba(20, 12, 4, 0.06)';
export const shadowBar = '0px 10px 30px rgba(20, 12, 4, 0.14)';
