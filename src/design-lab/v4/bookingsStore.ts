// S10a: the bookings the Bookings tab shows = the mock ones, plus what this session booked, with
// any change on top (S10b writes `patch`: a cancelled booking turns `status: 'cancelled'`).
// Kept free of screens so Review can import it without a cycle (Snap is a type import only).
import { create } from 'zustand';

import { attendees, backTripOf, packagesWord, personLabel, utsavPickOf } from './booking';
import type { Snap } from './flows/Review';
import {
  addDays,
  bookings as mockBookings,
  member,
  utsavs,
  type BStatus,
  type DayKey,
  type FoodDay,
  type MockBooking,
} from './mock';

export const useMyBookings = create<{
  added: MockBooking[];
  patch: Record<string, Partial<MockBooking>>;
  /** Mock bookings not made yet (Home's `?meals=0`: the stay's meals, until its chip is tapped). */
  hidden: Record<string, boolean>;
}>(() => ({ added: [], patch: {}, hidden: {} }));

/**
 * Takes a mock booking out of every list, or puts it back. `patch` gets a new identity so the
 * screens that read `added` and `patch` draw again.
 */
export function setHidden(id: string, on: boolean) {
  const s = useMyBookings.getState();
  if (!!s.hidden[id] === on) return;
  useMyBookings.setState({ hidden: { ...s.hidden, [id]: on }, patch: { ...s.patch } });
}

/** Every booking, this session's first, each with its patch applied. */
export function allBookings(
  added: MockBooking[],
  patch: Record<string, Partial<MockBooking>>
): MockBooking[] {
  const { hidden } = useMyBookings.getState();
  return [...added, ...mockBookings]
    .filter((b) => !hidden[b.id])
    .map((b) => ({ ...b, ...patch[b.id] }) as MockBooking);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const p2 = (n: number) => String(n).padStart(2, '0');

/**
 * The booking a result screen just showed, as a Bookings row. Returns its id and type. Stored
 * once per result (`N-<seq>`), so a second tap on View booking reuses it. The status follows
 * what the member saw: paid is confirmed; held for 24 hours or a failed payment is payment
 * pending; a journey or a stay over the rolling window is awaiting; a full one is waitlisted.
 */
export function recordBooked(snap: Snap): { id: string; type: MockBooking['type'] } {
  const id = `N-${snap.seq}`;
  const d = snap.draft;
  const now = snap.at;
  const today: DayKey = `${now.y}-${p2(now.m)}-${p2(now.d)}`;
  const people = attendees(d);
  const who = people.map((p, i) => personLabel(d, p, i));
  const bookedFor = who.length === 1 && who[0] === 'You' ? member.full : who.join(', ');
  const self = people[0];
  const total = snap.q.total;
  let status: BStatus;
  let pay: MockBooking['pay'];
  if (snap.kind === 'confirmed') {
    status = 'confirmed';
    pay = total > 0 ? 'paid' : 'none';
  } else if (d.type === 'travel' || snap.q.awaiting) {
    status = 'awaiting';
    pay = 'none';
  } else if (snap.q.waitlisted) {
    status = 'waitlist';
    pay = 'none';
  } else if (total > 0) {
    status = 'pending';
    pay = 'unpaid';
  } else {
    status = 'confirmed';
    pay = 'none';
  }
  const base = { id, status, pay, amount: total, bookedFor, bookedOn: today, bookedAt: now };
  const start = d.start ?? today;
  const end = d.end ?? start;
  let b: MockBooking;
  if (d.type === 'stay' || d.type === 'flat') {
    const flat = d.type === 'flat' || !!d.flat;
    b = {
      ...base,
      type: flat ? 'flat' : 'stay',
      start,
      end: d.mode === 'day' ? start : end,
      roomType: flat
        ? 'Flat'
        : d.mode === 'day'
          ? 'Day visit'
          : self?.room === 'ac'
            ? 'AC'
            : 'Non AC',
      groundFloor: self?.floor === 'SC',
    };
  } else if (d.type === 'food') {
    const days: FoodDay[] = [];
    const c = d.food?.per?.[self?.id ?? ''] ?? d.food;
    for (let k = start; k <= end; k = addDays(k, 1)) {
      days.push({
        date: k,
        meals: (c?.meals ?? ['breakfast', 'lunch', 'dinner']).map(cap),
        spice: c?.spice === 'nonspicy' ? 'Non Spicy' : 'Regular',
        highTea: c?.highTea === 'TEA' ? 'Tea' : c?.highTea === 'COFFEE' ? 'Coffee' : 'None',
        person: bookedFor,
      });
    }
    b = { ...base, type: 'food', days };
  } else if (d.type === 'travel') {
    const t = d.travel?.shared;
    b = {
      ...base,
      type: 'travel',
      date: t?.date ?? start,
      pickup: t?.pickup ?? 'Airport T2',
      drop: t?.drop ?? 'Research Centre',
      luggage: t?.luggage?.length ? t.luggage.join(', ') : 'None',
      arrival: t?.arrival || undefined,
      comments: t?.comments || undefined,
    };
  } else if (d.type === 'adhyayan') {
    b = { ...base, type: 'adhyayan', shibirId: d.shibirId ?? '' };
  } else {
    const u = utsavs.find((x) => x.id === d.utsavId);
    const pick = self ? utsavPickOf(d, self) : undefined;
    b = {
      ...base,
      type: 'utsav',
      utsavId: d.utsavId ?? '',
      pkg: u && pick ? packagesWord(u, pick.pkgs) || 'Package' : 'Package',
    };
  }
  // PR #346: a return journey is its own booking, on the return day, the way there reversed.
  const back = d.type === 'travel' ? backTripOf(d) : null;
  const ret: MockBooking[] =
    back?.date && b.type === 'travel'
      ? [
          {
            ...b,
            id: `${id}R`,
            date: back.date,
            pickup: back.pickup || b.drop,
            drop: back.drop || b.pickup,
            luggage: back.luggage?.length ? back.luggage.join(', ') : 'None',
            arrival: back.arrival || undefined,
            comments: back.comments || undefined,
          },
        ]
      : [];
  const s = useMyBookings.getState();
  if (!s.added.some((x) => x.id === id)) useMyBookings.setState({ added: [b, ...ret, ...s.added] });
  return { id, type: b.type };
}
