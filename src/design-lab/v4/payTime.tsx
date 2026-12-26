// The time left to pay, said with one chip wherever a payment waits (owner, 22 Oct: "less text").
// Backend (aashray-backend main): the window is 24 hours from booking
// (config/constants.js MAX_APP_PAYMENT_DURATION_MINUTES). A cash pending charge has none.
import { View } from 'react-native';

import { Ico, Txt } from './kit';
import { R, TONE, useLook } from './look';
import { pendingPayments, type LabState } from './mock';

type Clock = LabState['now'];

/** The backend's window to pay, and the last part of it, when the chip turns orange. */
export const WINDOW_MIN = 24 * 60;
export const SOON_MIN = 3 * 60;

export const minutes = (t: Clock) => Date.UTC(t.y, t.m - 1, t.d, t.h, t.min) / 60000;

/** Minutes left to pay from a booking time, or null with no deadline. */
export const leftFrom = (at: Clock | undefined, now: Clock) =>
  at ? minutes(at) + WINDOW_MIN - minutes(now) : null;

/**
 * Minutes left to pay one booking: its pending payment's time, else when it was booked here.
 * null: a cash pending charge, with no deadline.
 */
export function payLeftFor(id: string, now: Clock, bookedAt?: Clock) {
  const r = pendingPayments.find((x) => x.id === id);
  return leftFrom(r ? r.createdAt : bookedAt, now);
}

function leftWord(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? (m ? `${h}h ${m}m left` : `${h}h left`) : `${m}m left`;
}

export const chipWord = (min: number | null) =>
  min === null ? 'No deadline' : min <= 0 ? 'Cancelled' : leftWord(min);

/** Green while more than 3 hours are left, orange in the last 3, red once it ran out. */
const CHIP = {
  ok: { ink: '#1E6B3A', bg: '#E3F1E7' },
  soon: { ink: '#9A4A00', bg: '#FCEBD9' },
  out: TONE.bad,
} as const;

export function PayChip({
  id,
  min,
  said,
  center,
  pill,
}: {
  id: string;
  min: number | null;
  /** What a screen reader says, when the chip alone does not say it is about paying. */
  said?: string;
  center?: boolean;
  /** The status pill's size, for the corner of a booking card. */
  pill?: boolean;
}) {
  const L = useLook();
  const c =
    min === null
      ? { ink: L.ink2, bg: L.fill }
      : CHIP[min <= 0 ? 'out' : min <= SOON_MIN ? 'soon' : 'ok'];
  return (
    <View
      testID={`Chip ${id}`}
      accessible={!!said}
      accessibilityLabel={said ?? chipWord(min)}
      style={{
        alignSelf: center ? 'center' : 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        minHeight: pill ? 28 : 24,
        paddingVertical: 2,
        paddingHorizontal: pill ? 10 : 9,
        borderRadius: R.pill,
        borderCurve: 'continuous',
        backgroundColor: c.bg,
      }}>
      <Ico name="time-outline" size={14} color={c.ink} />
      <Txt
        v="caption"
        color={c.ink}
        style={
          pill
            ? { fontFamily: L.sansMedium, fontVariant: ['tabular-nums'] }
            : { fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] }
        }>
        {chipWord(min)}
      </Txt>
    </View>
  );
}
