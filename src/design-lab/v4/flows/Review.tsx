// Raj Sharan, review (S6). What is booked and its verdict; meals and travel to add, each card
// then showing what was added; the charges with the credit taken off; then pay. Mock pay shows
// "Paying…", then the result, which replaces the flow: back never lands on a paid Review, and
// the draft resets. ?payfail=1 makes the payment fail. Refs: research/run-lab/handoffs/S6.md.
// S7: Raj Prasad (the Food tab) with a guest on it reviews here too: its meals card, no add-ons.
// My flat shows as the stay's room. The results and Pending payments name the flow booked.
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode, type ComponentRef } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  SlideInLeft,
  SlideInRight,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { FlowPage, weekdayRange, weekdayShort } from '../Flow';
import { DoneMark } from '../Moments';
import {
  FLOOR_WORD,
  MEAL_ORDER,
  PRICE,
  ROOM_WORD,
  attendees,
  backTripOf,
  isFlatStay,
  labMember,
  mealChoiceOf,
  mealDaysOf,
  minFoodDate,
  newTrip,
  nightsOf,
  paysForMeals,
  personLabel,
  quote,
  rupees,
  tripRule,
  useDraft,
  utsavPickOf,
  validate,
  type AddonFood,
  type Draft,
  type HighTeaKey,
  type Line,
  type MealChoice,
  type MealKey,
  type Person,
  type Quote,
  type SpiceKey,
  type Trip,
  type Verdict,
  stayCovered,
  stayNights,
  ruleFor,
} from '../booking';
import { recordBooked } from '../bookingsStore';
import {
  Bars,
  Btn,
  CircleBtn,
  Ico,
  LinkBtn,
  ObjectSlot,
  Choice,
  Press,
  Txt,
  haptic,
  type IcoName,
} from '../kit';
import { EASE, R, settleIn, shadowCard, useLook } from '../look';
import {
  LUGGAGE,
  addDays,
  bookTiles,
  rangeShort,
  shibirs,
  todayKey,
  useLab,
  utsavs,
  type DayKey,
  type LabState,
} from '../mock';
import { nav } from '../nav';
import { PayChip, chipWord, leftFrom } from '../payTime';
import { Group, PickRow, toggle } from './SheetParts';
import {
  DayStrip,
  JourneyRow,
  PointList,
  TravelForm,
  UtsavNote,
  dayLabel,
  fixOf,
  leavesAfterAdhyayan,
  pickPoint,
  prune,
  retime,
  sameTrip,
  tidyTrip,
  timeWord,
  tripLine,
  type End,
} from './TravelForm';

// A booking done is rare and good: its mark settles in (same frame as the success haptic).
const SETTLE = settleIn();

/* ───────────── what was booked, frozen at Pay ───────────── */

type Kind = 'confirmed' | 'received' | 'failed';
/** S11: `at` is the lab clock at Pay. Pending payments counts the 24 hours from it. */
export type Snap = {
  seq: number;
  draft: Draft;
  q: Quote;
  kind: Kind;
  later: boolean;
  at: LabState['now'];
};

/**
 * The booking as it was when the member paid. The result reads it after the draft resets, and
 * Review shows it (not the empty draft) while the result fades in over it.
 */
export const useBooked = create<{ seq: number; snap: Snap | null }>(() => ({
  seq: 0,
  snap: null,
}));
function freeze(s: Omit<Snap, 'seq' | 'at'>) {
  const seq = useBooked.getState().seq + 1;
  useBooked.setState({ seq, snap: { ...s, seq, at: useLab.getState().now } });
}
/**
 * S11: the booking a failed payment (or Pay later) left held, as Pending payments lists it.
 * Null when nothing is owed for it. One row for the booking: the backend lists one per person.
 */
export function heldOf(snap: Snap | null) {
  if (!snap || snap.q.total <= 0 || (snap.kind !== 'failed' && !snap.later)) return null;
  const d = snap.draft;
  const people = attendees(d);
  return {
    id: `held-${snap.seq}`,
    title: `${flowTitle(d)} · ${whenShort(d)}`,
    who: people.map((p, i) => personLabel(d, p, i)).join(', '),
    detail: peopleWord(people.length),
    amount: snap.q.total,
    createdAt: snap.at,
  };
}
/** Lab only: how many payments started. The replay's double-tap check reads it. */
export const mockPay = { started: 0 };
// Outside the component: the compiler does not let a component write to module state.
const countPay = () => {
  mockPay.started++;
};
const PAY_MS = 1600;

/**
 * S7: a booking with nothing to pay made from the Book tab (Raj Prasad for Mumukshus only):
 * frozen for the result, as Review freezes one. The caller takes the nav lock first.
 */
export function bookNow(q: Quote) {
  countPay();
  freeze({ draft: plain(useDraft.getState()), q, kind: 'received', later: false });
}

/** The draft's data without the store's functions. */
const plain = (s: Draft): Draft => ({
  type: s.type,
  audience: s.audience,
  self: s.self,
  guests: s.guests,
  mumukshus: s.mumukshus,
  mode: s.mode,
  start: s.start,
  end: s.end,
  shibirId: s.shibirId,
  utsavId: s.utsavId,
  addons: s.addons,
  reason: s.reason,
  party: s.party,
  flat: s.flat,
  food: s.food,
  travel: s.travel,
  utsav: s.utsav,
});

/** The member as the lab sets them, from values this screen subscribes to (the compiler
 * caches on inputs, not on store reads). */
function useWho() {
  const credit = useLab((s) => s.stayCredit);
  const status = useLab((s) => s.resStatus);
  // Not used here, but a `?rooms=` change must make a new object, so the quote re-runs.
  const rooms = useLab((s) => s.roomsLeft);
  return { ...labMember(credit), resStatus: status, rooms };
}

/* ───────────── words ───────────── */

const peopleWord = (n: number) => (n === 1 ? '1 person' : `${n} people`);
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const and = (xs: string[]) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
export const MEAL_WORD: Record<MealKey, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
};
export const SPICE_WORD: Record<SpiceKey, string> = { regular: 'Regular', nonspicy: 'Non spicy' };
export const TEA_WORD: Record<HighTeaKey, string> = { TEA: 'Tea', COFFEE: 'Coffee', NONE: 'None' };
/** The Charges card's groups, in plain words (the flow names are on the page's eyebrow). */
const SECTION: Record<Line['section'], string> = {
  stay: 'Stay',
  flat: 'Stay',
  food: 'Meals',
  travel: 'Travel',
  adhyayan: 'Adhyayan',
  utsav: 'Utsav',
};
const LUGGAGE_WORD = (keys: string[]) =>
  keys.map((k) => LUGGAGE.find((x) => x.key === k)?.text ?? k).join(', ') || 'No luggage set';

/** "Sat 17 – Tue 20 Oct", or "Sat 17 Oct · Day visit". */
function whenShort(d: Draft) {
  if (!d.start) return 'No dates yet';
  if (d.mode === 'day') return `${weekdayShort(d.start)} · Day visit`;
  return d.end ? weekdayRange(d.start, d.end) : weekdayShort(d.start);
}
/** The When row: the dates and the nights. */
function whenLong(d: Draft) {
  if (!d.start || d.mode === 'day' || !d.end) return whenShort(d);
  const n = d.type === 'stay' ? stayNights(d) : nightsOf(d.start, d.end);
  return `${weekdayRange(d.start, d.end)} · ${count(n, 'night')}`;
}
/** S7: the meal days, both ends counted: "Sun 18 – Mon 19 Oct · 2 days". */
function mealDays(d: Draft) {
  return `${whenShort(d)} · ${count(mealDaysOf(d.start, d.end), 'day')}`;
}
/** S8: the journey on the result: "Fri 23 Oct · Airport Terminal 2 → Research Centre", or
 * "Fri 23 Oct · Journeys differ by person" when someone has their own. */
function journeyWord(d: Draft) {
  const day = d.start ? weekdayShort(d.start) : 'No date';
  const t = d.travel?.shared;
  if (attendees(d).length > 1 && Object.keys(d.travel?.per ?? {}).length) {
    return `${day} · Journeys differ by person`;
  }
  return t && t.pickup && t.drop ? `${day} · ${t.pickup} → ${t.drop}` : day;
}
/** The return on the result: "Sun 25 Oct · Research Centre → Airport Terminal 2", or null. */
function returnWord(d: Draft) {
  const t = backTripOf(d);
  if (!t) return null;
  const day = t.date ? weekdayShort(t.date) : 'No date';
  return t.pickup && t.drop ? `${day} · ${t.pickup} → ${t.drop}` : day;
}
/** S7: the flow's name for a booking ("Raj Prasad" for meals, S8 "Raj Pravas" for travel). A
 * My flat stay is Raj Sharan. */
const FLOW_KEYS = ['food', 'travel', 'adhyayan', 'utsav'];
const flowTitle = (d: Draft) =>
  bookTiles.find((t) => t.key === (FLOW_KEYS.includes(d.type) ? d.type : 'stay'))?.title ??
  'Raj Sharan';

/** S9: the shibir or Utsav a booking is for, with its place and dates. */
const AT_CENTRE = 'Research Centre';
function eventOf(d: Draft) {
  if (d.type === 'adhyayan') {
    const s = shibirs.find((x) => x.id === d.shibirId);
    return s ? { name: s.title, location: s.location, start: s.start, end: s.end } : null;
  }
  if (d.type === 'utsav') {
    const u = utsavs.find((x) => x.id === d.utsavId);
    return u ? { name: u.name, location: u.location, start: u.start, end: u.end } : null;
  }
  return null;
}

/** The days meals can be added for: the stay's days, from the first day meals are still open
 * (they close at 11 AM the day before). Null when none is left. */
function foodWindow(d: Draft, now: LabState['now']): { start: DayKey; end: DayKey } | null {
  const end = d.mode === 'day' ? d.start : d.end;
  if (!d.start || !end) return null;
  const min = minFoodDate(now);
  const start = d.start < min ? min : d.start;
  return start <= end ? { start, end } : null;
}

/** The days a trip can be on: the stay's days, from check-in to check-out, from today on. */
function tripDays(d: Draft, now: LabState['now']): DayKey[] {
  if (!d.start) return [];
  const end = d.mode === 'day' || !d.end ? d.start : d.end;
  const today = todayKey(now);
  const out: DayKey[] = [];
  for (let k = d.start; k <= end && out.length < 62; k = addDays(k, 1)) if (k >= today) out.push(k);
  return out;
}

/** Meals as one tap on Add adds them: the defaults of the real form (MAP §D). */
const MEAL_DEFAULTS = {
  meals: [...MEAL_ORDER],
  spice: 'regular' as SpiceKey,
  highTea: 'NONE' as HighTeaKey,
};

/** The people the backend put on the waitlist for want of a room (S6-3 item 3). */
function waitNames(d: Draft, q: Quote) {
  const people = attendees(d);
  return people
    .map((p, i) =>
      q.lines.some(
        (l) =>
          l.personId === p.id &&
          (l.reason === 'ROOM_UNAVAILABLE' ||
            l.reason === 'UTSAV_BOUNDARY' ||
            l.reason === 'NO_SEAT')
      )
        ? personLabel(d, p, i)
        : null
    )
    .filter((x): x is string => !!x);
}
const isAre = (xs: string[]) => (xs.length === 1 ? 'is' : 'are');

function namesOf(d: Draft, ids: string[]) {
  const people = attendees(d);
  if (people.length > 1 && ids.length === people.length) return 'Everyone';
  const names = people.map((p, i) => (ids.includes(p.id) ? personLabel(d, p, i) : null));
  return and(names.filter((x): x is string => !!x)) || 'No one yet';
}

/* ───────────── Review ───────────── */

export function ReviewPage() {
  const navigation = useNavigation();
  const live = useDraft();
  const { setAddon } = live;
  const who = useWho();
  const guest = who.resStatus === 'GUEST';
  const payFail = useLab((s) => s.payFail);
  const now = useLab((s) => s.now);
  const owner = useLab((s) => s.isFlatOwner);
  // Only a booking made from this page freezes it: an older one stays with its result.
  const [base] = useState(() => useBooked.getState().seq);
  const snap = useBooked((s) => (s.snap && s.snap.seq > base ? s.snap : null));
  const d = snap?.draft ?? live;
  const q = snap?.q ?? quote(live, who);
  const [busy, setBusy] = useState(false);
  const locked = busy || !!snap;
  const paying = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  // While paying, nothing leaves the page: no swipe (iOS), no hardware back (Android).
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !busy });
    if (!busy) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [busy, navigation]);

  // Meals follow the stay: if the dates changed in Edit stay, the meal days move with them.
  const food = live.addons.food;
  const win = foodWindow(live, now);
  const ws = win?.start;
  const we = win?.end;
  useEffect(() => {
    if (snap || !food || !ws || !we) return;
    if (food.start !== ws || food.end !== we) setAddon('food', { ...food, start: ws, end: we });
  }, [snap, food, ws, we, setAddon]);

  const people = attendees(d);
  const ids = new Set(people.map((p) => p.id));
  const eating = d.addons.food ? (d.addons.food.for ?? [...ids]).filter((id) => ids.has(id)) : [];
  const trips = d.addons.trips;
  const going = trips ? people.filter((p) => trips[p.id]) : [];
  const days = tripDays(d, now);
  const tripOff = trips ? going.some((p) => tripRule(trips[p.id], days)) : false;
  // S7: the Food tab's meals are the booking; a stay can be in My flat.
  const isFood = d.type === 'food';
  // Owner, 23 Oct: the Travel tab shows everything here before Confirm, as the other tabs do.
  const isTravel = d.type === 'travel';
  // S9: a shibir or an Utsav from the Book tab. Away from the Research Centre: no add-ons
  // (docs §07 L102; the backend books Utsav meals only at the Centre, utsavBooking.helper.js L151).
  const isEvent = d.type === 'adhyayan' || d.type === 'utsav';
  const event = eventOf(d);
  const away = !!event && event.location !== AT_CENTRE;
  const flat = isFlatStay(d, { isFlatOwner: owner });
  const rule = validate(
    isFood ? 'food' : isTravel ? 'travel' : isEvent ? d.type : 'stay',
    d,
    now,
    owner
  );
  const fix = snap
    ? null
    : rule
      ? isFood
        ? 'Edit meals to continue'
        : isEvent
          ? 'Edit the booking to continue'
          : isTravel
            ? 'Edit the journey to continue'
            : 'Edit the stay to continue'
      : q.lines.length === 0 && !isTravel
        ? 'Nothing to book yet'
        : d.addons.food && !win
          ? 'Meals closed: remove them'
          : d.addons.food && eating.length === 0
            ? 'Choose who needs meals'
            : trips && going.length === 0
              ? 'Choose who needs travel'
              : tripOff
                ? 'Edit travel to continue'
                : null;
  // The real app's words (BookingReviewScreen): the backend books who it can and waitlists the
  // rest, so the button and the note say what is charged now.
  const note =
    rule ??
    (q.awaiting
      ? 'Stays over 9 nights in 30 days wait for approval. Nothing is charged while it waits.'
      : q.waitlisted
        ? isEvent
          ? 'Nothing is charged on the waitlist. A WhatsApp link to pay arrives if a seat frees up.'
          : 'Nothing is charged for a waitlisted stay. A WhatsApp link to pay arrives if an admin confirms it.'
        : q.partWaitlisted
          ? 'The waitlisted portion is not charged yet. A WhatsApp link to pay arrives if an admin confirms it.'
          : null);

  const back = () => (nav.canGoBack() ? nav.back() : nav.replace('/design-lab/v4/book'));
  const pay = () => {
    if (paying.current || !nav.hold()) return;
    paying.current = true;
    countPay();
    const kind: Kind = q.total > 0 ? (payFail ? 'failed' : 'confirmed') : 'received';
    freeze({ draft: plain(useDraft.getState()), q, kind, later: false });
    setBusy(true);
    haptic.light();
    timer.current = setTimeout(() => nav.land(`/design-lab/v4/result?kind=${kind}`), PAY_MS);
  };
  // One tap on Add: the defaults, for everyone, on the days meals are still open.
  const addMeals = () => {
    if (!win || useDraft.getState().addons.food) return;
    haptic.success();
    setAddon('food', { start: win.start, end: win.end, ...MEAL_DEFAULTS, meals: [...MEAL_ORDER] });
  };
  const mealsCard = (
    <MealsAddon d={d} q={q} who={who} win={win} eating={eating} locked={locked} onAdd={addMeals} />
  );
  const travelCard = <TravelAddon d={d} people={people} days={days} locked={locked} />;

  return (
    <FlowPage
      testID="Review page"
      // Through the guard: a double tap on Back pops one page. While paying, Back greys and
      // has no handler, like Edit stay.
      onBack={back}
      backOff={locked}
      // S6-3 item 1: a native nav bar holds the title and the facts; the flow's name heads the
      // stay card instead.
      compact
      title="Review booking"
      caption={`${whenShort(d)} · ${peopleWord(people.length)}`}
      note={note}
      primary={{
        text: q.payLabel,
        fix,
        busy,
        busyText: q.total > 0 ? 'Paying…' : 'Booking…',
        onPress: pay,
      }}
      secondary={
        !locked && !fix && q.total > 0
          ? { text: 'Pay later', onPress: () => nav.push('/design-lab/v4/pay-later') }
          : undefined
      }>
      {/* S6-3 item 4: what is booked, add-ons included, sits together; the offer below lists
          only what is not added yet, and goes when both are added (Expedia add-ons). */}
      <Section testID="Your booking" title="Your booking">
        {isFood ? (
          <FoodSummary d={d} people={people} locked={locked} onEdit={back} />
        ) : isTravel ? (
          <TravelSummary d={d} people={people} locked={locked} onEdit={back} />
        ) : isEvent ? (
          <EventSummary d={d} q={q} people={people} away={away} locked={locked} onEdit={back} />
        ) : (
          <StaySummary d={d} q={q} people={people} flat={flat} locked={locked} onEdit={back} />
        )}
        {d.addons.food ? mealsCard : null}
        {d.addons.trips ? travelCard : null}
      </Section>
      {isEvent ? (
        away ? (
          <Txt testID="No add-ons" v="caption" style={{ paddingHorizontal: 4 }}>
            Add-ons are for bookings at the Research Centre. {event?.name} is in {event?.location}.
          </Txt>
        ) : d.type === 'utsav' ? (
          d.addons.trips ? null : (
            <Section
              testID="Add to your booking"
              title="Add to your booking"
              caption="Optional. Booked together with your Utsav.">
              {travelCard}
            </Section>
          )
        ) : d.addons.food && d.addons.trips ? null : (
          <Section
            testID="Add to your booking"
            title="Add to your booking"
            caption="Optional. Booked together with your shibir.">
            {d.addons.food ? null : mealsCard}
            {d.addons.trips ? null : travelCard}
          </Section>
        )
      ) : isFood || isTravel || (d.addons.food && d.addons.trips) ? null : (
        <Section
          testID="Add to your stay"
          title="Add to your stay"
          caption="Optional. Booked together with your stay.">
          {d.addons.food ? null : mealsCard}
          {d.addons.trips ? null : travelCard}
        </Section>
      )}
      <Charges
        d={d}
        q={q}
        going={isTravel ? people : going}
        mealsPriced={people.some((p) => paysForMeals(d, p, guest))}
      />
    </FlowPage>
  );
}

/* ───────────── cards ───────────── */

function Card({
  testID,
  foot,
  children,
}: {
  testID: string;
  foot?: ReactNode;
  children: ReactNode;
}) {
  const L = useLook();
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
        paddingHorizontal: 20,
        paddingTop: 18,
        paddingBottom: foot ? 16 : 18,
        gap: 14,
      }}>
      {children}
      {foot ? (
        <View
          style={{
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: L.hair,
            paddingTop: 14,
            flexDirection: 'row',
            gap: 8,
          }}>
          {foot}
        </View>
      ) : null}
    </View>
  );
}

/** A heading over a group of cards: "Your booking", "Add to your stay". */
function Section({
  testID,
  title,
  caption,
  children,
}: {
  testID: string;
  title: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <View testID={testID} style={{ gap: 12 }}>
      <View style={{ gap: 2, paddingHorizontal: 4 }}>
        <Txt v="headline" accessibilityRole="header">
          {title}
        </Txt>
        {caption ? <Txt v="caption">{caption}</Txt> : null}
      </View>
      {children}
    </View>
  );
}

/**
 * An item's action (S6-3 item 5): a soft grey pill, 44 tall, a line icon and the words, never
 * small coloured text (Etsy cart, Wolt orders). Two share the row in equal halves.
 */
export function ActionPill({
  text,
  icon,
  onPress,
  disabled,
}: {
  text: string;
  icon: IcoName;
  onPress: () => void;
  disabled?: boolean;
}) {
  const L = useLook();
  const ink = disabled ? L.ink3 : L.ink;
  return (
    <Press
      label={text}
      onPress={onPress}
      disabled={disabled}
      style={{
        flex: 1,
        minHeight: 44,
        paddingHorizontal: 12,
        borderRadius: R.pill,
        borderCurve: 'continuous',
        backgroundColor: L.fill,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
      }}>
      <Ico name={icon} size={18} color={ink} />
      <Txt v="sub" color={ink} numberOfLines={1} style={{ fontFamily: L.sansMedium }}>
        {text}
      </Txt>
    </Press>
  );
}

function Fact({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  const L = useLook();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      <Txt v="sub" style={{ width: wide ? 96 : 84, flexShrink: 0 }}>
        {label}
      </Txt>
      <Txt v="sub" c="ink" style={{ flex: 1, fontFamily: L.sansMedium }}>
        {value}
      </Txt>
    </View>
  );
}

const VERDICT: Record<Verdict, { text: string; icon: IcoName }> = {
  available: { text: 'Available', icon: 'checkmark-circle-outline' },
  waitlist: { text: 'Waitlist', icon: 'time-outline' },
  awaiting: { text: 'Awaiting approval', icon: 'hourglass-outline' },
};

/** The words for one person's waitlist or approval, under their name. */
function heldWhy(l: Line) {
  if (l.reason === 'ROOM_UNAVAILABLE') {
    const room = l.label.split(' · ')[1] ?? '';
    return `Waitlist · No ${room} room left. Confirmed if one frees up.`;
  }
  if (l.reason === 'UTSAV_BOUNDARY') {
    return 'Waitlist · One night next to an Utsav needs an admin to review it. Nothing is charged.';
  }
  if (l.verdict === 'awaiting') return 'Awaiting approval · Over 9 nights in 30 days';
  return VERDICT[l.verdict].text;
}

/**
 * One person on the stay: name left, room right; their own verdict under it when it differs.
 * A split stay (`sides`) is still one row: the name once, each side on its own line under it,
 * with that side's own verdict beneath it.
 */
function StayPerson({
  name,
  room,
  line,
  showVerdict,
  sides,
}: {
  name: string;
  room?: string;
  line?: Line;
  showVerdict: boolean;
  sides?: { id: string; text: string; line: Line }[];
}) {
  const L = useLook();
  const verdict = (l: Line, text: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
      <View style={{ paddingTop: 1 }}>
        <Ico
          name={VERDICT[l.verdict].icon}
          size={15}
          color={l.verdict === 'available' ? L.ink2 : L.accent}
        />
      </View>
      <Txt v="caption" color={l.verdict === 'available' ? L.ink2 : L.ink} style={{ flex: 1 }}>
        {text}
      </Txt>
    </View>
  );
  const status = showVerdict && line ? heldWhy(line) : null;
  return (
    <View
      testID={`Stay ${name}`}
      accessible
      accessibilityLabel={[
        name,
        ...(sides ?? []).flatMap((s) => [s.text, showVerdict ? heldWhy(s.line) : null]),
        room,
        status,
      ]
        .filter(Boolean)
        .join(', ')}
      style={{ gap: 4 }}>
      {sides ? (
        <View style={{ gap: 4 }}>
          <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium }}>
            {name}
          </Txt>
          {sides.map((s) => (
            <View key={s.id} testID={`Stay side ${s.id}`} style={{ gap: 4 }}>
              <Txt v="sub">{s.text}</Txt>
              {showVerdict ? verdict(s.line, heldWhy(s.line)) : null}
            </View>
          ))}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <Txt v="sub" c="ink" style={{ flex: 1, fontFamily: L.sansMedium }}>
            {name}
          </Txt>
          <Txt v="sub" style={{ textAlign: 'right', maxWidth: '55%' }}>
            {room}
          </Txt>
        </View>
      )}
      {!sides && status && line ? verdict(line, status) : null}
    </View>
  );
}

/** "31 Oct–2 Nov is covered by your Diwali Utsav booking." Says for whom when it is not you alone. */
function coveredNote(utsav: string, span: string, who: Person[], people: Person[], d: Draft) {
  const names = who.map((p) => personLabel(d, p, people.indexOf(p)));
  const base = `${span} is covered by`;
  if (who.length === 1 && who[0].id === d.self.id) return `${base} your ${utsav} booking.`;
  const list =
    people.length > 1 && who.length === people.length
      ? 'everyone'
      : and(names.map((n) => (n === 'You' ? 'you' : n)));
  return `${base} the ${utsav} booking for ${list}.`;
}

/** A person's room in words: "AC room", "Non AC room · Ground floor", "No room". */
function roomWord(p: Person, day: boolean) {
  if (day) return p.needRoom === 'yes' ? `${ROOM_WORD[p.room]} room for the day` : 'No room';
  return `${ROOM_WORD[p.room]} room${p.floor === 'SC' ? ` · ${FLOOR_WORD.SC}` : ''}`;
}

/**
 * The stay (S6-3 item 2): the flow's name and the verdict, the dates as one full-width row (no
 * two columns for the rows below to line up with), then one row per person with their room, and
 * their own verdict when not everyone has the same one (item 3: the backend decides per person).
 */
function StaySummary({
  d,
  q,
  people,
  flat,
  locked,
  onEdit,
}: {
  d: Draft;
  q: Quote;
  people: Person[];
  /** S7: in the owner's flat: no rooms, each person's row says My flat. */
  flat: boolean;
  locked: boolean;
  onEdit: () => void;
}) {
  const L = useLook();
  const stay = q.lines.filter((l) => l.section === 'stay' || l.section === 'flat');
  const all = stay.length > 0 && stay.every((l) => l.verdict === stay[0].verdict);
  const v: Verdict = stay.some((l) => l.verdict === 'awaiting')
    ? 'awaiting'
    : stay.some((l) => l.verdict === 'waitlist')
      ? 'waitlist'
      : 'available';
  // Mixed: some have a room, some wait. Each row then says its own verdict.
  const mixed = !all && stay.length > 1;
  const chip = mixed ? { text: 'Some on the waitlist', icon: VERDICT.waitlist.icon } : VERDICT[v];
  const day = d.mode === 'day';
  const covered = flat ? [] : stayCovered(d);
  const booked = flat ? nightsOf(d.start, d.end) : stayNights(d);
  const nights = d.start && d.end && !day ? count(booked, 'night') : null;
  const dates = !d.start
    ? 'No dates yet'
    : day
      ? weekdayShort(d.start)
      : d.end
        ? weekdayRange(d.start, d.end)
        : weekdayShort(d.start);
  const datesSub = day ? 'Day visit' : nights;
  const datesSay =
    d.start && !day && d.end
      ? `Check-in ${weekdayShort(d.start)}, check-out ${weekdayShort(d.end)}, ${nights}`
      : [dates, datesSub].filter(Boolean).join(', ');
  return (
    <Card
      testID="Stay summary"
      foot={
        <ActionPill text="Edit stay" icon="create-outline" onPress={onEdit} disabled={locked} />
      }>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ico name="bed-outline" size={20} color={L.ink2} />
        <Txt v="body" accessibilityRole="header" style={{ flex: 1, fontFamily: L.sansMedium }}>
          Raj Sharan
        </Txt>
        <View
          testID="Verdict"
          accessible
          accessibilityLabel={chip.text}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            minHeight: 28,
            paddingHorizontal: 10,
            borderRadius: R.pill,
            borderCurve: 'continuous',
            backgroundColor: v === 'available' ? L.fill : L.accentTint,
          }}>
          <Ico name={chip.icon} size={14} color={v === 'available' ? L.ink2 : L.accent} />
          <Txt
            v="caption"
            color={v === 'available' ? L.ink2 : L.ink}
            style={{ fontFamily: L.sansMedium }}>
            {chip.text}
          </Txt>
        </View>
      </View>
      <View
        testID="Stay dates"
        accessible
        accessibilityLabel={datesSay}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ico name="calendar-outline" size={20} color={L.ink2} />
        <View style={{ flex: 1, gap: 1 }}>
          <Txt v="headline" style={{ fontVariant: ['tabular-nums'] }}>
            {dates}
          </Txt>
          {datesSub ? <Txt v="caption">{datesSub}</Txt> : null}
        </View>
      </View>
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: L.hair }} />
      <View testID="Stay people" style={{ gap: 12 }}>
        {people.length === 0 ? <Txt v="sub">No one yet</Txt> : null}
        {people.flatMap((p, i) => {
          const mine = stay.filter((l) => l.personId === p.id);
          const name = personLabel(d, p, i);
          // A stay split around an Utsav: one row, the name once, a line for each side.
          if (mine.length > 0 && mine.every((l) => l.span)) {
            return [
              <StayPerson
                key={p.id}
                name={name}
                showVerdict={mixed}
                sides={mine.map((l) => ({
                  id: rangeShort(l.span!.start, l.span!.end),
                  text: `${roomWord(p, day)} · ${rangeShort(l.span!.start, l.span!.end)} · ${count(l.span!.nights, 'night')}`,
                  line: l,
                }))}
              />,
            ];
          }
          return [
            <StayPerson
              key={p.id}
              name={name}
              room={flat ? 'My flat' : roomWord(p, day)}
              line={mine[0]}
              showVerdict={mixed}
            />,
          ];
        })}
        {covered.map((c) => (
          <Txt key={c.utsav.id} testID="Utsav note" v="caption">
            {coveredNote(c.utsav.name, rangeShort(c.utsav.start, c.utsav.end), c.who, people, d)}
          </Txt>
        ))}
      </View>
    </Card>
  );
}

/* ───────────── add-ons ───────────── */

export const mealsWord = (ms: MealKey[]) =>
  and(MEAL_ORDER.filter((m) => ms.includes(m)).map((m) => MEAL_WORD[m])) || 'No meals';
/** "Breakfast and Lunch · Non spicy · Tea at high tea". */
export const choiceWord = (c: MealChoice) =>
  `${mealsWord(c.meals)} · ${SPICE_WORD[c.spice]} · ${c.highTea === 'NONE' ? 'No high tea' : `${TEA_WORD[c.highTea]} at high tea`}`;
export const sameChoice = (a: MealChoice, b: MealChoice) =>
  a.spice === b.spice &&
  a.highTea === b.highTea &&
  MEAL_ORDER.every((m) => a.meals.includes(m) === b.meals.includes(m));

/** One person's own meals on the added card: the name, their choice under it. */
function MealPerson({ name, choice }: { name: string; choice: MealChoice }) {
  const L = useLook();
  return (
    <View
      testID={`Meals ${name}`}
      accessible
      accessibilityLabel={`${name}, ${choiceWord(choice)}`}
      style={{ gap: 2 }}>
      <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium }}>
        {name}
      </Txt>
      <Txt v="caption">{choiceWord(choice)}</Txt>
    </View>
  );
}

/**
 * S7: Raj Prasad's booking, in the stay card's place: the flow's name, the meal days as one
 * full-width row, then each person with their own meals (the dates are shared, docs 05).
 */
/**
 * S9: a shibir or an Utsav: its name and verdict, the dates and place, then each person (with
 * their package for an Utsav). At the Centre an Utsav says its meals come with the package.
 */
function EventSummary({
  d,
  q,
  people,
  away,
  locked,
  onEdit,
}: {
  d: Draft;
  q: Quote;
  people: Person[];
  away: boolean;
  locked: boolean;
  onEdit: () => void;
}) {
  const L = useLook();
  const utsav = d.type === 'utsav';
  const event = eventOf(d);
  const u = utsav ? utsavs.find((x) => x.id === d.utsavId) : undefined;
  const lines = q.lines.filter((l) => l.section === d.type);
  const waits = lines.filter((l) => l.verdict === 'waitlist').length;
  const v: Verdict = lines.length > 0 && waits === lines.length ? 'waitlist' : 'available';
  const chip =
    waits > 0 && v !== 'waitlist'
      ? { text: 'Some on the waitlist', icon: VERDICT.waitlist.icon }
      : VERDICT[v];
  const soft = v === 'available' && waits === 0;
  const icon = bookTiles.find((t) => t.key === d.type)?.icon ?? 'calendar-outline';
  const dates = event ? weekdayRange(event.start, event.end) : 'No dates yet';
  return (
    <Card
      testID={utsav ? 'Utsav summary' : 'Adhyayan summary'}
      foot={
        <ActionPill text="Edit booking" icon="create-outline" onPress={onEdit} disabled={locked} />
      }>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ico name={icon} size={20} color={L.ink2} />
        <Txt v="body" accessibilityRole="header" style={{ flex: 1, fontFamily: L.sansMedium }}>
          {flowTitle(d)}
        </Txt>
        <View
          testID="Verdict"
          accessible
          accessibilityLabel={chip.text}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            minHeight: 28,
            paddingHorizontal: 10,
            borderRadius: R.pill,
            borderCurve: 'continuous',
            backgroundColor: soft ? L.fill : L.accentTint,
          }}>
          <Ico name={chip.icon} size={14} color={soft ? L.ink2 : L.accent} />
          <Txt v="caption" color={soft ? L.ink2 : L.ink} style={{ fontFamily: L.sansMedium }}>
            {chip.text}
          </Txt>
        </View>
      </View>
      <View
        testID="Event dates"
        accessible
        accessibilityLabel={`${event?.name ?? 'Nothing picked'}, ${dates}, ${event?.location ?? ''}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ico name="calendar-outline" size={20} color={L.ink2} />
        <View style={{ flex: 1, gap: 1 }}>
          <Txt v="headline">{event?.name ?? 'Nothing picked'}</Txt>
          <Txt v="caption">
            {dates} · {event?.location}
          </Txt>
        </View>
      </View>
      {utsav && !away ? (
        <View
          testID="Utsav callout"
          accessible
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            padding: 12,
            borderRadius: R.input,
            borderCurve: 'continuous',
            backgroundColor: L.fill,
          }}>
          <Ico name="restaurant-outline" size={18} color={L.ink2} />
          <Txt v="caption" c="ink" style={{ flex: 1 }}>
            Meals on the Utsav days come with the package.
          </Txt>
        </View>
      ) : null}
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: L.hair }} />
      <View testID="Event people" style={{ gap: 12 }}>
        {people.length === 0 ? <Txt v="sub">No one yet</Txt> : null}
        {people.map((p, i) => {
          const name = personLabel(d, p, i);
          const mine = lines.filter((l) => l.personId === p.id);
          const line = mine[0];
          const pick = utsav ? utsavPickOf(d, p) : null;
          const pkgs = pick && u ? u.packages.filter((k) => pick.pkgs.includes(k.key)) : [];
          // Every package (one or two) on its own line under the person, with its price, so
          // one person's line reads like another's (owner, 16 Oct; S9-fix1).
          const each =
            pkgs.length > 0
              ? pkgs.map((k) => {
                  const l = mine.find((x) => x.key.endsWith(`-${k.key}`)) ?? mine[0];
                  const days = k.start && k.end ? rangeShort(k.start, k.end) : null;
                  const cost =
                    l?.verdict === 'waitlist' ? 'Waitlist, ₹0' : rupees(l?.amount ?? k.amount);
                  return [
                    days ? k.name : `${k.name} package`,
                    days,
                    k.noStay ? 'No room' : null,
                    cost,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                })
              : [];
          const extras = pick
            ? [
                pick.byCar === 'yes' && pick.carNo ? `Car ${pick.carNo}` : null,
                pick.seva ? `Seva: ${pick.seva}` : null,
              ].filter(Boolean)
            : [];
          const sub = pick
            ? each.length
              ? extras.join(' · ')
              : ['No package', ...extras].join(' · ')
            : line?.verdict === 'waitlist'
              ? 'On the waitlist. Nothing is charged.'
              : 'A seat is held.';
          const wait = mine.length > 0 && mine.every((l) => l.verdict === 'waitlist');
          return (
            <View
              key={p.id}
              testID={`Event ${name}`}
              accessible
              accessibilityLabel={[name, ...each, sub, wait ? 'Waitlist' : null]
                .filter(Boolean)
                .join(', ')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 1 }}>
                <Txt v="body" style={{ fontFamily: L.sansMedium }}>
                  {name}
                </Txt>
                {each.map((t) => (
                  <Txt key={t} testID="Event package" v="caption" c="ink">
                    {t}
                  </Txt>
                ))}
                {sub ? <Txt v="caption">{sub}</Txt> : null}
              </View>
              {wait ? (
                <Txt v="caption" c="ink" style={{ fontFamily: L.sansMedium }}>
                  Waitlist
                </Txt>
              ) : null}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function FoodSummary({
  d,
  people,
  locked,
  onEdit,
}: {
  d: Draft;
  people: Person[];
  locked: boolean;
  onEdit: () => void;
}) {
  const L = useLook();
  const days = count(mealDaysOf(d.start, d.end), 'day');
  const dates = whenShort(d);
  const choice = (p: Person) => (d.food ? mealChoiceOf(d.food, p.id) : p);
  return (
    <Card
      testID="Food summary"
      foot={
        <ActionPill text="Edit meals" icon="create-outline" onPress={onEdit} disabled={locked} />
      }>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ico name="restaurant-outline" size={20} color={L.ink2} />
        <Txt v="body" accessibilityRole="header" style={{ flex: 1, fontFamily: L.sansMedium }}>
          {flowTitle(d)}
        </Txt>
      </View>
      <View
        testID="Food dates"
        accessible
        accessibilityLabel={`${dates}, ${days}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ico name="calendar-outline" size={20} color={L.ink2} />
        <View style={{ flex: 1, gap: 1 }}>
          <Txt v="headline" style={{ fontVariant: ['tabular-nums'] }}>
            {dates}
          </Txt>
          <Txt v="caption">{days}</Txt>
        </View>
      </View>
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: L.hair }} />
      <View testID="Food people" style={{ gap: 12 }}>
        {people.length === 0 ? <Txt v="sub">No one yet</Txt> : null}
        {people.map((p, i) => (
          <MealPerson key={p.id} name={personLabel(d, p, i)} choice={choice(p)} />
        ))}
      </View>
    </Card>
  );
}

/** A Travel tab booking on Review: each journey (who, the day and route, luggage and car) and
 * the return. */
function TravelSummary({
  d,
  people,
  locked,
  onEdit,
}: {
  d: Draft;
  people: Person[];
  locked: boolean;
  onEdit: () => void;
}) {
  const L = useLook();
  const shared = d.travel?.shared ?? newTrip(d.start ?? '');
  const trips: Record<string, Trip> = Object.fromEntries(
    people.map((p) => [p.id, { ...(d.travel?.per?.[p.id] ?? shared), date: d.start ?? '' }])
  );
  const back = backTripOf(d);
  return (
    <Card
      testID="Travel summary"
      foot={
        <ActionPill text="Edit journey" icon="create-outline" onPress={onEdit} disabled={locked} />
      }>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ico name="car-outline" size={20} color={L.ink2} />
        <Txt v="body" accessibilityRole="header" style={{ flex: 1, fontFamily: L.sansMedium }}>
          {flowTitle(d)}
        </Txt>
      </View>
      {people.length === 0 ? <Txt v="sub">No one yet</Txt> : null}
      {journeys(people, trips).map(({ who, t }) => {
        const names = who.map((p) => personLabel(d, p, people.indexOf(p))).join(', ');
        return (
          <View key={who[0].id} testID={`Trip ${names}`} style={{ gap: 2 }}>
            <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium }}>
              {names}
            </Txt>
            <Txt v="caption">{tripLine(t)}</Txt>
            <Txt v="caption">{tripExtra(t)}</Txt>
          </View>
        );
      })}
      {back ? (
        <View testID="Trip return" style={{ gap: 2 }}>
          <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium }}>
            Return
          </Txt>
          <Txt v="caption">{tripLine(back)}</Txt>
          <Txt v="caption">{tripExtra(back)}</Txt>
        </View>
      ) : null}
    </Card>
  );
}

/** An add-on's name and line icon, with its amount on the right. */
function AddonHead({ icon, title, right }: { icon: IcoName; title: string; right?: string }) {
  const L = useLook();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Ico name={icon} size={20} color={L.ink2} />
      <Txt v="body" style={{ flex: 1, fontFamily: L.sansMedium }}>
        {title}
      </Txt>
      {right ? (
        <Txt v="body" style={{ fontVariant: ['tabular-nums'] }}>
          {right}
        </Txt>
      ) : null}
    </View>
  );
}

/** Change and Remove under an added add-on: two soft pills, the words naming the add-on. */
function AddonFoot({
  what,
  locked,
  onChange,
  onRemove,
}: {
  what: string;
  locked: boolean;
  onChange: () => void;
  onRemove: () => void;
}) {
  return (
    <>
      <ActionPill
        text={`Change ${what}`}
        icon="create-outline"
        disabled={locked}
        onPress={onChange}
      />
      <ActionPill
        text={`Remove ${what}`}
        icon="trash-outline"
        disabled={locked}
        onPress={onRemove}
      />
    </>
  );
}

/** A card for an add-on not added yet: a white row like the stay card, with no dashes. */
function AddonRow({ testID, children }: { testID: string; children: ReactNode }) {
  const L = useLook();
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
        flexDirection: 'row',
        alignItems: 'center',
      }}>
      {children}
    </View>
  );
}

const rowBody = {
  flex: 1,
  minHeight: 72,
  paddingLeft: 20,
  paddingVertical: 14,
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 12,
};

/**
 * Meals. Not added: two targets side by side. Add (on the right) adds the defaults in one tap;
 * a tap anywhere else opens the sheet to choose. Added: what was added, with Change and Remove.
 */
function MealsAddon({
  d,
  q,
  who,
  win,
  eating,
  locked,
  onAdd,
}: {
  d: Draft;
  q: Quote;
  who: ReturnType<typeof useWho>;
  win: { start: DayKey; end: DayKey } | null;
  eating: string[];
  locked: boolean;
  onAdd: () => void;
}) {
  const L = useLook();
  const food = d.addons.food;
  const open = () => nav.push('/design-lab/v4/add-meals');
  const guest = who.resStatus === 'GUEST';
  // S6-3 item 7: a price shows only when someone on the booking pays for meals (a guest, or
  // you with Guest status). Mumukshus eat free, so their meals show no price and no "Free".
  const priced = attendees(d).some((p) => paysForMeals(d, p, guest));
  if (food) {
    const cost = q.lines.filter((l) => l.section === 'food').reduce((t, l) => t + l.amount, 0);
    const days = mealDaysOf(food.start, food.end);
    const people = attendees(d);
    const eaters = people.filter((p) => eating.includes(p.id));
    // Item 6: when someone has their own meals, each person's choice shows on its own row.
    const own = eaters.some((p) => food.per?.[p.id]);
    return (
      <Card
        testID="Meals add-on"
        foot={
          <AddonFoot
            what="meals"
            locked={locked}
            onChange={open}
            onRemove={() => {
              haptic.light();
              useDraft.getState().setAddon('food', undefined);
            }}
          />
        }>
        <View testID="Meals summary" style={{ gap: 12 }}>
          <AddonHead
            icon="restaurant-outline"
            title="Meals"
            right={priced ? (cost > 0 ? rupees(cost) : 'Free') : undefined}
          />
          <View style={{ gap: 10 }}>
            <Fact
              label="Days"
              value={`${weekdayRange(food.start, food.end)} · ${count(days, 'day')}`}
            />
            {own ? (
              eaters.map((p) => (
                <MealPerson
                  key={p.id}
                  name={personLabel(d, p, people.indexOf(p))}
                  choice={mealChoiceOf(food, p.id)}
                />
              ))
            ) : (
              <>
                <Fact
                  label="Meals"
                  value={`${mealsWord(food.meals)} · ${SPICE_WORD[food.spice]}`}
                />
                <Fact label="High tea" value={TEA_WORD[food.highTea]} />
                <Fact label="For" value={namesOf(d, eating)} />
              </>
            )}
          </View>
        </View>
      </Card>
    );
  }
  if (!win) {
    const reason = 'Meals close at 11 AM the day before. None are left for these dates.';
    return (
      <AddonRow testID="Meals add-on">
        <View
          testID="Add meals"
          accessible
          accessibilityLabel={`Add meals, ${reason}`}
          accessibilityState={{ disabled: true }}
          style={[rowBody, { paddingRight: 20 }]}>
          <Ico name="restaurant-outline" size={20} color={L.ink3} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="body" c="ink3" style={{ fontFamily: L.sansMedium }}>
              Meals
            </Txt>
            <Txt v="caption">{reason}</Txt>
          </View>
        </View>
      </AddonRow>
    );
  }
  // What one tap adds, priced by the quote: guests pay, Mumukshus eat free (the backend's rule).
  const all = quote(
    { ...d, addons: { food: { start: win.start, end: win.end, ...MEAL_DEFAULTS } } },
    who
  )
    .lines.filter((l) => l.section === 'food')
    .reduce((t, l) => t + l.amount, 0);
  const sub = priced
    ? `Breakfast, lunch and dinner · ${all > 0 ? rupees(all) : 'No charge'}`
    : 'Breakfast, lunch and dinner';
  return (
    <AddonRow testID="Meals add-on">
      <Press
        testID="Meals"
        label={`Meals, ${sub}`}
        hint="Opens the meal choices"
        disabled={locked}
        scaleTo={0.99}
        onPress={open}
        style={rowBody}>
        <Ico name="restaurant-outline" size={20} color={L.ink2} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="body" style={{ fontFamily: L.sansMedium }}>
            Meals
          </Txt>
          <Txt v="caption" style={{ fontVariant: ['tabular-nums'] }}>
            {sub}
          </Txt>
        </View>
      </Press>
      {/* A sibling of the row, not inside it: neither tap can fire the other. */}
      <Press
        label="Add meals"
        hint="Adds breakfast, lunch and dinner for everyone, Regular spice, no high tea"
        disabled={locked}
        onPress={onAdd}
        style={{
          height: 72,
          paddingLeft: 8,
          paddingRight: 16,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <View
          style={{
            height: 36,
            paddingHorizontal: 18,
            borderRadius: R.pill,
            borderCurve: 'continuous',
            // Grey while it pays, like a blocked Btn, so it never looks tappable. A colour swap,
            // not opacity: opacity makes a stacking context, and toggling it moves the label to
            // a new native parent, which crashed Fabric on Android mid-transition.
            backgroundColor: locked ? L.fill : L.accentTint,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Txt v="sub" color={locked ? L.ink3 : L.accent} style={{ fontFamily: L.sansMedium }}>
            Add
          </Txt>
        </View>
      </Press>
    </AddonRow>
  );
}

/**
 * Travel. It has no one-tap Add: a journey needs a pickup, a drop and the luggage, which have
 * no defaults. The row opens the sheet. Added: each person's journey, with Change and Remove.
 */
/** The people going, grouped by journey, in booking order. People who share one are listed together. */
function journeys(going: Person[], trips: Record<string, Trip>) {
  const out: { who: Person[]; t: Trip }[] = [];
  for (const p of going) {
    const g = out.find((x) => sameTrip(x.t, trips[p.id]));
    if (g) g.who.push(p);
    else out.push({ who: [p], t: trips[p.id] });
  }
  return out;
}

function TravelAddon({
  d,
  people,
  days,
  locked,
}: {
  d: Draft;
  people: Person[];
  days: DayKey[];
  locked: boolean;
}) {
  const L = useLook();
  const trips = d.addons.trips;
  const open = () => nav.push('/design-lab/v4/add-travel');
  if (trips) {
    const going = people.filter((p) => trips[p.id]);
    return (
      <Card
        testID="Travel add-on"
        foot={
          <AddonFoot
            what="travel"
            locked={locked}
            onChange={open}
            onRemove={() => {
              haptic.light();
              useDraft.getState().setAddon('trips', undefined);
              useDraft.getState().setAddon('tripShared', undefined);
              useDraft.getState().setAddon('tripBack', undefined);
            }}
          />
        }>
        <View testID="Travel summary" style={{ gap: 14 }}>
          <AddonHead icon="car-outline" title="Travel" />
          {going.length === 0 ? (
            <Txt v="sub" color={L.danger}>
              No one on this booking has a journey. Change travel, or remove it.
            </Txt>
          ) : null}
          {journeys(going, trips).map(({ who, t }) => {
            const issue = tripRule(t, days);
            const names = who.map((p) => personLabel(d, p, people.indexOf(p))).join(', ');
            return (
              <View key={who[0].id} testID={`Trip ${names}`} style={{ gap: 2 }}>
                <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium }}>
                  {names}
                </Txt>
                <Txt v="caption">{tripLine(t)}</Txt>
                <Txt v="caption" color={issue ? L.danger : undefined}>
                  {issue ?? tripExtra(t)}
                </Txt>
              </View>
            );
          })}
          {d.addons.tripBack ? (
            <View testID="Trip return" style={{ gap: 2 }}>
              <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium }}>
                Return
              </Txt>
              <Txt v="caption">{tripLine(d.addons.tripBack.trip)}</Txt>
              <Txt v="caption">{tripExtra(d.addons.tripBack.trip)}</Txt>
            </View>
          ) : null}
        </View>
      </Card>
    );
  }
  return (
    <AddonRow testID="Travel add-on">
      <Press
        label="Add travel"
        hint="Pickup and drop"
        disabled={locked}
        scaleTo={0.99}
        onPress={open}
        style={[rowBody, { paddingRight: 20 }]}>
        <Ico name="car-outline" size={20} color={L.ink2} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="body" style={{ fontFamily: L.sansMedium }}>
            Travel
          </Txt>
          <Txt v="caption">Pickup and drop</Txt>
        </View>
        <Ico name="chevron-forward" size={18} color={L.ink3} />
      </Press>
    </AddonRow>
  );
}

/* ───────────── charges ───────────── */

/**
 * What is charged, grouped. S6-3 item 7: when no one on the booking pays for meals, the meals
 * lines are left out (the Meals card shows what was added); with a guest they show, free ones
 * included, so the guest's amount reads against the others'.
 */
function Charges({
  d,
  q,
  going,
  mealsPriced,
}: {
  d: Draft;
  q: Quote;
  going: Person[];
  mealsPriced: boolean;
}) {
  const L = useLook();
  // A Travel tab booking costs nothing now and has no fare yet: one "Pay later" line, no ₹0 rows
  // per traveller and no ₹0 total (owner, 23 Oct: "Free" beside "Pay later" contradicted it).
  const travelOnly = d.type === 'travel';
  const groups: { name: string; lines: Line[] }[] = [];
  q.lines.forEach((l) => {
    if (travelOnly) return;
    if (l.section === 'food' && !mealsPriced) return;
    const name = SECTION[l.section];
    const g = groups.find((x) => x.name === name);
    if (g) g.lines.push(l);
    else groups.push({ name, lines: [l] });
  });
  const people = attendees(d);
  const riders = going.map((p) => personLabel(d, p, people.indexOf(p)));
  const labelled = groups.length > 1;
  return (
    <View
      testID="Charges"
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
        padding: 20,
        gap: 16,
      }}>
      <Txt v="headline" accessibilityRole="header">
        Charges
      </Txt>
      {groups.map((g) => (
        <View key={g.name} style={{ gap: 12 }}>
          {labelled ? (
            <Txt v="caption" style={{ fontFamily: L.sansMedium }}>
              {g.name}
            </Txt>
          ) : null}
          {g.lines.map((l) => (
            <ChargeRow key={l.key} l={l} />
          ))}
        </View>
      ))}
      {riders.length ? (
        <View
          testID="Charge Travel"
          accessible
          accessibilityLabel={`Travel for ${and(riders)}, pay later. Staff set the fare, then you pay for it here.`}
          style={{ gap: 2 }}>
          {/* Owner, 23 Oct: a price column with nothing in it read as missing. Docs 06: the
              booking has no charge; staff set the fare when they move it to payment. */}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
            <Txt v="body" style={{ flex: 1, fontFamily: L.sansMedium }}>
              Travel
            </Txt>
            <Txt v="body" c="ink2" style={{ fontFamily: L.sansMedium }}>
              Pay later
            </Txt>
          </View>
          <Txt v="caption">Staff set the fare, then you pay for it here.</Txt>
        </View>
      ) : null}
      {travelOnly ? null : (
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: L.hair }} />
      )}
      {travelOnly ? null : q.credit > 0 ? (
        <View style={{ gap: 10 }}>
          <SumRow testID="Subtotal" label="Subtotal" value={rupees(q.subtotal)} />
          {q.creditLines.map((c) => (
            <SumRow key={c.label} testID="Credit" label={c.label} value={rupees(-c.amount)} />
          ))}
        </View>
      ) : null}
      {travelOnly ? null : (
        <View
          testID="Total row"
          accessible
          accessibilityLabel={`Total, ${rupees(q.total)}`}
          style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
          <Txt v="headline" style={{ flex: 1, fontSize: 19, lineHeight: 24 }}>
            Total
          </Txt>
          <Txt
            testID="Review total"
            v="headline"
            style={{ fontSize: 19, lineHeight: 24, fontVariant: ['tabular-nums'] }}>
            {rupees(q.total)}
          </Txt>
        </View>
      )}
      {!travelOnly && q.credit > 0 ? (
        <Txt v="caption">Your credits have been applied automatically.</Txt>
      ) : null}
    </View>
  );
}

function SumRow({ testID, label, value }: { testID: string; label: string; value: string }) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
      <Txt v="sub" style={{ flex: 1 }}>
        {label}
      </Txt>
      <Txt v="sub" c="ink" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Txt>
    </View>
  );
}

/** One person's charge: who, what, and the amount. A waitlisted charge shows ₹0 with its price
 * struck under it; a free one says Free. */
function ChargeRow({ l }: { l: Line }) {
  const L = useLook();
  const [name, ...rest] = l.label.split(' · ');
  const wait =
    l.verdict === 'awaiting' ? 'Awaiting approval' : l.verdict === 'waitlist' ? 'Waitlist' : '';
  const amount = l.amount === 0 && !l.struck ? 'Free' : rupees(l.amount);
  return (
    <View
      testID={`Charge ${l.label}`}
      accessible
      accessibilityLabel={`${l.label}, ${l.struck ? `was ${rupees(l.struck)}, ` : ''}${amount}${wait ? `, ${wait}` : ''}`}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="body" style={{ fontFamily: L.sansMedium }}>
          {name}
        </Txt>
        <Txt v="caption">{[rest.join(' · '), wait].filter(Boolean).join(' · ')}</Txt>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Txt v="body" style={{ fontVariant: ['tabular-nums'] }}>
          {amount}
        </Txt>
        {l.struck ? (
          <Txt
            v="caption"
            c="ink3"
            style={{ textDecorationLine: 'line-through', fontVariant: ['tabular-nums'] }}>
            {rupees(l.struck)}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

/* ───────────── sheets: shared parts ───────────── */

/**
 * A full-height sheet: Close and a title, a scroll body, and a bar with the button. A step
 * inside the sheet (`back`) shows a back button in place of Close and starts at its own top;
 * coming back to a page returns it to where the member left it.
 */
export function SheetFrame({
  testID,
  title,
  caption,
  bar,
  back,
  stepKey,
  depth,
  children,
}: {
  testID: string;
  title: string;
  caption: string;
  bar?: ReactNode;
  /** A step inside the sheet: a back button (its label) in place of Close. */
  back?: { label: string; onPress: () => void };
  /** Names the page, so each page keeps its own scroll place. Default: the back label. */
  stepKey?: string;
  /** How deep the page is (0 the sheet's first page). Deeper slides in from the right. */
  depth?: number;
  children: ReactNode;
}) {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const scrollId = `${testID.replace(/ sheet$/, '')} scroll`;
  const page = stepKey ?? back?.label ?? 'list';
  // Owner, 23 Oct: a new page of the sheet "just opens, very abrupt". Deeper pages slide in
  // from the right and the way back from the left, as a pushed screen does; Reduce Motion makes
  // it a cut (Reanimated follows the system setting).
  const level = depth ?? (back ? 1 : 0);
  const [last, setLast] = useState({ page, level, dir: 0 });
  if (last.page !== page) setLast({ page, level, dir: level >= last.level ? 1 : -1 });
  const dir = last.page === page ? last.dir : level >= last.level ? 1 : -1;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<Record<string, number>>({});
  const placed = useRef<string | null>(null);
  return (
    // Not collapsable: see AddSomeone (react-native-screens finds the ScrollView among the first views).
    <View testID={testID} collapsable={false} style={{ flex: 1 }}>
      <View
        collapsable={false}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 20,
          paddingTop: 24,
          paddingBottom: 12,
        }}>
        {back ? (
          <CircleBtn icon="chevron-back" label={back.label} size={44} onPress={back.onPress} />
        ) : (
          <CircleBtn icon="close" label="Close" size={44} onPress={() => nav.back()} />
        )}
        <View style={{ flex: 1 }}>
          <Txt v="headline" accessibilityRole="header" style={{ fontSize: 19, lineHeight: 24 }}>
            {title}
          </Txt>
          <Txt v="caption" numberOfLines={1}>
            {caption}
          </Txt>
        </View>
      </View>
      <View collapsable={false} style={{ flex: 1, overflow: 'hidden' }}>
        <Animated.View
          collapsable={false}
          key={`${scrollId} ${page}`}
          entering={
            dir === 0
              ? undefined
              : (dir > 0 ? SlideInRight : SlideInLeft).duration(320).easing(EASE)
          }
          exiting={FadeOut.duration(140)}
          style={{ flex: 1 }}>
          <ScrollView
            // A new key per page: a page mounts at its top, then goes back to its kept offset.
            key={`${scrollId} ${page}`}
            ref={scroller}
            testID={scrollId}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            scrollEventThrottle={64}
            onScroll={(e) => (offsets.current[page] = Math.round(e.nativeEvent.contentOffset.y))}
            onContentSizeChange={() => {
              if (placed.current === page) return;
              placed.current = page;
              const y = offsets.current[page];
              if (y) scroller.current?.scrollTo({ y, animated: false });
            }}
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 8,
              paddingBottom: 24,
              gap: 24,
            }}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
      {bar ? (
        <View
          testID={`${testID.replace(/ sheet$/, '')} bar`}
          style={{
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
            gap: 8,
            backgroundColor: L.card,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: L.hair,
          }}>
          {bar}
        </View>
      ) : (
        <View style={{ height: insets.bottom }} />
      )}
    </View>
  );
}

/* ───────────── Add meals (full-height sheet) ───────────── */

/** The meal, spice and high-tea pickers: the same three groups for everyone and for one person. */
function MealChoiceGroups({
  choice,
  priced,
  onChange,
}: {
  choice: MealChoice;
  priced: boolean;
  onChange: (c: MealChoice) => void;
}) {
  return (
    <>
      <Group title="Which meals?">
        {MEAL_ORDER.map((m, i) => (
          <PickRow
            key={m}
            first={i === 0}
            role="checkbox"
            title={MEAL_WORD[m]}
            // Item 7: a price only when someone on the booking pays for meals.
            sub={priced ? `${rupees(PRICE.guestMeal[m])} a day for a guest` : undefined}
            on={choice.meals.includes(m)}
            onPress={() => onChange({ ...choice, meals: toggle(choice.meals, m) })}
          />
        ))}
      </Group>
      <Group title="Spice">
        {(['regular', 'nonspicy'] as SpiceKey[]).map((s, i) => (
          <PickRow
            key={s}
            first={i === 0}
            role="radio"
            title={SPICE_WORD[s]}
            on={choice.spice === s}
            onPress={() => onChange({ ...choice, spice: s })}
          />
        ))}
      </Group>
      <Group title="High tea">
        {(['TEA', 'COFFEE', 'NONE'] as HighTeaKey[]).map((t, i) => (
          <PickRow
            key={t}
            first={i === 0}
            role="radio"
            title={TEA_WORD[t]}
            on={choice.highTea === t}
            onPress={() => onChange({ ...choice, highTea: t })}
          />
        ))}
      </Group>
    </>
  );
}

/**
 * Raj Prasad for the stay's days: who, which meals, spice, high tea. Everyone shares one set of
 * choices; "Each person" opens one person's own choices as a step in the sheet (the backend
 * keeps meals, spice and high tea per person; the days are the same for all). Choices stay in
 * the sheet until Add meals; Close drops them. Route: /design-lab/v4/add-meals.
 */
export function AddMealsSheet() {
  const L = useLook();
  const d = useDraft();
  const who = useWho();
  const now = useLab((s) => s.now);
  const people = attendees(d);
  const win = foodWindow(d, now);
  const had = d.addons.food;
  const [meals, setMeals] = useState<MealKey[]>(had?.meals ?? [...MEAL_ORDER]);
  const [spice, setSpice] = useState<SpiceKey>(had?.spice ?? 'regular');
  const [highTea, setHighTea] = useState<HighTeaKey>(had?.highTea ?? 'NONE');
  const [forIds, setFor] = useState<string[]>(() => had?.for ?? people.map((p) => p.id));
  const [per, setPer] = useState<Record<string, MealChoice>>(() => had?.per ?? {});
  const [step, setStep] = useState<string | null>(null);
  const done = useRef(false);

  // Android back on a person's step returns to the list, not out of the sheet.
  useEffect(() => {
    if (!step) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(null);
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const guest = who.resStatus === 'GUEST';
  const priced = people.some((p) => paysForMeals(d, p, guest));
  const eaters = people.filter((p) => forIds.includes(p.id));
  const ids = eaters.map((p) => p.id);
  const picked = MEAL_ORDER.filter((m) => meals.includes(m));
  const shared: MealChoice = { meals: picked, spice, highTea };
  const own = (id: string): MealChoice => per[id] ?? shared;
  // Keep a person's own choice only when it differs from everyone's.
  const kept: Record<string, MealChoice> = Object.fromEntries(
    ids
      .filter((id) => per[id] && !sameChoice(per[id], shared))
      .map((id) => [id, { ...per[id], meals: MEAL_ORDER.filter((m) => per[id].meals.includes(m)) }])
  );
  const next: AddonFood | null = win
    ? {
        start: win.start,
        end: win.end,
        ...shared,
        for: ids,
        ...(Object.keys(kept).length ? { per: kept } : {}),
      }
    : null;
  // Prices from the quote: who pays is the backend's rule (guests pay, Mumukshus eat free).
  const pricedLines = (f: AddonFood) =>
    quote({ ...d, addons: { food: f } }, who).lines.filter((l) => l.section === 'food');
  const all = win
    ? pricedLines({ start: win.start, end: win.end, meals: MEAL_ORDER, spice, highTea })
    : [];
  const pays = (id: string) => (all.find((l) => l.key === `food-${id}`)?.amount ?? 0) > 0;
  const nextLines = next ? pricedLines(next) : [];
  const cost = nextLines.reduce((t, l) => t + l.amount, 0);
  const days = win ? mealDaysOf(win.start, win.end) : 0;
  const nameOf = (id: string) => {
    const i = people.findIndex((p) => p.id === id);
    return i < 0 ? '' : personLabel(d, people[i], i);
  };
  const empty = eaters.find((p) => own(p.id).meals.length === 0);

  const fix = !win
    ? 'No meal days left'
    : picked.length === 0
      ? 'Pick at least one meal'
      : ids.length === 0
        ? 'Choose who needs meals'
        : empty
          ? `Pick a meal for ${nameOf(empty.id)}`
          : null;
  const save = () => {
    if (done.current || !next) return;
    done.current = true;
    haptic.success();
    d.setAddon('food', next);
    nav.back();
  };
  const remove = () => {
    if (done.current) return;
    done.current = true;
    d.setAddon('food', undefined);
    nav.back();
  };

  if (step && win) {
    const name = nameOf(step);
    const mine = own(step);
    const differs = !sameChoice(mine, shared);
    const theirs = nextLines.find((l) => l.key === `food-${step}`)?.amount ?? 0;
    const back = () => setStep(null);
    return (
      <SheetFrame
        testID="Add meals sheet"
        title={name === 'You' ? 'Meals for you' : `Meals for ${name}`}
        caption={weekdayRange(win.start, win.end)}
        back={{ label: 'Back to all meals', onPress: back }}
        stepKey={`meals ${step}`}
        bar={
          <>
            {priced && pays(step) ? (
              <Txt testID="Person meals cost" v="caption" center>
                {`${rupees(theirs)} for ${count(days, 'day')}.`}
              </Txt>
            ) : null}
            <Btn
              text="Done"
              fix={mine.meals.length === 0 ? 'Pick at least one meal' : null}
              onPress={back}
            />
            {differs ? (
              <View style={{ alignItems: 'center' }}>
                <LinkBtn
                  text="Same as everyone"
                  onPress={() => {
                    haptic.light();
                    setPer(({ [step]: _drop, ...rest }) => rest);
                  }}
                />
              </View>
            ) : null}
          </>
        }>
        <MealChoiceGroups
          choice={mine}
          priced={priced && pays(step)}
          onChange={(c) => setPer({ ...per, [step]: c })}
        />
      </SheetFrame>
    );
  }

  return (
    <SheetFrame
      testID="Add meals sheet"
      title="Raj Prasad"
      caption={
        win
          ? `Meals during your stay · ${weekdayRange(win.start, win.end)}`
          : 'Meals during your stay'
      }
      bar={
        <>
          <Txt testID="Meals cost" v="caption" center style={{ fontVariant: ['tabular-nums'] }}>
            {!win
              ? 'Meals close at 11 AM the day before.'
              : !priced
                ? `Meals for ${count(days, 'day')}.`
                : cost > 0
                  ? `${rupees(cost)} for ${count(days, 'day')}. Meals are charged only for guests.`
                  : `No charge for ${count(days, 'day')}. Meals are charged only for guests.`}
          </Txt>
          <Btn text={had ? 'Save meals' : 'Add meals to stay'} fix={fix} onPress={save} />
          {had ? (
            <View style={{ alignItems: 'center' }}>
              <LinkBtn text="Remove meals" color={L.danger} onPress={remove} />
            </View>
          ) : null}
        </>
      }>
      {win && d.start && win.start !== d.start ? (
        <Txt v="caption">
          {`Meals close at 11 AM the day before, so they start on ${weekdayShort(win.start)}.`}
        </Txt>
      ) : null}
      {people.length > 1 ? (
        <Group title="Who needs meals?">
          {people.map((p, i) => (
            <PickRow
              key={p.id}
              first={i === 0}
              role="checkbox"
              title={personLabel(d, p, i)}
              sub={priced ? (pays(p.id) ? 'Pays for meals' : 'Meals are free') : undefined}
              on={forIds.includes(p.id)}
              onPress={() => setFor(toggle(forIds, p.id))}
            />
          ))}
        </Group>
      ) : null}
      {eaters.length > 1 ? (
        <Txt testID="Meals for everyone" v="caption">
          These are for everyone. Change them for one person under Each person.
        </Txt>
      ) : null}
      <MealChoiceGroups
        choice={shared}
        priced={priced}
        onChange={(c) => {
          setMeals(c.meals);
          setSpice(c.spice);
          setHighTea(c.highTea);
        }}
      />
      {eaters.length > 1 && win ? (
        <Group title="Each person">
          {eaters.map((p, i) => {
            const name = personLabel(d, p, people.indexOf(p));
            const mine = own(p.id);
            const sub =
              mine.meals.length === 0
                ? 'No meals picked'
                : sameChoice(mine, shared)
                  ? 'Same as everyone'
                  : choiceWord(mine);
            return (
              <Press
                key={p.id}
                testID={`Meals for ${name}`}
                label={`Meals for ${name}, ${sub}`}
                hint="Opens this person's meal choices"
                scaleTo={0.99}
                onPress={() => {
                  haptic.select();
                  setStep(p.id);
                }}
                style={{
                  minHeight: 60,
                  paddingHorizontal: 20,
                  paddingVertical: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 14,
                  borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
                  borderTopColor: L.hair,
                }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="body" style={{ fontFamily: L.sansMedium }}>
                    {name}
                  </Txt>
                  <Txt v="caption" color={mine.meals.length === 0 ? L.danger : undefined}>
                    {sub}
                  </Txt>
                </View>
                <Ico name="chevron-forward" size={18} color={L.ink3} />
              </Press>
            );
          })}
        </Group>
      ) : null}
    </SheetFrame>
  );
}

/* ───────────── Add travel (full-height sheet) ───────────── */

/** Luggage, car and time: a finished journey's second line. */
const tripExtra = (t: Trip) =>
  [
    LUGGAGE_WORD(t.luggage),
    t.carType === 'full' ? `Full car for ${t.fullCount}` : 'Regular car',
    t.arrival ? timeWord(t.arrival) : null,
  ]
    .filter(Boolean)
    .join(' · ');

/** The page the travel sheet shows: null is page one (who, the day, the journey for everyone,
 * each person); an id is that person's own journey, and `end` its list of points. EVERYONE with
 * an `end` is the shared journey's list of points. */
type TravelStep = { id: string; end?: End } | null;
const EVERYONE = '*';
/** The return journey's pages in the travel sheet. */
const BACK = '~return';
const WAYS = [
  { key: 'one' as const, text: 'One way' },
  { key: 'return' as const, text: 'Return' },
];

/**
 * Raj Pravas. S6-4 (owner: "set location once and it applies for everyone and if i want
 * different location for someone i should be able to modify theirs only"): page one holds who
 * travels, the day as a strip of the stay's days, and ONE journey that applies to everyone, filled
 * in place. "Each person" lists everyone as "Same as everyone" or their own journey; a row opens
 * that person's journey as a page of the sheet, where "Same as everyone" puts them back. Pickup
 * and drop open their points as a page. Nothing asks about the Adhyayan: it is set at save from
 * your confirmed Adhyayan bookings. Everyone on the booking can have travel: you (with Guest
 * status too), Mumukshus and guests. Choices stay here until Add travel; Close drops them. Route:
 * /design-lab/v4/add-travel.
 */
export function AddTravelSheet() {
  const L = useLook();
  const d = useDraft();
  const now = useLab((s) => s.now);
  const people = attendees(d);
  const can = people;
  const days = tripDays(d, now);
  const stay = {
    start: d.start ?? days[0] ?? '',
    end: (d.mode === 'day' || !d.end ? d.start : d.end) ?? days[days.length - 1] ?? '',
  };
  const had = d.addons.trips;
  const hadShared = d.addons.tripShared ?? (had ? Object.values(had)[0] : undefined);
  // One date for every journey: the backend's travel add-on takes a single date for the group
  // (mumukshuBooking checkTravelAvailability reads details.date once).
  const [date, setDate] = useState<DayKey | ''>(() => hadShared?.date ?? days[0] ?? '');
  // Everyone who can travel starts ticked, on the first stay day, dropped at the Centre.
  const [ids, setIds] = useState<string[]>(() =>
    can.filter((p) => !had || had[p.id]).map((p) => p.id)
  );
  const [shared, setShared] = useState<Trip>(() => hadShared ?? newTrip(days[0] ?? ''));
  const [per, setPer] = useState<Record<string, Trip>>(() =>
    had && hadShared ? prune(had, hadShared) : {}
  );
  const [step, setStep] = useState<TravelStep>(null);
  // The return (owner, 23 Oct): one journey back for everyone, on its own day, the way there
  // reversed until changed. Default day: check-out.
  const hadBack = d.addons.tripBack;
  const [way, setWay] = useState<'one' | 'return'>(() => (hadBack ? 'return' : 'one'));
  const [backDate, setBackDate] = useState<DayKey | ''>(() => hadBack?.date ?? stay.end ?? '');
  const [backOwn, setBackOwn] = useState<Trip | null>(() => hadBack?.trip ?? null);
  const done = useRef(false);

  // Android back walks the sheet's pages: points → journey (or page one) → page one, then out.
  useEffect(() => {
    if (!step) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(step.end && step.id !== EVERYONE ? { id: step.id } : null);
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const label = (p: Person) => personLabel(d, p, people.indexOf(p));
  const chosen = can.filter((p) => ids.includes(p.id));
  const multi = chosen.length > 1;
  // With one traveller there is no "Each person": their journey is the one on page one.
  const own = (id: string) => (multi && per[id]) || shared;
  const isOwn = (id: string) => multi && !!per[id];
  const setOwn = (id: string, t: Trip) =>
    setPer(({ [id]: _drop, ...rest }) => (sameTrip(t, shared) ? rest : { ...rest, [id]: t }));
  const changeShared = (t: Trip) => {
    setShared(t);
    setPer(prune(per, t));
  };
  // A new day moves the shared journey and every own journey, and clears a point the day does
  // not have (an Utsav day has its own points).
  const pickDate = (k: DayKey) => {
    const s = retime(shared, k);
    setDate(k);
    // The return is never before the way there.
    if (backDate && backDate < k) setBackDate(k);
    setShared(s);
    setPer(prune(Object.fromEntries(Object.entries(per).map(([id, t]) => [id, retime(t, k)])), s));
  };

  const sharedRule = tripRule(shared, days);
  const backTrip: Trip | null =
    way === 'return'
      ? {
          ...(backOwn ?? { ...shared, pickup: shared.drop, drop: shared.pickup, arrival: '' }),
          date: backDate,
        }
      : null;
  const backDays = days.filter((k) => !date || k >= date);
  const backRule = backTrip
    ? backDate
      ? tripRule(backTrip, days)
      : 'Pick the day you return.'
    : null;
  const usesShared = chosen.some((p) => !isOwn(p.id));
  const ownBad = chosen
    .filter((p) => isOwn(p.id))
    .map((p) => ({ who: label(p), rule: tripRule(per[p.id], days) }))
    .find((x): x is { who: string; rule: string } => !!x.rule);
  const bad =
    usesShared && sharedRule
      ? { who: multi ? 'Everyone' : null, rule: sharedRule }
      : (ownBad ?? null);
  const badLine = bad
    ? ruleFor(bad.who, bad.rule)
    : backRule
      ? `For the return, ${backRule[0].toLowerCase()}${backRule.slice(1)}`
      : null;
  const fix = !chosen.length
    ? 'Choose who needs travel'
    : bad
      ? fixOf(bad.rule)
      : backRule
        ? fixOf(backRule)
        : null;
  const yours = chosen.some((p) => p.id === d.self.id);

  const save = () => {
    if (done.current || fix) return;
    done.current = true;
    haptic.success();
    const trips = Object.fromEntries(
      chosen.map((p) => {
        const t = tidyTrip(own(p.id));
        return [p.id, { ...t, afterAdhyayan: leavesAfterAdhyayan(t, p.id === d.self.id) }];
      })
    );
    d.setAddon('trips', trips);
    d.setAddon('tripShared', tidyTrip(shared));
    // The return leaves the Centre: its own leaving-after-the-Adhyayan answer.
    d.setAddon(
      'tripBack',
      backTrip && backDate
        ? {
            date: backDate,
            trip: { ...tidyTrip(backTrip), afterAdhyayan: leavesAfterAdhyayan(backTrip, yours) },
          }
        : undefined
    );
    nav.back();
  };
  const remove = () => {
    if (done.current) return;
    done.current = true;
    d.setAddon('trips', undefined);
    d.setAddon('tripShared', undefined);
    d.setAddon('tripBack', undefined);
    nav.back();
  };

  // A list of points, for the shared journey or one person's.
  if (step?.end) {
    const end = step.end;
    const everyone = step.id === EVERYONE;
    const isBack = step.id === BACK;
    const p = everyone || isBack ? undefined : people.find((x) => x.id === step.id);
    const t = isBack && backTrip ? backTrip : everyone ? shared : own(step.id);
    const name = p ? label(p) : '';
    const whose = isBack
      ? 'Return journey'
      : everyone
        ? multi
          ? 'Journey for everyone'
          : chosen[0] && label(chosen[0]) !== 'You'
            ? `${label(chosen[0])}’s journey`
            : 'Your journey'
        : name === 'You'
          ? 'Your journey'
          : `${name}’s journey`;
    const leave = () => setStep(everyone ? null : { id: step.id });
    return (
      <SheetFrame
        testID="Add travel sheet"
        title={end === 'pickup' ? 'Pickup point' : 'Drop point'}
        caption={whose}
        back={{ label: everyone ? 'Back to travel' : 'Back to journey', onPress: leave }}
        stepKey={`points ${step.id} ${end}`}
        depth={everyone ? 1 : 2}>
        <PointList
          end={end}
          trip={t}
          onPick={(v) => {
            const n = pickPoint(t, end, v);
            if (isBack) setBackOwn(n);
            else if (everyone) changeShared(n);
            else setOwn(step.id, n);
            leave();
          }}
        />
      </SheetFrame>
    );
  }

  // The return's page: the way there reversed until changed; "Same way back" undoes a change.
  if (step?.id === BACK && backTrip) {
    return (
      <SheetFrame
        testID="Add travel sheet"
        title="Return journey"
        caption={`${backDate ? weekdayShort(backDate) : 'No date'} · ${backOwn ? 'Changed' : 'The way there, reversed'}`}
        back={{ label: 'Back to travel', onPress: () => setStep(null) }}
        stepKey="journey return"
        bar={
          <>
            {backRule ? (
              <Txt testID="Travel fix" v="caption" center color={L.danger}>
                {backRule}
              </Txt>
            ) : null}
            <Btn
              text="Done"
              fix={backRule ? fixOf(backRule) : null}
              onPress={() => {
                haptic.light();
                setStep(null);
              }}
            />
            {backOwn ? (
              <View style={{ alignItems: 'center' }}>
                <LinkBtn
                  text="Same way back"
                  onPress={() => {
                    haptic.light();
                    setBackOwn(null);
                  }}
                />
              </View>
            ) : null}
          </>
        }>
        <TravelForm
          trip={backTrip}
          onChange={(n) => setBackOwn(n)}
          onOpenPoints={(e) => setStep({ id: BACK, end: e })}
        />
      </SheetFrame>
    );
  }

  // One person's own journey. Any change makes it theirs; "Same as everyone" puts them back.
  const person = step ? people.find((p) => p.id === step.id) : undefined;
  if (step && person) {
    const t = own(step.id);
    const name = label(person);
    const mine = isOwn(step.id);
    const rule = tripRule(t, days);
    return (
      <SheetFrame
        testID="Add travel sheet"
        title={name === 'You' ? 'Your journey' : `${name}’s journey`}
        caption={`${t.date ? weekdayShort(t.date) : 'No date'} · ${mine ? 'Own journey' : 'Same as everyone'}`}
        back={{ label: 'Back to travel', onPress: () => setStep(null) }}
        stepKey={`journey ${step.id}`}
        bar={
          <>
            <Txt testID="Travel fix" v="caption" center color={rule ? L.danger : undefined}>
              {rule
                ? rule
                : mine
                  ? 'Only this journey differs. The others keep the shared one.'
                  : 'Change anything here and it applies to this person only.'}
            </Txt>
            <Btn
              text="Done"
              fix={rule ? fixOf(rule) : null}
              onPress={() => {
                haptic.light();
                setStep(null);
              }}
            />
            {mine ? (
              <View style={{ alignItems: 'center' }}>
                <LinkBtn
                  text="Same as everyone"
                  onPress={() => {
                    haptic.light();
                    setPer(({ [step.id]: _drop, ...rest }) => rest);
                  }}
                />
              </View>
            ) : null}
          </>
        }>
        <TravelForm
          trip={t}
          onChange={(n) => setOwn(step.id, n)}
          onOpenPoints={(e) => setStep({ id: step.id, end: e })}
        />
      </SheetFrame>
    );
  }

  return (
    <SheetFrame
      testID="Add travel sheet"
      title="Raj Pravas"
      caption="Pickup and drop"
      bar={
        <>
          {/* Owner, 23 Oct: no "Nothing is charged now." here; only what is missing. */}
          {badLine ? (
            <Txt testID="Travel fix" v="caption" center color={L.danger}>
              {badLine}
            </Txt>
          ) : null}
          <Btn text={had ? 'Save travel' : 'Add travel to stay'} fix={fix} onPress={save} />
          {had ? (
            <View style={{ alignItems: 'center' }}>
              <LinkBtn text="Remove travel" color={L.danger} onPress={remove} />
            </View>
          ) : null}
        </>
      }>
      {people.length > 1 || can.length === 0 ? (
        <Group title="Who needs travel?">
          {people.map((p, i) => {
            return (
              <PickRow
                key={p.id}
                first={i === 0}
                role="checkbox"
                title={label(p)}
                on={ids.includes(p.id)}
                onPress={() => setIds(toggle(ids, p.id))}
              />
            );
          })}
        </Group>
      ) : null}
      {chosen.length ? (
        <View testID="Travel date" style={{ gap: 10 }}>
          <Txt v="headline" accessibilityRole="header">
            Date
          </Txt>
          <View testID="Way">
            <Choice
              compact
              options={WAYS}
              value={way}
              onChange={(w) => {
                haptic.select();
                setWay(w);
              }}
            />
          </View>
          <DayStrip value={date} dates={days} stay={stay} yours={yours} onPick={pickDate} />
          <View style={{ gap: 4, paddingHorizontal: 4 }}>
            {date ? (
              <Txt testID="Travel day" v="caption" c="ink">
                {dayLabel(date, stay, yours)}
              </Txt>
            ) : null}
            {multi ? <Txt v="caption">Everyone on this booking travels on this day.</Txt> : null}
            <UtsavNote day={date} />
          </View>
        </View>
      ) : null}
      {chosen.length ? (
        <View testID="Shared journey" style={{ gap: 12 }}>
          {multi ? (
            <Txt testID="Journey for everyone" v="caption" style={{ paddingHorizontal: 4 }}>
              This journey is for everyone. Change it for one person under Each person.
            </Txt>
          ) : null}
          <TravelForm
            trip={shared}
            onChange={changeShared}
            onOpenPoints={(e) => setStep({ id: EVERYONE, end: e })}
          />
        </View>
      ) : null}
      {multi ? (
        <Group title="Each person" testID="Each person">
          {chosen.map((p, i) => (
            <JourneyRow
              key={p.id}
              name={label(p)}
              trip={own(p.id)}
              own={isOwn(p.id)}
              rule={isOwn(p.id) ? tripRule(own(p.id), days) : null}
              first={i === 0}
              onPress={() => setStep({ id: p.id })}
            />
          ))}
        </Group>
      ) : null}
      {chosen.length && backTrip ? (
        <View testID="Return section" style={{ gap: 10 }}>
          <Txt v="headline" accessibilityRole="header">
            Return
          </Txt>
          <DayStrip
            value={backDate}
            dates={backDays}
            stay={stay}
            yours={yours}
            onPick={(k) => {
              haptic.select();
              setBackDate(k);
            }}
          />
          <Group title="Return journey" testID="Return journey">
            <Press
              testID="Return route"
              label={`Return journey, ${backTrip.pickup && backTrip.drop ? `${backTrip.pickup} to ${backTrip.drop}` : 'no points yet'}`}
              hint={backRule ?? undefined}
              scaleTo={1}
              onPress={() => setStep({ id: BACK })}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                minHeight: 60,
                paddingHorizontal: 16,
                paddingVertical: 10,
              }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="body" style={{ fontFamily: L.sansMedium }}>
                  {backTrip.pickup && backTrip.drop
                    ? `${backTrip.pickup} → ${backTrip.drop}`
                    : 'Choose the points'}
                </Txt>
                <Txt v="caption" color={backRule ? L.danger : undefined}>
                  {backRule ?? (backOwn ? tripExtra(backTrip) : 'The way there, reversed')}
                </Txt>
              </View>
              <Ico name="chevron-forward" size={16} color={L.ink3} />
            </Press>
          </Group>
        </View>
      ) : null}
    </SheetFrame>
  );
}

/* ───────────── Pay later/* ───────────── Pay later (sheet sized to its rows) ───────────── */

/** The real app's notice, then the booking is made unpaid. Route: /design-lab/v4/pay-later. */
export function PayLaterSheet() {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const d = useDraft();
  const who = useWho();
  const q = quote(d, who);
  const waiting = q.partWaitlisted ? waitNames(d, q) : [];
  const done = useRef(false);
  const proceed = () => {
    if (done.current) return;
    const s = useDraft.getState();
    const frozen = { draft: plain(s), q: quote(s, who), kind: 'received' as const, later: true };
    // One lock closes this sheet and replaces Review with the result.
    if (!nav.finish('/design-lab/v4/result?kind=received&later=1')) return;
    done.current = true;
    freeze(frozen);
    haptic.light();
  };
  return (
    <View
      testID="Pay later sheet"
      style={{
        paddingHorizontal: 24,
        paddingTop: 28,
        paddingBottom: process.env.EXPO_OS === 'ios' ? 8 : insets.bottom + 16,
        gap: 20,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Txt v="title" accessibilityRole="header" style={{ flex: 1 }}>
          Pay later
        </Txt>
        <CircleBtn icon="close" label="Close" onPress={() => nav.back()} />
      </View>
      <View
        style={{
          backgroundColor: L.card,
          borderRadius: R.card,
          borderCurve: 'continuous',
          padding: 20,
          gap: 14,
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ico name="time-outline" size={22} color={L.ink} />
          <Txt v="body" style={{ flex: 1, fontFamily: L.sansMedium }}>
            {`${rupees(q.total)} due in 24 hours`}
          </Txt>
        </View>
        {waiting.length ? (
          <Txt testID="Pay later waitlist" v="sub">
            {`${and(waiting)} ${isAre(waiting)} on the waitlist and not charged.`}
          </Txt>
        ) : null}
        <Txt v="caption">Pay any time before then from Pending payments.</Txt>
      </View>
      <Btn text="I understand, proceed" onPress={proceed} />
    </View>
  );
}

/* ───────────── the result (replaces the flow) ───────────── */

/**
 * Booking Confirmed, Request Received or Payment Failed. It replaced Review, so back (the
 * hardware key) goes to the tabs; the iOS swipe is off. It resets the draft as it opens.
 * Route: /design-lab/v4/result?kind=confirmed|received|failed[&later=1].
 */
export function ResultScreen() {
  const { kind: k, later } = useLocalSearchParams<{ kind?: string; later?: string }>();
  const kind: Kind = k === 'failed' ? 'failed' : k === 'received' ? 'received' : 'confirmed';
  const snap = useBooked((s) => s.snap);
  useEffect(() => {
    useDraft.getState().reset();
    if (kind === 'failed') haptic.warn();
    else haptic.success();
  }, [kind]);
  return kind === 'failed' ? (
    <Failed snap={snap} />
  ) : (
    <Done kind={kind} later={later === '1'} snap={snap} />
  );
}

/**
 * The two results share one calm layout (refs: OKX onb_4lh1g, Talkspace pay_ydree): a line icon,
 * a sentence-case title, one line of body, the booking card, and the buttons at the bottom.
 */
export function ResultFrame({
  testID,
  icon,
  tint,
  title,
  body,
  close,
  card,
  actions,
  settle,
}: {
  testID: string;
  icon: IcoName;
  tint: string;
  title: string;
  body: string;
  close?: () => void;
  card: ReactNode;
  actions: ReactNode;
  /** A good result: the mark settles in from 0.9 with a soft spring. A failure only fades. */
  settle?: boolean;
}) {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: L.bg }}>
      <Bars style="dark" />
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 16,
          height: insets.top + 52,
          alignItems: 'flex-end',
        }}>
        {close ? <CircleBtn icon="close" label="Close" onPress={close} /> : null}
      </View>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingBottom: 24,
          gap: 28,
        }}>
        <Animated.View
          entering={FadeIn.duration(240)}
          style={{ alignItems: 'center', gap: 12, alignSelf: 'stretch' }}>
          {/* Owner, 28 Oct: "Lottie-style". A booking done draws its own tick. */}
          {settle && icon === 'checkmark-circle-outline' ? (
            <DoneMark size={72} color={tint} />
          ) : settle && !still ? (
            <Animated.View entering={SETTLE}>
              <Ico name={icon} size={48} color={tint} />
            </Animated.View>
          ) : (
            <Ico name={icon} size={48} color={tint} />
          )}
          <Txt v="title" center accessibilityRole="header">
            {title}
          </Txt>
          <Txt v="body" c="ink2" center style={{ maxWidth: 320 }}>
            {body}
          </Txt>
        </Animated.View>
        <Animated.View entering={FadeIn.delay(100).duration(240)} style={{ gap: 12 }}>
          {card}
        </Animated.View>
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 12, gap: 8 }}>
        {actions}
      </View>
    </View>
  );
}

/** What the result's card says was booked, and its money line. */
function BookedCard({ snap, money }: { snap: Snap; money: string }) {
  const L = useLook();
  const d = snap.draft;
  const people = attendees(d);
  const names = people.map((p, i) => personLabel(d, p, i));
  const ids = new Set(people.map((p) => p.id));
  const food = d.addons.food;
  const eating = food ? (food.for ?? [...ids]).filter((id) => ids.has(id)) : [];
  const trips = d.addons.trips;
  const going = trips ? people.filter((p) => trips[p.id]).map((p) => p.id) : [];
  const waiting = snap.q.partWaitlisted ? waitNames(d, snap.q) : [];
  // S7: what was booked, from the frozen quote: meals (the Food tab) or a stay, maybe My flat.
  // S8: or a journey (the Travel tab).
  const isFood = d.type === 'food';
  const isTravel = d.type === 'travel';
  const ev = eventOf(d);
  const flat = snap.q.lines.some((l) => l.section === 'flat');
  return (
    <View
      testID="Booked"
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
        padding: 20,
        gap: 10,
      }}>
      {isTravel ? (
        <>
          <Fact label="Travel" value={journeyWord(d)} />
          {returnWord(d) ? <Fact label="Return" value={returnWord(d)!} /> : null}
        </>
      ) : isFood ? (
        <Fact label="Meals" value={mealDays(d)} />
      ) : ev ? (
        <Fact
          label={d.type === 'adhyayan' ? 'Adhyayan' : 'Utsav'}
          value={`${ev.name} · ${rangeShort(ev.start, ev.end)}`}
        />
      ) : (
        <Fact label="Stay" value={flat ? `${whenLong(d)} · My flat` : whenLong(d)} />
      )}
      <Fact label="Who" value={names.join(', ')} />
      {waiting.length ? <Fact label="Waitlist" value={and(waiting)} /> : null}
      {food ? <Fact label="Meals" value={namesOf(d, eating)} /> : null}
      {going.length ? <Fact label="Travel" value={namesOf(d, going)} /> : null}
      {going.length && d.addons.tripBack ? (
        <Fact label="Return" value={tripLine(d.addons.tripBack.trip)} />
      ) : null}
      {money ? (
        <>
          <View
            style={{ height: StyleSheet.hairlineWidth, backgroundColor: L.hair, marginVertical: 4 }}
          />
          <Txt
            testID="Booked money"
            v="body"
            style={{ fontFamily: L.sansMedium, fontVariant: ['tabular-nums'] }}>
            {money}
          </Txt>
        </>
      ) : null}
    </View>
  );
}

function Done({ kind, later, snap }: { kind: Kind; later: boolean; snap: Snap | null }) {
  const L = useLook();
  const q = snap?.q;
  const confirmed = kind === 'confirmed';
  const waiting = !!q && !later && (q.waitlisted || q.awaiting);
  // Waitlisted for want of a room, not waiting for approval over the rolling window.
  const listed = !!q && !q.awaiting && q.waitlisted;
  const some = snap && q?.partWaitlisted ? waitNames(snap.draft, q) : [];
  const someLine = some.length
    ? ` ${and(some)} ${isAre(some)} on the waitlist. A WhatsApp link to pay arrives if an admin confirms it.`
    : '';
  // S8: a journey is never charged at booking. It waits for staff, who set the fare later
  // (backend: AWAITING_CONFIRMATION, charge 0).
  const travel = snap?.draft.type === 'travel';
  const icon: IcoName = confirmed
    ? 'checkmark-circle-outline'
    : travel
      ? 'hourglass-outline'
      : later
        ? 'time-outline'
        : waiting
          ? 'hourglass-outline'
          : 'checkmark-circle-outline';
  // The testID keeps the real app's words; the title is in sentence case.
  const id = confirmed ? 'Booking Confirmed' : 'Request Received';
  const title = confirmed ? 'Booking confirmed' : 'Request received';
  const body = confirmed
    ? `We have your payment. Your booking is confirmed.${someLine}`
    : travel
      ? 'Your journey is awaiting confirmation. Staff confirm the car and set the fare. Nothing is charged now.'
      : later
        ? 'Your booking is held for you.'
        : listed
          ? 'You are on the waitlist. Nothing is charged. A WhatsApp link to pay arrives if an admin confirms it.'
          : waiting
            ? 'Your stay waits for staff approval. Nothing is charged while it waits.'
            : 'Nothing is due.';
  // Owner, 20 Oct: no "Fare later" line; a journey's card has no money line at all.
  const money = !q
    ? ''
    : travel
      ? ''
      : confirmed
        ? `Paid ${rupees(q.total)}`
        : later
          ? `${rupees(q.total)} due in 24 hours`
          : listed
            ? `Waitlist · ${rupees(0)} due`
            : waiting
              ? `Awaiting approval · ${rupees(0)} due`
              : 'Nothing to pay';
  return (
    <ResultFrame
      testID={`${id} page`}
      settle
      icon={icon}
      tint={confirmed ? L.accent : L.ink2}
      title={title}
      body={body}
      card={snap ? <BookedCard snap={snap} money={money} /> : null}
      actions={
        <>
          <Btn
            text="View booking"
            onPress={() => {
              if (!snap) return nav.dismissTo('/design-lab/v4/bookings');
              const r = recordBooked(snap);
              nav.dismissTo(`/design-lab/v4/bookings?open=${r.id}`);
            }}
          />
          <View style={{ alignItems: 'center' }}>
            <LinkBtn text="Back to Home" onPress={() => nav.dismissTo('/design-lab/v4/home')} />
          </View>
        </>
      }
    />
  );
}

function Failed({ snap }: { snap: Snap | null }) {
  const L = useLook();
  const now = useLab((s) => s.now);
  const left = leftFrom(snap?.at, now);
  return (
    <ResultFrame
      testID="Payment Failed page"
      icon="alert-circle-outline"
      tint={L.ink2}
      title="Payment failed"
      body="We couldn't take your payment. Pay it from Pending payments."
      close={() => nav.dismissTo('/design-lab/v4/home')}
      card={
        <>
          {snap ? (
            <View
              testID="Held booking"
              accessible
              accessibilityLabel={`Held booking, ${whenShort(snap.draft)}, ${rupees(snap.q.total)}, ${chipWord(left)} to pay`}
              style={{
                backgroundColor: L.card,
                borderRadius: R.card,
                borderCurve: 'continuous',
                boxShadow: shadowCard,
                padding: 20,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="body" style={{ fontFamily: L.sansMedium }}>
                  {flowTitle(snap.draft)}
                </Txt>
                <Txt v="caption">
                  {`${whenShort(snap.draft)} · ${peopleWord(attendees(snap.draft).length)}`}
                </Txt>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Txt v="body" style={{ fontFamily: L.sansMedium, fontVariant: ['tabular-nums'] }}>
                  {rupees(snap.q.total)}
                </Txt>
                <PayChip id="Held booking" min={left} />
              </View>
            </View>
          ) : null}
          <View
            testID="Payment tip"
            style={{
              backgroundColor: L.fill,
              borderRadius: R.tile,
              borderCurve: 'continuous',
              padding: 16,
              flexDirection: 'row',
              gap: 10,
              alignItems: 'flex-start',
            }}>
            <Ico name="information-circle-outline" size={20} color={L.ink2} />
            <Txt v="sub" style={{ flex: 1 }}>
              Payments often fail when the bank needs a confirmation or a limit is reached. Try
              again, or use another card or UPI app.
            </Txt>
          </View>
        </>
      }
      actions={
        <>
          {/* S11: Pending payments opens with this booking ticked, ready to pay again. */}
          <Btn
            text="Try again"
            onPress={() =>
              nav.replace({
                pathname: '/design-lab/v4/pending-payments',
                params: snap ? { pick: `held-${snap.seq}` } : {},
              })
            }
          />
          <Btn
            text="Contact support"
            tone="quiet"
            onPress={() => nav.push('/design-lab/v4/support')}
          />
        </>
      }
    />
  );
}

/* ───────────── placeholders ───────────── */

// S11: Pending payments is its own screen now (../Payments.tsx).

export function SupportPage() {
  return (
    <FlowPage title="Contact support" onBack={() => nav.back()}>
      <View style={{ alignItems: 'center', gap: 16, paddingTop: 32 }}>
        <ObjectSlot icon="help-buoy-outline" />
        <Txt v="sub" center>
          Support comes next in the lab.
        </Txt>
      </View>
    </FlowPage>
  );
}
