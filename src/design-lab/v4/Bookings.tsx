// S10a: the Bookings tab and a booking's page. S10b: Cancel, in the "Booking actions" view at the
// end of the page, with its confirm sheet (CancelSheet) and the food multi-select.
//
// Backend (aashray-backend-main, read-only):
//  - A member sees every booking where they are the person it is for OR the booker, not only
//    their own: room/flat `GET /client/room/bookings` and travel `GET /client/travel/booking`
//    filter on `cardno = me OR bookedBy = me` (roomBooking.controller.js ViewAllBookings,
//    travelBooking.controller.js FetchUpcoming). Each row carries the name it is for.
//  - Status words: waiting, confirmed, awaiting confirmation, cancelled, admin cancelled
//    (config/constants.js L30-34, L46); rooms add checkedin/checkedout (L71-74). A booking is
//    "payment pending" when its transaction is pending. A waitlisted room has a hold reason the
//    backend words for the member (hold_reason_message).
//  - The room number shows only once paid and within 24 hours of check-in; a flat number shows
//    at once (docs 04-stay-rooms-and-flats.md L75). Travel returns the bus group: bus name,
//    departure time at the pickup, coordinator name and contact.
// Lab: ?cat=stay|food|travel|adhyayan|utsav, ?seg=past, ?show=empty (every list empty), ?now=
// (the clock: Upcoming/Past and the 24h rule), ?open=<id> (push that booking's page).
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  LayoutAnimationConfig,
  LinearTransition,
  ReduceMotion,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { initialsOf } from './AddSomeone';
import { MEALS, dishesOn } from './Centre';
import { FlowPage, dayLabel, weekdayRange, weekdayShort } from './Flow';
import { TabPage } from './Tabs';
import { rupees } from './booking';
import { allBookings, useMyBookings } from './bookingsStore';
import {
  Btn,
  CircleBtn,
  Ico,
  LinkBtn,
  ObjectSlot,
  Press,
  Txt,
  haptic,
  markStyle,
  type IcoName,
} from './kit';
import { EASE, R, TONE, shadowCard, useLook } from './look';
import {
  addDays,
  applyLabParams,
  daysBetween,
  dayShort,
  foodCancelOpen,
  member,
  rangeShort,
  shibirs,
  todayKey,
  useLab,
  utsavs,
  type BStatus,
  type DayKey,
  type FoodBooking,
  type LabState,
  type MockBooking,
  type StayBooking,
  type TravelBooking,
  type UtsavBooking,
} from './mock';
import { nav } from './nav';
import { PayChip, chipWord, payLeftFor } from './payTime';

// The meal bar rises from the tab bar and leaves the same way, a little faster. Reduced motion:
// a fade. Cancelled meals fade out and the rest of the list closes the gap.
const BAR_IN = FadeInDown.duration(220).easing(EASE);
const BAR_OUT = FadeOutDown.duration(180).easing(EASE);
const BAR_IN_STILL = FadeIn.duration(150);
const BAR_OUT_STILL = FadeOut.duration(120);
const ROW_OUT = FadeOut.duration(150).easing(EASE);
const ROW_MOVE = LinearTransition.duration(220).easing(EASE).reduceMotion(ReduceMotion.System);

/* ───────────── facts about one booking ───────────── */

type Type = MockBooking['type'];
type Cat = 'Stay' | 'Food' | 'Travel' | 'Adhyayan' | 'Utsav';
/** Same labels and order as the Book tab. Flats are listed under Stay (no Flat chip). */
const CATS: { key: Cat; type: string; on: IcoName; off: IcoName; book: string; none: string }[] = [
  { key: 'Stay', type: 'stay', on: 'bed', off: 'bed-outline', book: 'Book a stay', none: 'stays' },
  {
    key: 'Food',
    type: 'food',
    on: 'restaurant',
    off: 'restaurant-outline',
    book: 'Book meals',
    none: 'meals',
  },
  {
    key: 'Travel',
    type: 'travel',
    on: 'bus',
    off: 'bus-outline',
    book: 'Book a journey',
    none: 'journeys',
  },
  {
    key: 'Adhyayan',
    type: 'adhyayan',
    on: 'book',
    off: 'book-outline',
    book: 'Book an Adhyayan',
    none: 'Adhyayans',
  },
  {
    key: 'Utsav',
    type: 'utsav',
    on: 'flower',
    off: 'flower-outline',
    book: 'Book an Utsav',
    none: 'Utsavs',
  },
];
const catOfType = (t: Type) => CATS.find((c) => c.type === (t === 'flat' ? 'stay' : t))!;

const SERVICE: Record<Type, string> = {
  stay: 'Raj Sharan',
  flat: 'Flat',
  food: 'Raj Prasad',
  travel: 'Raj Pravas',
  adhyayan: 'Raj Adhyayan',
  utsav: 'Raj Utsav',
};
const ICON: Record<Type, IcoName> = {
  stay: 'bed-outline',
  flat: 'home-outline',
  food: 'restaurant-outline',
  travel: 'bus-outline',
  adhyayan: 'book-outline',
  utsav: 'flower-outline',
};

const startOf = (b: MockBooking): DayKey =>
  b.type === 'stay' || b.type === 'flat'
    ? b.start
    : b.type === 'food'
      ? b.days[0].date
      : b.type === 'travel'
        ? b.date
        : b.type === 'adhyayan'
          ? (shibirs.find((s) => s.id === b.shibirId)?.start ?? b.bookedOn)
          : (utsavs.find((u) => u.id === (b as UtsavBooking).utsavId)?.start ?? b.bookedOn);
const endOf = (b: MockBooking): DayKey =>
  b.type === 'stay' || b.type === 'flat'
    ? b.end
    : b.type === 'food'
      ? b.days[b.days.length - 1].date
      : b.type === 'travel'
        ? b.date
        : b.type === 'adhyayan'
          ? (shibirs.find((s) => s.id === b.shibirId)?.end ?? b.bookedOn)
          : (utsavs.find((u) => u.id === (b as UtsavBooking).utsavId)?.end ?? b.bookedOn);

/** Past = it ended before today on the lab clock. A cancelled future booking stays Upcoming. */
export const isPast = (b: MockBooking, now: LabState['now']) => endOf(b) < todayKey(now);

/** One pill per booking: the backend's status, in the member's words. */
/**
 * Unpaid past its 24 hours: the backend refuses its order and its job cancels it within half an
 * hour. Owner, 23 Oct: "if it ran out of time, it's already cancelled, just write Cancelled".
 */
export function lapsed(b: MockBooking, now: LabState['now']) {
  if (b.status !== 'pending' || b.pay !== 'unpaid') return false;
  const left = payLeftFor(b.id, now, b.bookedAt);
  return left !== null && left <= 0;
}

export function pillOf(
  b: MockBooking,
  now?: LabState['now']
): { text: string; tone: 'ok' | 'wait' | 'bad' | 'done' } {
  const s: BStatus = b.status;
  if (s === 'cancelled' || (now && lapsed(b, now))) return { text: 'Cancelled', tone: 'bad' };
  if (s === 'waitlist') return { text: 'Waitlist', tone: 'wait' };
  if (s === 'awaiting')
    return {
      text: b.type === 'travel' ? 'Awaiting confirmation' : 'Awaiting approval',
      tone: 'wait',
    };
  if (s === 'pending') return { text: 'Payment pending', tone: 'wait' };
  if (s === 'checkedout')
    return {
      text: b.type === 'stay' || b.type === 'flat' ? 'Checked out' : 'Completed',
      tone: 'done',
    };
  return { text: 'Confirmed', tone: 'ok' };
}

/* ───────────── cancel: what the rules allow, and what it pays back ───────────── */
// Backend (aashray-backend-main, read-only), the member's own cancel:
//  - Stay/flat: roomBooking.controller.js CancelBooking finds the booking only while its status is
//    waiting, payment pending or pending check-in, then helpers/transactions.helper.js
//    userCancelBooking -> cancelTransaction. A paid transaction becomes credit of amount +
//    discount (the full price) in the `room` credit bucket (a flat counts as room: the
//    member's Stay credit). An unpaid one returns only the credit applied to it, none new.
//  - Travel and Utsav paid: cancelTransaction returns { credits: 0 } for a member (no credit).
//    Adhyayan paid: the transaction stays completed, no credit added.
//  - Food: helpers/foodBooking.helper.js cancelFood keeps a meal only while now <= 8 PM IST the
//    day before that meal's date; late meals are skipped (all late: 400 "up to 8:00 PM of the
//    previous day"). A meal that was paid for is credited in full to the food bucket.
//  - The lab asks "future" as: it starts after today (the real app shows Cancel on a future
//    check-in, travel date, or start). The docs (08 table) agree with the backend; no gap found.

const CANCELLABLE: BStatus[] = ['confirmed', 'pending', 'waitlist', 'awaiting'];

export function cancelPlan(
  b: MockBooking,
  now: LabState['now']
): { allowed: boolean; credit: number; note: string | null } {
  const allowed = b.type !== 'food' && CANCELLABLE.includes(b.status) && startOf(b) > todayKey(now);
  const paid = b.pay === 'paid' && b.amount > 0;
  const credit = paid && (b.type === 'stay' || b.type === 'flat') ? b.amount : 0;
  const note =
    paid && b.type === 'travel'
      ? 'A paid journey gives no credit when you cancel.'
      : paid && b.type === 'utsav'
        ? 'A paid Utsav gives no credit when you cancel.'
        : paid && b.type === 'adhyayan'
          ? 'A paid Adhyayan gives no credit when you cancel.'
          : null;
  return { allowed, credit, note };
}

/** Meals that can still be cancelled: confirmed, and before 8 PM the day before the meal. */
export const openMeals = (b: MockBooking, now: LabState['now']) =>
  b.type === 'food' && b.status === 'confirmed'
    ? b.days.flatMap((x) =>
        foodCancelOpen(x.date, now) ? x.meals.map((m) => `${x.date}|${m}`) : []
      )
    : [];

/** The meals the member ticked on a food booking (`date|Meal` keys). */
export const usePicks = create<{
  id: string;
  on: boolean;
  keys: string[];
  /** Whose meals a list shows: one person, or 'all'; `whoFor` is the list it belongs to. */
  who: string;
  whoFor: string;
}>(() => ({
  id: '',
  on: false,
  keys: [],
  who: 'all',
  whoFor: '',
}));

/**
 * Cancels the ticked meals at once. Owner, 22 Oct: the old app was tick, then Cancel, with no
 * confirm; the lab had added a "Cancel meals" mode and a sheet. The backend skips a meal whose
 * 8 PM has gone by, without a word (cancelFood). Do the same.
 */
function cancelMeals(b: FoodBooking, keys: string[], now: LabState['now'], person?: string) {
  const go = keys
    .map((k) => k.split('|') as [DayKey, string])
    .filter(([date]) => foodCancelOpen(date, now));
  const days = b.days.map((x) => {
    if (person && x.person !== person) return x;
    const gone = go.filter(([date]) => date === x.date).map(([, m]) => m);
    return gone.length
      ? {
          ...x,
          meals: x.meals.filter((m) => !gone.includes(m)),
          cancelled: [...(x.cancelled ?? []), ...gone],
        }
      : x;
  });
  const all = days.every((x) => x.meals.length === 0);
  useMyBookings.setState((s) => ({
    patch: { ...s.patch, [b.id]: { days, ...(all ? { status: 'cancelled' as const } : {}) } },
  }));
  usePicks.setState({ id: '', on: false, keys: [] });
}

function CreditLine({ text, id = 'Credit line' }: { text: string; id?: string }) {
  const L = useLook();
  return (
    <View
      testID={id}
      accessible
      accessibilityLabel={text}
      style={{
        flexDirection: 'row',
        gap: 12,
        alignItems: 'center',
        backgroundColor: TONE.ok.bg,
        borderRadius: R.card,
        borderCurve: 'continuous',
        padding: 16,
      }}>
      <Ico name="wallet-outline" size={22} color={TONE.ok.ink} />
      <Txt v="sub" color={TONE.ok.ink} style={{ flex: 1, fontFamily: L.sansMedium }}>
        {text}
      </Txt>
    </View>
  );
}

export function Pill({ id, b }: { id: string; b: MockBooking }) {
  const L = useLook();
  const p = pillOf(b);
  const c = p.tone === 'done' ? { ink: L.ink2, bg: L.fill } : TONE[p.tone];
  return (
    <View
      testID={`Status ${id}`}
      accessibilityLabel={p.text}
      style={{
        alignSelf: 'flex-start',
        // Grows with large text instead of cutting the word off.
        minHeight: 24,
        paddingHorizontal: 10,
        paddingVertical: 2,
        borderRadius: R.pill,
        backgroundColor: c.bg,
        justifyContent: 'center',
      }}>
      <Txt v="caption" color={c.ink} style={{ fontSize: 12, lineHeight: 16 }}>
        {p.text}
      </Txt>
    </View>
  );
}

const nights = (b: StayBooking) => daysBetween(b.start, b.end);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const forWho = (b: MockBooking) => (b.bookedFor === member.full ? null : b.bookedFor);

/** The big line (dates or a name), and the line under it. */
function textsOf(b: MockBooking): { head: string; sub: string } {
  switch (b.type) {
    case 'stay':
    case 'flat':
      return {
        head: b.end === b.start ? dayShort(b.start) : rangeShort(b.start, b.end),
        sub:
          b.roomType === 'Day visit'
            ? 'Day visit'
            : b.type === 'flat'
              ? plural(nights(b), 'night')
              : `${plural(nights(b), 'night')} · ${b.roomType}`,
      };
    case 'food': {
      const meals = b.days.reduce((a, x) => a + x.meals.length, 0);
      return {
        head: rangeShort(b.days[0].date, b.days[b.days.length - 1].date),
        sub: `${plural(b.days.length, 'day')} · ${plural(meals, 'meal')}`,
      };
    }
    case 'travel':
      return { head: dayShort(b.date), sub: `${b.pickup} to ${b.drop}` };
    case 'adhyayan': {
      const s = shibirs.find((x) => x.id === b.shibirId);
      return { head: s?.title ?? 'Adhyayan', sub: s ? rangeShort(s.start, s.end) : '' };
    }
    case 'utsav': {
      const u = utsavs.find((x) => x.id === b.utsavId);
      return {
        head: u?.name ?? 'Utsav',
        sub: `${u ? rangeShort(u.start, u.end) : ''} · ${b.pkg} package`,
      };
    }
  }
}

/** What the screen reader says for a row, and its id's partner. */
const labelOf = (b: MockBooking, now?: LabState['now']) => {
  const t = textsOf(b);
  const pill = b.type === 'food' && b.status === 'confirmed' ? '' : pillOf(b, now).text;
  return [SERVICE[b.type], t.head, t.sub, forWho(b) ? `for ${forWho(b)}` : '', pill]
    .filter(Boolean)
    .join(', ');
};

/* ───────────── the tab ───────────── */

const EMPTY_COPY: Record<Cat, { up: [string, string]; past: [string, string] }> = {
  Stay: {
    up: ['No stays coming up', 'Book a room or a flat for your next visit to the Research Centre.'],
    past: ['No past stays', 'Stays you have finished show here.'],
  },
  Food: {
    up: ['No meals booked', 'Book meals for your visit. Meals close at 11 AM the day before.'],
    past: ['No past meals', 'Meals you have had show here.'],
  },
  Travel: {
    up: ['No journeys booked', 'Book a pickup or a drop to or from the Research Centre.'],
    past: ['No past journeys', 'Journeys you have made show here.'],
  },
  Adhyayan: {
    up: [
      'No Adhyayan booked',
      'Choose an Adhyayan and join it. A full one lets you join the waitlist.',
    ],
    past: ['No past Adhyayans', 'Adhyayans you have attended show here.'],
  },
  Utsav: {
    up: ['No Utsav booked', 'Choose an Utsav and your package.'],
    past: ['No past Utsavs', 'Utsavs you have attended show here.'],
  },
};

export function BookingsTab() {
  const L = useLook();
  const params = useLocalSearchParams<{
    cat?: string;
    seg?: string;
    show?: string;
    open?: string;
  }>();
  const key = JSON.stringify(params);
  const now = useLab((s) => s.now);
  const added = useMyBookings((s) => s.added);
  const patch = useMyBookings((s) => s.patch);
  const [cat, setCat] = useState<Cat>('Stay');
  const [seg, setSeg] = useState<'up' | 'past'>('up');
  const opened = useRef('');
  const pickId = usePicks((st) => st.id);
  const pickKeys = usePicks((st) => st.keys);

  // Lab params first, then a link: ?cat= / ?seg= pick the view, ?open= pushes that booking's
  // page (View booking on a result), with its chip picked so Back lands on it.
  useEffect(() => {
    applyLabParams(params);
    const c = CATS.find((x) => x.type === params.cat || x.key.toLowerCase() === params.cat);
    if (c) setCat(c.key);
    if (params.seg) setSeg(params.seg === 'past' ? 'past' : 'up');
    if (params.open && opened.current !== `${params.open}|${key}`) {
      opened.current = `${params.open}|${key}`;
      const b = allBookings(useMyBookings.getState().added, useMyBookings.getState().patch).find(
        (x) => x.id === params.open
      );
      if (b) {
        setCat(catOfType(b.type).key);
        setSeg('up');
        // The press that brought us here took the nav lock; this push rides on it.
        nav.pushHeld(`/design-lab/v4/booking/${b.id}`);
      }
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const forced = params.show === 'empty';
  const food = cat === 'Food';
  // Owner, 23 Oct: Food has no Past. It is only meals to come; the other tabs keep their pick.
  const when = food ? 'up' : seg;
  const all = allBookings(added, patch);
  const mine = all.filter((b) => catOfType(b.type).key === cat);
  const list = forced
    ? []
    : mine
        .filter((b) => isPast(b, now) === (when === 'past'))
        .sort((a, b) =>
          when === 'past' ? (startOf(b) < startOf(a) ? -1 : 1) : startOf(a) < startOf(b) ? -1 : 1
        );
  const c = CATS.find((x) => x.key === cat)!;
  const [emptyHead, emptyBody] = EMPTY_COPY[cat][when];
  const foodUp = forced ? [] : foodAhead(all, now);
  const people = mealPeople(foodUp, todayKey(now));
  const mealWho = useMealWho(people, 'meal-plan');

  return (
    <TabPage
      title="Bookings"
      float={
        food && pickId === 'meal-plan' && pickKeys.length ? (
          <MealCancelBar foods={foodUp} now={now} keys={pickKeys} />
        ) : null
      }>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', marginHorizontal: -8 }}>
        {CATS.map((x) => (
          <CatTab
            key={x.key}
            cat={x}
            on={x.key === cat}
            onPress={() => {
              // Ticks and the person filter belong to the view they were made in.
              usePicks.setState({ id: '', on: false, keys: [], who: 'all' });
              setCat(x.key);
            }}
          />
        ))}
      </View>
      {food ? (
        people.length > 1 ? (
          <View style={{ flexDirection: 'row' }}>
            <MealPeople people={people} pickId="meal-plan" align="start" />
          </View>
        ) : null
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Seg label="Upcoming" on={seg === 'up'} onPress={() => setSeg('up')} />
          <Seg label="Past" on={seg === 'past'} onPress={() => setSeg('past')} />
        </View>
      )}
      {food && foodUp.length ? (
        // Keyed by whose meals show: picking a person swaps the list at once, and only a cancel
        // inside one view moves its rows.
        <LayoutAnimationConfig key={mealWho} skipEntering skipExiting>
          <PageCard testID="Meal plan" moves>
            <MealList
              foods={foodUp}
              now={now}
              from={todayKey(now)}
              pickId="meal-plan"
              peopleHere={false}
              moves
            />
          </PageCard>
        </LayoutAnimationConfig>
      ) : list.length ? (
        <BookingRows list={list} />
      ) : (
        <View testID="Nothing here" style={{ alignItems: 'center', gap: 14, paddingTop: 24 }}>
          <ObjectSlot icon={c.off} />
          <Txt v="headline" center>
            {emptyHead}
          </Txt>
          <Txt v="sub" center style={{ maxWidth: 300 }}>
            {emptyBody}
          </Txt>
          {/* Owner, 23 Oct: Past is a record, so its empty state has nothing to book. */}
          {when === 'up' ? (
            <View style={{ alignSelf: 'stretch', paddingTop: 6 }}>
              <Btn text={c.book} onPress={() => nav.tab(`/design-lab/v4/book?cat=${c.type}`)} />
            </View>
          ) : null}
        </View>
      )}
      <View accessible={false} style={{ height: 0 }} testID={`Seen ${L.bg}`} />
    </TabPage>
  );
}

function CatTab({
  cat,
  on,
  onPress,
}: {
  cat: (typeof CATS)[number];
  on: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      label={`${cat.key} bookings`}
      role="tab"
      selected={on}
      onPress={onPress}
      scaleTo={0.96}
      style={{ flex: 1, alignItems: 'center', paddingTop: 4, gap: 2, minHeight: 56 }}>
      <Ico name={on ? cat.on : cat.off} size={24} color={on ? L.ink : L.ink2} />
      <View style={{ paddingBottom: 9 }}>
        {/* Five across: capped like a tab bar's labels, so "Adhyayan" never splits. */}
        <Txt
          v="caption"
          color={on ? L.ink : L.ink2}
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={on ? { fontFamily: L.sansMedium } : null}>
          {cat.key}
        </Txt>
        {on ? (
          <View
            testID={`${cat.key} bookings underline`}
            style={{
              position: 'absolute',
              left: -6,
              right: -6,
              bottom: 0,
              height: 2,
              borderRadius: 1,
              backgroundColor: L.ink,
            }}
          />
        ) : null}
      </View>
    </Press>
  );
}

function Seg({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const L = useLook();
  return (
    <Press
      label={label}
      role="radio"
      selected={on}
      onPress={onPress}
      scaleTo={0.97}
      style={{
        minHeight: 44,
        paddingHorizontal: 20,
        borderRadius: R.pill,
        borderCurve: 'continuous',
        justifyContent: 'center',
        backgroundColor: on ? L.ink : L.fill,
      }}>
      {/* Capped like iOS's own segmented control, so the person circles keep their place. */}
      <Txt
        v="sub"
        color={on ? '#FFFFFF' : L.ink2}
        maxFontSizeMultiplier={1.4}
        style={{ fontFamily: L.sansMedium }}>
        {label}
      </Txt>
    </Press>
  );
}

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const placeShort = (p: string) => p.split(' (')[0];

/** A row's words: when it starts (the tile), what it is, and the rest that matters. */
function rowOf(b: MockBooking): { date: DayKey; title: string; sub: string[] } {
  const who = forWho(b);
  const forThem = who ? [`For ${who}`] : [];
  switch (b.type) {
    case 'stay':
      return {
        date: b.start,
        title:
          b.roomType === 'Day visit'
            ? 'Day visit'
            : // "Non AC" stays one word when large text wraps the line.
              `${plural(nights(b), 'night')} · ${b.roomType.replace(/ /g, '\u00A0')}`,
        sub: forThem,
      };
    case 'flat':
      return { date: b.start, title: `Flat · ${plural(nights(b), 'night')}`, sub: forThem };
    case 'food': {
      const meals = b.days.reduce((n, x) => n + x.meals.length, 0);
      return {
        date: b.days[0].date,
        title: `${plural(meals, 'meal')} · ${plural(b.days.length, 'day')}`,
        sub: forThem,
      };
    }
    case 'travel':
      return {
        date: b.date,
        title: `${placeShort(b.pickup)} → ${placeShort(b.drop)}`,
        // Owner, 23 Oct: "I want to see if I have been added somewhere": the bus, or not yet.
        sub: [
          ...(b.status === 'confirmed'
            ? [b.bus ? `${b.bus.name} · ${b.bus.departure}` : 'No bus group yet']
            : []),
          ...forThem,
        ],
      };
    case 'adhyayan': {
      const sh = shibirs.find((x) => x.id === b.shibirId);
      return {
        date: sh?.start ?? b.bookedOn,
        title: sh?.title ?? 'Adhyayan',
        sub: [...(sh ? [plural(daysBetween(sh.start, sh.end) + 1, 'day')] : []), ...forThem],
      };
    }
    case 'utsav': {
      const u = utsavs.find((x) => x.id === b.utsavId);
      return {
        date: u?.start ?? b.bookedOn,
        title: u?.name ?? 'Utsav',
        sub: [`${b.pkg} package`, ...forThem],
      };
    }
  }
}

/** The start day as a small calendar leaf: the date over its month. */
function DateTile({ date }: { date: DayKey }) {
  const L = useLook();
  const [, m, d] = date.split('-').map(Number);
  return (
    <View
      style={{
        width: 46,
        paddingVertical: 6,
        borderRadius: 12,
        borderCurve: 'continuous',
        alignItems: 'center',
        backgroundColor: L.fill,
      }}>
      <Txt v="headline" maxFontSizeMultiplier={1.3} style={{ fontVariant: ['tabular-nums'] }}>
        {d}
      </Txt>
      <Txt
        v="caption"
        c="ink2"
        maxFontSizeMultiplier={1.3}
        style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase' }}>
        {MONTH[m - 1]}
      </Txt>
    </View>
  );
}

/**
 * Bookings › a list (owner, 23 Oct: the cards were "so, so big"). One card, a row a booking, the
 * same shape as the meal list. The tab already names the service, so the rows do not; every row
 * says its state as a dot and a word.
 */
function BookingRows({ list }: { list: MockBooking[] }) {
  const L = useLook();
  return (
    <View
      testID="Booking list"
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
        paddingHorizontal: 16,
      }}>
      {list.map((b, i) => (
        <BookingRow key={b.id} b={b} first={i === 0} />
      ))}
    </View>
  );
}

function BookingRow({ b, first }: { b: MockBooking; first: boolean }) {
  const L = useLook();
  const now = useLab((st) => st.now);
  const r = rowOf(b);
  return (
    <Press
      testID={`Booking ${b.id}`}
      label={labelOf(b, now)}
      role="button"
      highlight
      onPress={() => nav.push(`/design-lab/v4/booking/${b.id}`)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        minHeight: 68,
        paddingVertical: 10,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: L.hair,
      }}>
      <DateTile date={r.date} />
      <View style={{ flex: 1, gap: 2 }}>
        {/* Owner, 23 Oct: every row says its state ("not open it to find out"), but a coloured
            dot and coloured words were "really ugly". The page's own pill, small, top right. */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <Txt v="body" numberOfLines={2} style={{ flex: 1, fontFamily: L.sansMedium }}>
            {r.title}
          </Txt>
          <StatusPill b={b} now={now} small />
        </View>
        {r.sub.length ? <Txt v="caption">{r.sub.join(' · ')}</Txt> : null}
      </View>
      <Ico name="chevron-forward" size={16} color={L.ink3} />
    </Press>
  );
}

/* ───────────── a booking's page ───────────── */

/**
 * The room line. Shown only once paid and within 24h of check-in (the member never picks a
 * room, and the backend gives the number at that time); before that the line says when. A flat
 * number shows at once. A waitlisted or awaiting stay has no room yet.
 */
export function roomLine(
  b: StayBooking,
  now: LabState['now']
): { label: string; value?: string; note?: string } | null {
  if (b.status === 'cancelled' || b.roomType === 'Day visit') return null;
  const label = b.type === 'flat' ? 'Flat number' : 'Room number';
  if (b.type === 'flat') return b.roomNo ? { label, value: b.roomNo } : null;
  if (b.status === 'waitlist' || b.status === 'awaiting')
    return { label, note: 'Not assigned yet' };
  if (b.status === 'checkedout') return b.roomNo ? { label, value: b.roomNo } : null;
  const hoursLeft = daysBetween(todayKey(now), b.start) * 24 - now.h;
  if (hoursLeft > 24) return { label, note: 'Shown 24h before check-in' };
  if (b.pay !== 'paid') return { label, note: 'Shown once you have paid' };
  return b.roomNo ? { label, value: b.roomNo } : null;
}

function Fact({ label, value, first }: { label: string; value: string; first?: boolean }) {
  const L = useLook();
  return (
    <View
      testID={`Fact ${label}`}
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={{
        paddingHorizontal: 20,
        paddingVertical: 12,
        minHeight: 56,
        gap: 2,
        justifyContent: 'center',
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: L.hair,
      }}>
      <Txt v="caption">{label}</Txt>
      <Txt v="body" style={{ fontFamily: L.sansMedium }}>
        {value}
      </Txt>
    </View>
  );
}

function Card({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const L = useLook();
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        overflow: 'hidden',
      }}>
      {children}
    </View>
  );
}

/* ───────────── a booking's page (owner, 20 Oct, v2: one card, each fact once) ───────────── */
// research/v4-design/booking-detail-v2/spec.md. In the Review page's language: one white card
// holds the booking (name and status, when, its facts, the money), the rules and the things that
// belong to it sit under it, Cancel is last, and the bar shows only to pay or to pick meals.
// Rules shown (docs): check-out by 11 AM, late check-out half a night until 3 PM then a full
// night, rooms only (04 L81-82); Utsav check-in at the first meal plate (07 L283); meals cancel
// until 8 PM the day before (05 L163); an unpaid online booking is cancelled after 24 hours (08 L34).

/** A card on the page: the Review page's surface. */
function PageCard({
  children,
  testID,
  moves,
}: {
  children: React.ReactNode;
  testID?: string;
  /** Its height follows rows that leave (the meal plan), instead of jumping. */
  moves?: boolean;
}) {
  const L = useLook();
  return (
    <Animated.View
      testID={testID}
      layout={moves ? ROW_MOVE : undefined}
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
        paddingHorizontal: 20,
        paddingVertical: 18,
        gap: 16,
      }}>
      {children}
    </Animated.View>
  );
}

function Hair() {
  const L = useLook();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: L.hair }} />;
}

/** The status, in the Review page's verdict pill. Grey once settled, tinted while it waits. */
/** A list row's words for a state: short, the full one is spoken. */
const SHORT: Record<string, string> = {
  'Payment pending': 'To pay',
  'Awaiting confirmation': 'Awaiting',
  'Awaiting approval': 'Awaiting',
};

function StatusPill({
  b,
  now,
  small,
}: {
  b: MockBooking;
  now?: LabState['now'];
  /** A list row: smaller, short words. */
  small?: boolean;
}) {
  const L = useLook();
  const p = pillOf(b, now);
  const c: { bg: string; icon: string; ink: string; name: IcoName } =
    p.tone === 'bad'
      ? { bg: TONE.bad.bg, icon: TONE.bad.ink, ink: TONE.bad.ink, name: 'close-circle-outline' }
      : p.tone === 'wait'
        ? {
            bg: L.accentTint,
            icon: L.accent,
            ink: L.ink,
            name: b.status === 'waitlist' ? 'time-outline' : 'hourglass-outline',
          }
        : { bg: L.fill, icon: L.ink2, ink: L.ink2, name: 'checkmark-circle-outline' };
  return (
    <View
      testID={`Status ${b.id}`}
      accessibilityLabel={p.text}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: small ? 3 : 4,
        minHeight: small ? 22 : 28,
        paddingHorizontal: small ? 8 : 10,
        borderRadius: R.pill,
        borderCurve: 'continuous',
        backgroundColor: c.bg,
      }}>
      <Ico name={c.name} size={small ? 12 : 14} color={c.icon} />
      <Txt
        v="caption"
        color={c.ink}
        maxFontSizeMultiplier={small ? 1.3 : undefined}
        style={[{ fontFamily: L.sansMedium }, small ? { fontSize: 12, lineHeight: 16 } : null]}>
        {small ? (SHORT[p.text] ?? p.text) : p.text}
      </Txt>
    </View>
  );
}

/** "Today", "Tomorrow", "In 5 days"; nothing once the day has gone. */
function relDay(k: DayKey, now: LabState['now']) {
  const n = daysBetween(todayKey(now), k);
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n > 1 ? `In ${n} days` : null;
}

/** Start | how long | end, like a boarding pass. Each date shows here and nowhere else. */
function Ends({
  from,
  to,
  a,
  z,
  span,
  underA,
  underZ,
}: {
  from: string;
  to: string;
  a: DayKey;
  z: DayKey;
  span: string;
  underA: string | null;
  underZ: string | null;
}) {
  const L = useLook();
  const { fontScale } = useWindowDimensions();
  const line = { flex: 1, height: 1, backgroundColor: L.hair };
  const said = (w: string, k: DayKey, u: string | null) =>
    `${w} ${dayLabel(k)}${u ? `, ${u.toLowerCase()}` : ''}`;
  const label = `${said(from, a, underA)}. ${said(to, z, underZ)}. ${span}.`;
  if (fontScale >= 1.3) {
    const end = (w: string, k: DayKey, u: string | null, right: boolean) => (
      <View style={{ flex: 1, gap: 2, alignItems: right ? 'flex-end' : 'flex-start' }}>
        <Txt v="caption">{w}</Txt>
        <Txt
          v="headline"
          style={{ fontVariant: ['tabular-nums'], textAlign: right ? 'right' : 'left' }}>
          {weekdayShort(k)}
        </Txt>
        {u ? (
          <Txt
            v="caption"
            c={right ? undefined : 'ink'}
            style={{ textAlign: right ? 'right' : 'left' }}>
            {u}
          </Txt>
        ) : null}
      </View>
    );
    return (
      <View testID="Booking dates" accessible accessibilityLabel={label} style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 16 }}>
          {end(from, a, underA, false)}
          {end(to, z, underZ, true)}
        </View>
        <Txt v="caption" center>
          {span}
        </Txt>
      </View>
    );
  }
  return (
    <View testID="Booking dates" accessible accessibilityLabel={label} style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt v="caption">{from}</Txt>
        <Txt v="caption">{to}</Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Txt v="headline" style={{ fontVariant: ['tabular-nums'] }}>
          {weekdayShort(a)}
        </Txt>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={line} />
          <Txt v="caption">{span}</Txt>
          <View style={line} />
        </View>
        <Txt v="headline" style={{ fontVariant: ['tabular-nums'] }}>
          {weekdayShort(z)}
        </Txt>
      </View>
      {underA || underZ ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Txt v="caption" c="ink">
            {underA ?? ''}
          </Txt>
          <Txt v="caption">{underZ ?? ''}</Txt>
        </View>
      ) : null}
    </View>
  );
}

/** The one day of a journey, a day visit or a one-day Utsav. */
function OneDay({ day, under }: { day: DayKey; under: string | null }) {
  const L = useLook();
  return (
    <View
      testID="Booking dates"
      accessible
      accessibilityLabel={`${dayLabel(day)}${under ? `, ${under.toLowerCase()}` : ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Ico name="calendar-outline" size={20} color={L.ink2} />
      <Txt v="headline" style={{ flex: 1, fontVariant: ['tabular-nums'] }}>
        {weekdayShort(day)}
      </Txt>
      {under ? <Txt v="caption">{under}</Txt> : null}
    </View>
  );
}

/** One end of a journey: a ring for the pickup with the line down to a dot for the drop. */
function Stop({
  label,
  place,
  right,
  last,
}: {
  label: string;
  place: string;
  right?: string;
  last?: boolean;
}) {
  const L = useLook();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${place}${right ? `, ${right}` : ''}`}
      style={{ flexDirection: 'row', gap: 14 }}>
      <View style={{ width: 12, alignItems: 'center', paddingTop: 4 }}>
        <View
          style={{
            width: 12,
            height: 12,
            borderRadius: 6,
            borderWidth: 2.5,
            borderColor: L.accent,
            backgroundColor: last ? L.accent : L.card,
          }}
        />
        {last ? null : (
          <View
            style={{ flex: 1, width: 2, borderRadius: 1, marginTop: 4, backgroundColor: L.hair }}
          />
        )}
      </View>
      <View style={{ flex: 1, gap: 2, paddingBottom: last ? 0 : 16 }}>
        <Txt v="caption">{label}</Txt>
        <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium }}>
          {place}
        </Txt>
      </View>
      {right ? (
        <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium, fontVariant: ['tabular-nums'] }}>
          {right}
        </Txt>
      ) : null}
    </View>
  );
}

type FactRow = {
  label: string;
  value: string;
  muted?: boolean;
  /** A sentence (a note) sits under its label, not squeezed beside it. */
  stack?: boolean;
  testID?: string;
};

/** The Review card's row: the label in grey on the left, the value on the right edge, like the
 *  money line under it. A note stacks under its label. */
function Row({ r }: { r: FactRow }) {
  const L = useLook();
  const value = (
    <Txt
      v="sub"
      c={r.muted ? 'ink2' : 'ink'}
      style={[
        { fontFamily: r.muted ? undefined : L.sansMedium },
        r.stack ? null : { flex: 1, textAlign: 'right' },
      ]}>
      {r.value}
    </Txt>
  );
  return (
    <View
      testID={r.testID}
      accessible
      accessibilityLabel={`${r.label}, ${r.value}`}
      style={r.stack ? { gap: 2 } : { flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
      <Txt v="sub" style={{ flexShrink: 0 }}>
        {r.label}
      </Txt>
      {value}
    </View>
  );
}

/** The booking's facts, in the order a member asks them. None repeats the card's top or dates. */
function factsOf(b: MockBooking, now: LabState['now']): FactRow[] {
  const out: FactRow[] = [];
  const waiting = b.status === 'waitlist' || b.status === 'awaiting';
  if (b.type === 'stay' && !waiting) {
    // Owner, 22 Oct (less text): no placeholder row; the room shows once there is a number.
    const room = roomLine(b, now);
    if (room?.value) out.push({ label: 'Room', value: room.value, testID: 'Room number row' });
  }
  const who = forWho(b);
  if (who) out.push({ label: 'Booked for', value: who });
  if (b.type === 'travel') {
    out.push({ label: 'Luggage', value: b.luggage });
    if (b.arrival) out.push({ label: 'Arrival time', value: b.arrival });
    if (b.comments) out.push({ label: 'Your note', value: b.comments, stack: true });
    if (b.adminComments)
      out.push({
        label: 'From staff',
        value: b.adminComments,
        stack: true,
        testID: 'Staff comments',
      });
  }
  if (b.type === 'adhyayan') {
    const s = shibirs.find((x) => x.id === b.shibirId);
    if (s) {
      out.push({ label: 'Swadhyay Karta', value: s.karta });
      out.push({ label: 'Location', value: s.location });
    }
  }
  if (b.type === 'utsav') {
    const u = utsavs.find((x) => x.id === b.utsavId);
    if (u) out.push({ label: 'Location', value: u.location });
  }
  return out;
}

/** The money line, last in the card. None while it waits, while the bar asks for it, or free. */
function moneyOf(
  b: MockBooking,
  due: boolean
): { label: string; value: string; ok?: boolean; said?: string } | null {
  if (due || b.amount === 0) return null;
  if (b.status === 'cancelled') {
    if (b.credited)
      return {
        label: 'Added to Stay credit',
        value: rupees(b.credited),
        ok: true,
        said: `${rupees(b.credited)} added to your Stay credit.`,
      };
    // Backend: a paid journey, Utsav or Adhyayan gives no credit on the member's cancel.
    return b.pay === 'paid' && b.type !== 'stay' && b.type !== 'flat'
      ? { label: 'Paid, not refunded', value: rupees(b.amount) }
      : null;
  }
  if (b.status === 'waitlist' || b.status === 'awaiting') return null;
  if (b.pay === 'paid') return { label: 'Paid', value: rupees(b.amount) };
  if (b.pay === 'office') return { label: 'Pay at the office', value: rupees(b.amount) };
  return null;
}

/** A row in a white card: an icon, two lines, a chevron. Opens what it names. */
/** A row inside the booking card that opens what belongs to it (owner, 22 Oct: one card). */
function CardLink({
  icon,
  text,
  label,
  onPress,
  testID,
}: {
  icon: IcoName;
  text: string;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const L = useLook();
  return (
    <Press
      testID={testID}
      label={label}
      onPress={onPress}
      highlight
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
      <Ico name={icon} size={18} color={L.ink2} />
      <Txt v="sub" c="ink" style={{ flex: 1 }}>
        {text}
      </Txt>
      <Ico name="chevron-forward" size={16} color={L.ink3} />
    </Press>
  );
}

/**
 * Cancels the picked meals (`<booking>|<person>|<date>|<meal>` keys): each goes to its own
 * booking, for its own person (the backend cancels by date, meal and person: cancelFood).
 */
function cancelPicked(keys: string[]) {
  const now = useLab.getState().now;
  const { added, patch } = useMyBookings.getState();
  const groups = new Map<string, string[]>();
  for (const k of keys) {
    const [id, person, date, meal] = k.split('|');
    groups.set(`${id}|${person}`, [...(groups.get(`${id}|${person}`) ?? []), `${date}|${meal}`]);
  }
  haptic.success();
  for (const [g, picks] of groups) {
    const [id, person] = g.split('|');
    const b = allBookings(added, useMyBookings.getState().patch ?? patch).find((x) => x.id === id);
    if (b?.type === 'food') cancelMeals(b, picks, now, person);
  }
  usePicks.setState({ id: '', on: false, keys: [] });
}

/** Bookings › Food's bar, just above the tab bar once a meal is picked: Select all, Cancel. */
function MealCancelBar({
  foods,
  now,
  keys,
}: {
  foods: FoodBooking[];
  now: LabState['now'];
  keys: string[];
}) {
  const L = useLook();
  const from = todayKey(now);
  const who = useMealWho(mealPeople(foods, from), 'meal-plan');
  const all = mealSelectAll(mealLines(foods, now, from, who), keys, 'meal-plan');
  const text = `Cancel ${keys.length} ${keys.length === 1 ? 'meal' : 'meals'}`;
  const still = useReducedMotion();
  // Owner, 23 Oct: the full-width bar was "too big and bulky". A capsule as wide as its words,
  // like the selection bar in Photos; only Cancel carries the accent.
  return (
    <Animated.View
      testID="Meal cancel bar"
      entering={still ? BAR_IN_STILL : BAR_IN}
      exiting={still ? BAR_OUT_STILL : BAR_OUT}
      style={{
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        padding: 4,
        paddingLeft: all ? 14 : 4,
        borderRadius: R.pill,
        borderCurve: 'continuous',
        backgroundColor: L.card,
        boxShadow: shadowCard,
      }}>
      {all ? <LinkBtn text={all.text} color={L.ink2} onPress={all.onPress} /> : null}
      <Press
        label={text}
        scaleTo={0.96}
        onPress={() => cancelPicked(keys)}
        style={{
          minHeight: 40,
          paddingHorizontal: 18,
          borderRadius: R.pill,
          borderCurve: 'continuous',
          justifyContent: 'center',
          backgroundColor: L.accent,
        }}>
        <Txt
          v="sub"
          color="#FFFFFF"
          maxFontSizeMultiplier={1.4}
          style={{ fontFamily: L.sansMedium }}>
          {text}
        </Txt>
      </Press>
    </Animated.View>
  );
}

/**
 * Meals to come, one list (owner, 22 Oct: "the original was much more efficient"; the old app's
 * food cancel list). Tap meals anywhere, then Cancel once. Faster than the old app: a day's
 * heading picks the whole day, the bar's Select all picks everything, a chip shows one person.
 * A day past its 8 PM cutoff says Closed and has nothing to pick. No confirm, as the old app.
 */
type MealLineRow = {
  key: string;
  person: string;
  date: DayKey;
  meal: string;
  time: string;
  open: boolean;
};

/** Everyone with meals here, you first. */
function mealPeople(foods: FoodBooking[], from?: DayKey) {
  return [
    ...new Set(
      foods.flatMap((f) =>
        f.days.filter((d) => (!from || d.date >= from) && d.meals.length).map((d) => d.person)
      )
    ),
  ].sort((p, q) => (p === member.full ? -1 : q === member.full ? 1 : p < q ? -1 : 1));
}

/** Whose meals the list `pickId` shows: a person picked there, else everyone's. */
function useMealWho(people: string[], pickId: string) {
  const who = usePicks((st) => (st.whoFor === pickId ? st.who : 'all'));
  return people.includes(who) ? who : 'all';
}

/** Each person's mark: their initials, or the start of the first name when two share them. */
function personTags(people: string[]) {
  const ini = people.map(initialsOf);
  return new Map(
    people.map((p, i) => {
      const first = p.trim().split(/\s+/)[0];
      const twin = ini.filter((x) => x === ini[i]).length > 1;
      return [p, twin ? first.slice(0, 1).toUpperCase() + first.slice(1, 2) : ini[i]];
    })
  );
}

const DOT = 40;
const DOT_GAP = 6;

function PersonDot({ text, on, dim }: { text: string; on: boolean; dim?: boolean }) {
  const L = useLook();
  return (
    <View
      style={{
        width: DOT,
        height: DOT,
        borderRadius: DOT / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? L.ink : L.fill,
        opacity: dim ? 0.45 : 1,
      }}>
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: L.sansMedium,
          fontSize: 14,
          letterSpacing: 0.4,
          color: on ? '#FFFFFF' : L.ink2,
        }}>
        {text}
      </Text>
    </View>
  );
}

/**
 * Owner, 23 Oct: never two rows of pills. One circle a person instead: a tap shows only their
 * meals, the same tap shows everyone's again. More people than the row holds (the most a
 * booker had in a month is 9): the last circle is "+3", which opens everyone.
 */
function MealPeople({
  people,
  pickId,
  align = 'end',
}: {
  people: string[];
  pickId: string;
  /** End: beside other controls. Start: alone on their row (Bookings › Food). */
  align?: 'start' | 'end';
}) {
  const L = useLook();
  const who = useMealWho(people, pickId);
  // Three fit beside Upcoming · Past at the usual size; the row's own width settles the rest.
  const [slots, setSlots] = useState(3);
  const tags = personTags(people);
  let shown = people.length <= slots ? people : people.slice(0, Math.max(slots - 1, 0));
  // Picked in the sheet: that person takes the last circle, so the row shows who is picked.
  if (who !== 'all' && !shown.includes(who) && shown.length) shown = [...shown.slice(0, -1), who];
  const more = people.length - shown.length;
  return (
    <View
      testID="Meal people"
      onLayout={(e) =>
        setSlots(Math.max(1, Math.floor((e.nativeEvent.layout.width + DOT_GAP) / (DOT + DOT_GAP))))
      }
      style={{
        flex: 1,
        flexDirection: 'row',
        justifyContent: align === 'start' ? 'flex-start' : 'flex-end',
        alignItems: 'center',
        gap: DOT_GAP,
        paddingVertical: 2,
      }}>
      {shown.map((p) => {
        const on = p === who;
        return (
          <Press
            key={p}
            testID={`Person ${p === member.full ? 'You' : p}`}
            label={p === member.full ? 'Only your meals' : `Only ${p}'s meals`}
            selected={on}
            hitSlop={2}
            scaleTo={0.94}
            onPress={() => {
              haptic.select();
              usePicks.setState({
                id: pickId,
                on: false,
                keys: [],
                who: on ? 'all' : p,
                whoFor: pickId,
              });
            }}>
            <PersonDot text={tags.get(p) ?? ''} on={on} dim={who !== 'all' && !on} />
          </Press>
        );
      })}
      {more ? (
        <Press
          testID="More people"
          label={`${more} more ${more === 1 ? 'person' : 'people'}`}
          hitSlop={2}
          scaleTo={0.94}
          onPress={() => nav.push(`/design-lab/v4/meal-people?pick=${pickId}`)}
          style={{
            width: DOT,
            height: DOT,
            borderRadius: DOT / 2,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: L.hair,
          }}>
          <Text
            allowFontScaling={false}
            style={{ fontFamily: L.sansMedium, fontSize: 14, color: L.ink2 }}>
            +{more}
          </Text>
        </Press>
      ) : null}
    </View>
  );
}

/** Food bookings with a meal still to come: what Bookings › Food › Upcoming lists. */
function foodAhead(all: MockBooking[], now: LabState['now']) {
  return all.filter(
    (b): b is FoodBooking =>
      b.type === 'food' &&
      b.status === 'confirmed' &&
      b.days.some((d) => d.date >= todayKey(now) && d.meals.length > 0)
  );
}

/**
 * Route: /design-lab/v4/meal-people?pick=<list>. Everyone with meals, when the circles beside
 * Upcoming · Past run out of room. One tap picks and closes.
 */
export function MealPeopleSheet() {
  const L = useLook();
  const { pick = 'meal-plan' } = useLocalSearchParams<{ pick: string }>();
  const now = useLab((st) => st.now);
  const added = useMyBookings((st) => st.added);
  const patch = useMyBookings((st) => st.patch);
  const all = allBookings(added, patch);
  const tab = pick === 'meal-plan';
  const foods = tab
    ? foodAhead(all, now)
    : all.filter((b): b is FoodBooking => b.type === 'food' && b.id === pick);
  const from = tab ? todayKey(now) : undefined;
  const people = mealPeople(foods, from);
  const who = useMealWho(people, pick);
  const tags = personTags(people);
  return (
    <View
      testID="People sheet"
      style={{ paddingHorizontal: 24, paddingTop: 28, paddingBottom: 24, gap: 14 }}>
      <Txt v="title" accessibilityRole="header">
        Whose meals
      </Txt>
      <View
        testID="People list"
        style={{
          backgroundColor: L.card,
          borderRadius: R.card,
          borderCurve: 'continuous',
          boxShadow: shadowCard,
          paddingHorizontal: 20,
        }}>
        {['all', ...people].map((p, i) => {
          const on = p === who;
          const name = p === 'all' ? 'Everyone' : p === member.full ? 'You' : p;
          const n = mealLines(foods, now, from, p).length;
          return (
            <Press
              key={p}
              testID={`Show ${name}`}
              label={name}
              value={plural(n, 'meal')}
              role="radio"
              selected={on}
              highlight
              onPress={() => {
                haptic.select();
                usePicks.setState({ id: pick, on: false, keys: [], who: p, whoFor: pick });
                nav.back();
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                minHeight: 60,
                paddingVertical: 10,
                borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                borderTopColor: L.hair,
              }}>
              {p === 'all' ? (
                <View
                  style={{
                    width: DOT,
                    height: DOT,
                    borderRadius: DOT / 2,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: L.fill,
                  }}>
                  <Ico name="people-outline" size={18} color={L.ink2} />
                </View>
              ) : (
                <PersonDot text={tags.get(p) ?? ''} on={false} />
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="body" style={{ fontFamily: L.sansMedium }}>
                  {name}
                </Txt>
                <Txt v="caption" c="ink3">
                  {plural(n, 'meal')}
                </Txt>
              </View>
              {on ? <Ico name="checkmark" size={20} color={L.accent} /> : null}
            </Press>
          );
        })}
      </View>
    </View>
  );
}

/** The meals to show, by day, then meal, then person; `who` is a person or 'all'. */
function mealLines(
  foods: FoodBooking[],
  now: LabState['now'],
  from: DayKey | undefined,
  who: string
) {
  const lines: MealLineRow[] = [];
  for (const f of foods)
    if (f.status === 'confirmed')
      for (const d of f.days) {
        if ((from && d.date < from) || (who !== 'all' && d.person !== who)) continue;
        for (const m of MEALS)
          if (d.meals.includes(m.label))
            lines.push({
              key: `${f.id}|${d.person}|${d.date}|${m.label}`,
              person: d.person,
              date: d.date,
              meal: m.label,
              time: m.time,
              open: foodCancelOpen(d.date, now),
            });
      }
  const order = (l: MealLineRow) => MEALS.findIndex((m) => m.label === l.meal);
  return lines.sort((p, q) =>
    p.date !== q.date
      ? p.date < q.date
        ? -1
        : 1
      : order(p) !== order(q)
        ? order(p) - order(q)
        : p.person === member.full
          ? -1
          : 1
  );
}

/** The bar's Select all: every meal still open in the list as it is filtered. */
function mealSelectAll(lines: MealLineRow[], picked: string[], pickId: string) {
  const open = lines.filter((l) => l.open).map((l) => l.key);
  const allOn = open.length > 0 && open.every((k) => picked.includes(k));
  return open.length > 1
    ? {
        text: allOn ? 'Deselect all' : 'Select all',
        onPress: () => {
          haptic.select();
          usePicks.setState({ id: pickId, keys: allOn ? [] : open });
        },
      }
    : null;
}

function MealList({
  foods,
  now,
  from,
  pickId,
  peopleHere = true,
  moves,
}: {
  foods: FoodBooking[];
  now: LabState['now'];
  /** Only days from here on (the Food tab); a booking's own page shows all its days. */
  from?: DayKey;
  /** Whose picks these are in the picks store: the tab, or one booking's page. */
  pickId: string;
  /** The person circles on top of the list; the tab puts them beside Upcoming · Past. */
  peopleHere?: boolean;
  /** Cancelled meals fade and the rest close up; the card around it moves too. */
  moves?: boolean;
}) {
  const L = useLook();
  const pid = usePicks((st) => st.id);
  const keys = usePicks((st) => st.keys);
  const picked = pid === pickId ? keys : [];
  const today = todayKey(now);
  const at = now.h * 60 + now.min;
  const people = mealPeople(foods, from);
  const many = people.length > 1;
  const who = useMealWho(people, pickId);
  const lines = mealLines(foods, now, from, who);
  if (!lines.length) return null;
  const next = lines.find(
    (l) => l.date > today || (l.date === today && startMin(l.meal) > at)
  )?.key;
  const set = (ks: string[]) => {
    haptic.select();
    usePicks.setState({ id: pickId, on: false, keys: ks });
  };
  const dates = [...new Set(lines.map((l) => l.date))];
  return (
    <View testID="Meal list" style={{ gap: 18 }}>
      {many && peopleHere ? (
        <View style={{ flexDirection: 'row' }}>
          <MealPeople people={people} pickId={pickId} />
        </View>
      ) : null}
      {dates.map((date) => {
        const ls = lines.filter((l) => l.date === date);
        const dayOpen = ls.filter((l) => l.open).map((l) => l.key);
        const dayOn = dayOpen.length > 0 && dayOpen.every((k) => picked.includes(k));
        const rel = relDay(date, now);
        return (
          <Animated.View
            key={date}
            testID={`Meals ${date}`}
            layout={moves ? ROW_MOVE : undefined}
            exiting={moves ? ROW_OUT : undefined}>
            <Press
              testID={`Select day ${date}`}
              label={
                dayOpen.length
                  ? `${dayOn ? 'Deselect' : 'Select'} the meals of ${dayLabel(date)}`
                  : `${dayLabel(date)}, closed`
              }
              disabled={!dayOpen.length}
              highlight
              onPress={() =>
                set(
                  dayOn
                    ? picked.filter((k) => !dayOpen.includes(k))
                    : [...new Set([...picked, ...dayOpen])]
                )
              }
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }}>
              {/* "Tomorrow" dark, its date grey after it; large text wraps the two as whole lines. */}
              <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 }}>
                {rel === 'Today' || rel === 'Tomorrow' ? <Txt v="headline">{rel}</Txt> : null}
                <Txt v="headline" c={rel === 'Today' || rel === 'Tomorrow' ? 'ink2' : 'ink'}>
                  {weekdayShort(date)}
                </Txt>
              </View>
              {dayOpen.length ? (
                <Txt v="caption" color={L.accent} style={{ fontFamily: L.sansMedium }}>
                  {dayOn ? 'Deselect day' : 'Select day'}
                </Txt>
              ) : (
                <View
                  testID={`Closed ${date}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ico name="lock-closed" size={11} color={L.ink3} />
                  <Txt v="caption" c="ink3">
                    Closed
                  </Txt>
                </View>
              )}
            </Press>
            {ls.map((l, i) => (
              <Animated.View
                key={l.key}
                layout={moves ? ROW_MOVE : undefined}
                exiting={moves ? ROW_OUT : undefined}>
                <MealPick
                  l={l}
                  first={i === 0}
                  on={picked.includes(l.key)}
                  next={l.key === next}
                  who={many && who === 'all' && l.person !== member.full ? l.person : null}
                  tag={many && l.person !== member.full ? l.person : null}
                  dishes={dishesOn(daysBetween(today, l.date), l.meal)}
                  onPress={() =>
                    set(
                      picked.includes(l.key)
                        ? picked.filter((k) => k !== l.key)
                        : [...picked, l.key]
                    )
                  }
                />
              </Animated.View>
            ))}
          </Animated.View>
        );
      })}
    </View>
  );
}

/** One meal in the list: its time, its name (and whose), what is served, a tick on the right. */
function MealPick({
  l,
  first,
  on,
  next,
  who,
  tag,
  dishes,
  onPress,
}: {
  l: { date: DayKey; meal: string; time: string; open: boolean; person: string };
  first: boolean;
  on: boolean;
  next: boolean;
  /** The name shown on the line: someone else's meal in the Everyone view. */
  who: string | null;
  /** Someone else's name in a list of several people: in the line's id and spoken label. */
  tag: string | null;
  dishes: string | null;
  onPress: () => void;
}) {
  const L = useLook();
  const { fontScale } = useWindowDimensions();
  const still = useReducedMotion();
  const style = {
    flexDirection: 'row' as const,
    // Top: a menu of two or three lines keeps the time beside the meal's name.
    alignItems: 'flex-start' as const,
    gap: 14,
    minHeight: 56,
    paddingVertical: 10,
    borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
    borderTopColor: L.hair,
  };
  const said = `${dayLabel(l.date)} ${l.meal}${tag ? `, ${tag}` : ''}`;
  // The time column grows with the text (to a cap), so "12:00" stays on one line.
  const timeW = Math.round(46 * Math.min(fontScale, 1.6));
  const [start, end] = l.time.replace(/ [AP]M$/, '').split(' – ');
  const body = (
    <>
      {/* Owner, 23 Oct: the hour it is served. Start over end, as a calendar lists them. */}
      <View
        testID={`Time ${l.date} ${l.meal}${tag ? ` ${tag}` : ''}`}
        style={{ width: timeW, gap: 2 }}>
        <Txt
          v="sub"
          c={l.open ? 'ink' : 'ink3'}
          maxFontSizeMultiplier={1.6}
          numberOfLines={1}
          style={{ fontFamily: L.sansMedium, fontVariant: ['tabular-nums'] }}>
          {start}
        </Txt>
        <Txt
          v="caption"
          c="ink3"
          maxFontSizeMultiplier={1.6}
          numberOfLines={1}
          style={{ fontVariant: ['tabular-nums'] }}>
          {end}
        </Txt>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Txt v="sub" c={l.open ? 'ink' : 'ink3'} style={{ fontFamily: L.sansMedium }}>
            {l.meal}
          </Txt>
          {who ? <Txt v="caption">{who}</Txt> : null}
          {next ? (
            <View
              testID="Up next"
              style={{
                minHeight: 20,
                paddingHorizontal: 8,
                paddingVertical: 1,
                borderRadius: R.pill,
                justifyContent: 'center',
                backgroundColor: L.accentTint,
              }}>
              <Txt
                v="caption"
                color={L.accent}
                style={{ fontSize: 11, lineHeight: 14, fontFamily: L.sansMedium }}>
                Up next
              </Txt>
            </View>
          ) : null}
        </View>
        {dishes ? (
          // Owner, 23 Oct: the whole menu, never cut off with "…".
          <Txt
            testID={`Dishes ${l.date} ${l.meal}${tag ? ` ${tag}` : ''}`}
            v="caption"
            c={l.open ? undefined : 'ink3'}>
            {dishes}
          </Txt>
        ) : null}
      </View>
      {l.open ? (
        <View style={{ alignSelf: 'center', width: 26, height: 26 }}>
          <View
            style={[
              StyleSheet.absoluteFill,
              { borderRadius: 13, borderWidth: 2, borderColor: L.hair },
            ]}
          />
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: 13,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: L.accent,
              },
              markStyle(on, still),
            ]}>
            <Ico name="checkmark" size={16} color="#FFFFFF" />
          </Animated.View>
        </View>
      ) : null}
    </>
  );
  return l.open ? (
    <Press
      testID={`Pick ${l.date} ${l.meal}${tag ? ` ${tag}` : ''}`}
      label={said}
      role="checkbox"
      selected={on}
      highlight
      onPress={onPress}
      style={style}>
      {body}
    </Press>
  ) : (
    <View
      testID={`Closed ${l.date} ${l.meal}${tag ? ` ${tag}` : ''}`}
      accessible
      accessibilityLabel={`${said}, closed at 8 PM the day before`}
      style={style}>
      {body}
    </View>
  );
}

/** Minutes after midnight a meal starts serving ("12:00 – 1:00 PM" is noon). */
function startMin(meal: string) {
  const t = MEALS.find((m) => m.label === meal)?.time ?? '';
  const [h, mm] = t.split(' – ')[0].split(':').map(Number);
  return ((t.endsWith('PM') && h !== 12 ? h + 12 : h) * 60 + mm) | 0;
}

/**
 * A journey in a stay's day: the route in short, its bus time, its state. A tap opens it in a
 * sheet over the stay (owner, 22 Oct: a page of its own was too far, opening in place looked
 * unprofessional).
 */
function JourneyRow({ x, said }: { x: TravelBooking; said: string }) {
  const L = useLook();
  const place = (p: string) => p.split(' (')[0];
  const stop = (where: string, end: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View
        style={{
          width: 9,
          height: 9,
          borderRadius: 4.5,
          borderWidth: 2,
          // Neutral inside the stay's day line, whose dots carry the accent.
          borderColor: L.ink3,
          backgroundColor: end ? L.ink3 : L.card,
        }}
      />
      <Txt v="sub" c="ink" style={{ flex: 1 }}>
        {where}
      </Txt>
    </View>
  );
  return (
    <Press
      testID={`Linked ${x.id}`}
      label={said}
      onPress={() => nav.push(`/design-lab/v4/journey-sheet?id=${x.id}`)}
      highlight
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 44,
        paddingVertical: 6,
      }}>
      <Ico name="bus-outline" size={18} color={L.ink2} />
      <View testID={`Route ${x.id}`} style={{ flex: 1 }}>
        {stop(place(x.pickup), false)}
        {/* Reaches from dot to dot across the gap between the two lines, as on the travel page. */}
        <View style={{ width: 9, alignItems: 'center', marginVertical: -5 }}>
          <View style={{ width: 2, height: 14, borderRadius: 1, backgroundColor: L.hair }} />
        </View>
        {stop(place(x.drop), true)}
      </View>
      {x.bus ? (
        <Txt v="caption" c="ink" style={{ fontVariant: ['tabular-nums'] }}>
          {x.bus.departure}
        </Txt>
      ) : null}
      {x.status === 'confirmed' ? null : (
        <Ico name="hourglass-outline" size={16} color={L.accent} />
      )}
      <Ico name="chevron-forward" size={16} color={L.ink3} />
    </Press>
  );
}

/**
 * Route: /design-lab/v4/journey-sheet?id=<journey>. A stay's journey, over the stay: all the
 * travel page shows, its own cancel included. Cancel swaps this sheet for the cancel sheet.
 */
export function JourneySheet() {
  const L = useLook();
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useLab((s) => s.now);
  const added = useMyBookings((s) => s.added);
  const patch = useMyBookings((s) => s.patch);
  const x = allBookings(added, patch).find((b) => b.id === id);
  if (!x || x.type !== 'travel') return null;
  const there = x.drop === 'Research Centre';
  const plan = cancelPlan(x, now);
  const facts = factsOf(x, now);
  return (
    <View
      testID="Journey sheet"
      style={{ paddingHorizontal: 24, paddingTop: 28, paddingBottom: 24, gap: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="title" accessibilityRole="header">
            {there ? 'Journey there' : 'Return journey'}
          </Txt>
          <Txt v="sub">{weekdayShort(x.date)}</Txt>
        </View>
        <StatusPill b={x} />
      </View>
      <PageCard testID="Journey detail">
        <View>
          <Stop label="Pickup" place={x.pickup} right={x.bus?.departure} />
          <Stop label="Drop" place={x.drop} last />
        </View>
        {facts.length ? (
          <>
            <Hair />
            <View style={{ gap: 12 }}>
              {facts.map((r) => (
                <Row key={r.label} r={r} />
              ))}
            </View>
          </>
        ) : null}
        {x.bus ? (
          <>
            <Hair />
            <View style={{ marginVertical: -6 }}>
              <CardLink
                icon="people-outline"
                text={`${x.bus.name} · ${x.bus.coordinator}`}
                label="View bus group details"
                onPress={() => nav.push(`/design-lab/v4/bus-group?id=${x.id}`)}
              />
            </View>
          </>
        ) : null}
      </PageCard>
      <View style={{ gap: 4 }}>
        <Btn text="Done" tone="quiet" onPress={() => nav.back()} />
        {plan.allowed ? (
          <View style={{ alignItems: 'center' }}>
            <Press
              label="Cancel this journey"
              onPress={() => nav.replace(`/design-lab/v4/cancel-sheet?id=${x.id}`)}
              scaleTo={1}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
              <Txt v="sub" color={TONE.bad.ink} style={{ fontFamily: L.sansMedium }}>
                Cancel this journey
              </Txt>
            </Press>
          </View>
        ) : null}
      </View>
    </View>
  );
}

type Trip = { x: TravelBooking; said: string };
type DayItem =
  | { kind: 'meals'; id: string; meals: string[] }
  | ({ kind: 'there' } & Trip)
  | ({ kind: 'back' } & Trip);
/** `to`: the last of a run of days with the same meals, folded into this one line. */
type StayDay = {
  date: DayKey;
  to?: DayKey;
  edge: 'in' | 'out' | null;
  right: string | null;
  items: DayItem[];
};

/**
 * The stay, day by day, on one line down the card (Roadtrippers' itinerary). Check-in and
 * check-out are the line's ends, said on their date (a hollow dot, then a filled one, as the
 * route). Days with the same meals fold into one line, so nine days stay short.
 */
function StayDays({
  days,
  showEmpty,
  onMeals,
}: {
  days: StayDay[];
  /** A live stay: a day without meals says so. */
  showEmpty?: boolean;
  onMeals: (foodId: string, day: DayKey) => void;
}) {
  const L = useLook();
  return (
    <View testID="Booking dates">
      {days.map((d, i) => {
        const last = i === days.length - 1;
        const when = d.to ? weekdayRange(d.date, d.to) : weekdayShort(d.date);
        return (
          <View key={d.date} style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ width: 12, alignItems: 'center', paddingTop: 5 }}>
              <View
                style={
                  d.edge
                    ? {
                        width: 12,
                        height: 12,
                        borderRadius: 6,
                        borderWidth: 2.5,
                        borderColor: L.accent,
                        backgroundColor: d.edge === 'out' ? L.accent : L.card,
                      }
                    : {
                        width: 8,
                        height: 8,
                        marginTop: 2,
                        borderRadius: 4,
                        backgroundColor: L.hair,
                      }
                }
              />
              {last ? null : (
                <View
                  style={{
                    flex: 1,
                    width: 2,
                    borderRadius: 1,
                    marginTop: 4,
                    backgroundColor: L.hair,
                  }}
                />
              )}
            </View>
            <View style={{ flex: 1, gap: 2, paddingBottom: last ? 0 : 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Txt v="sub" c="ink" style={{ flex: 1, fontVariant: ['tabular-nums'] }}>
                  {d.edge ? (
                    <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium }}>
                      {`${d.edge === 'in' ? 'Check-in' : 'Check-out'} · `}
                    </Txt>
                  ) : null}
                  {when}
                </Txt>
                {d.right ? (
                  <Txt v="caption" c={d.edge === 'in' ? 'ink' : undefined}>
                    {d.right}
                  </Txt>
                ) : null}
              </View>
              {showEmpty && !d.items.some((it) => it.kind === 'meals') ? (
                <Txt testID={`No meals ${d.date}`} v="sub" c="ink3">
                  No meals
                </Txt>
              ) : null}
              {d.items.map((it) =>
                it.kind === 'meals' ? (
                  <Press
                    key={`m${it.id}`}
                    testID={`Day meals ${d.date}`}
                    label={`Meals, ${d.to ? `${dayLabel(d.date)} to ${dayLabel(d.to)}` : dayLabel(d.date)}: ${it.meals.join(', ')}`}
                    onPress={() => onMeals(it.id, d.date)}
                    highlight
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
                    <Txt v="sub" style={{ flex: 1 }}>
                      {it.meals.join(' · ')}
                    </Txt>
                    <Ico name="chevron-forward" size={14} color={L.ink3} />
                  </Press>
                ) : (
                  <JourneyRow key={it.x.id} x={it.x} said={it.said} />
                )
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function BookingDetail() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; day?: string }>();
  const key = JSON.stringify(params);
  useEffect(() => applyLabParams(params), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = useLab((s) => s.now);
  const added = useMyBookings((s) => s.added);
  const patch = useMyBookings((s) => s.patch);
  const mine = allBookings(added, patch);
  const b = mine.find((x) => x.id === params.id);
  const L = useLook();
  const pickId = usePicks((st) => st.id);
  const pickKeys = usePicks((st) => st.keys);
  const picked = pickId === params.id ? pickKeys : [];
  // Leaving the page drops its picks, so the next page starts clean.
  useEffect(() => () => usePicks.setState({ id: '', on: false, keys: [] }), []);
  if (!b) {
    return (
      <FlowPage testID="Booking detail page" title="Booking not found">
        <Txt v="sub">This booking is not on your list.</Txt>
      </FlowPage>
    );
  }
  const due = b.status === 'pending' && b.pay === 'unpaid';
  const gone = lapsed(b, now);
  const live = !gone && b.status !== 'cancelled' && b.status !== 'checkedout' && !isPast(b, now);
  const trip: TravelBooking | null = b.type === 'travel' ? b : null;
  const stay: StayBooking | null = b.type === 'stay' || b.type === 'flat' ? b : null;
  const room = b.type === 'stay' && b.roomType !== 'Day visit';
  const plan = cancelPlan(b, now);
  const facts = factsOf(b, now);
  const money = moneyOf(b, due);
  // Unpaid: the chip counts the backend's 24 hours (null: a cash charge, no deadline). Once it
  // ran out the backend refuses an order (400 "One or more payments have expired") and its job
  // cancels the booking within 30 minutes: no Pay, no Cancel, nothing linked (owner, 22 Oct).
  const payLeft = due ? payLeftFor(b.id, now, b.bookedAt) : null;
  const ranOut = payLeft !== null && payLeft <= 0;

  // The top: the name and the status. A pending booking has no pill: the bar says it.
  const shibir = b.type === 'adhyayan' ? shibirs.find((x) => x.id === b.shibirId) : undefined;
  const utsav = b.type === 'utsav' ? utsavs.find((x) => x.id === b.utsavId) : undefined;
  const span = shibir ?? utsav;
  const title =
    b.type === 'flat'
      ? (b.roomNo ?? 'Flat')
      : b.type === 'adhyayan'
        ? (shibir?.title ?? 'Adhyayan')
        : b.type === 'utsav'
          ? (utsav?.name ?? 'Utsav')
          : SERVICE[b.type];
  const mealCount = b.type === 'food' ? b.days.reduce((a, x) => a + x.meals.length, 0) : 0;
  const sub =
    b.type === 'stay'
      ? b.roomType === 'Day visit'
        ? 'Day visit'
        : `${b.roomType} room${b.groundFloor ? ' · Ground floor' : ''} · ${plural(nights(b), 'night')}`
      : b.type === 'flat'
        ? plural(nights(b), 'night')
        : b.type === 'food'
          ? `${weekdayRange(b.days[0].date, b.days[b.days.length - 1].date)} · ${plural(mealCount, 'meal')}`
          : b.type === 'utsav'
            ? `${b.pkg} package`
            : null;

  // When: a range gets start | how long | end, one day gets one line. Food's days are its cards.
  const range: { a: DayKey; z: DayKey; from: string; to: string; span: string } | null = stay
    ? stay.end > stay.start
      ? {
          a: stay.start,
          z: stay.end,
          from: 'Check-in',
          to: 'Check-out',
          span: plural(nights(stay), 'night'),
        }
      : null
    : span && span.end > span.start
      ? {
          a: span.start,
          z: span.end,
          from: 'Starts',
          to: 'Ends',
          span: plural(daysBetween(span.start, span.end) + 1, 'day'),
        }
      : null;
  const oneDay: DayKey | null = b.type === 'food' || range ? null : startOf(b);
  const startRel = live ? relDay(startOf(b), now) : null;
  // Check-out by 11 AM: a room only (a flat has no late check-out rule).
  const byEleven =
    live && room && range
      ? daysBetween(todayKey(now), range.z) === 0
        ? 'Today, by 11 AM'
        : 'By 11 AM'
      : null;

  // A stay, day by day (owner, 22 Oct: "beautiful, low effort"; Roadtrippers' itinerary, Flighty's
  // calm type): the journey there, check-in, each day's meals, check-out and the way back.
  const RC = 'Research Centre';
  const linked = b.type === 'stay' && live && !ranOut;
  const days: StayDay[] = [];
  if (stay && range) {
    for (let k = range.a; k <= range.z; k = addDays(k, 1)) {
      const items: DayItem[] = [];
      for (const x of linked ? mine : []) {
        if (
          x.type === 'travel' &&
          x.status !== 'cancelled' &&
          x.date === k &&
          x.bookedFor === b.bookedFor &&
          (x.drop === RC || x.pickup === RC)
        ) {
          const there = x.drop === RC;
          const t = there ? 'Journey there' : 'Return journey';
          const st = pillOf(x).text;
          items.push({
            kind: there ? 'there' : 'back',
            x,
            said: [t, there ? `From ${x.pickup}` : `To ${x.drop}`, st === 'Confirmed' ? null : st]
              .filter(Boolean)
              .join(', '),
          });
        }
        if (x.type === 'food' && x.status === 'confirmed') {
          const d = x.days.find((y) => y.date === k && y.person === b.bookedFor);
          if (d?.meals.length)
            items.push({
              kind: 'meals',
              id: x.id,
              meals: MEALS.map((m) => m.label).filter((m) => d.meals.includes(m)),
            });
        }
      }
      const rank = { there: 0, meals: 1, back: 2 } as const;
      items.sort((p, q) => rank[p.kind] - rank[q.kind]);
      const edge = k === range.a ? 'in' : k === range.z ? 'out' : null;
      // A middle day with only the same meals as the day before folds into its line.
      const prev = days[days.length - 1];
      // Owner, 23 Oct ("nothing in between"): days with no meals show as one quiet line too.
      const same = (p: StayDay | undefined) =>
        !!p &&
        !p.edge &&
        !edge &&
        daysBetween(p.to ?? p.date, k) === 1 &&
        ((p.items.length === 1 &&
          items.length === 1 &&
          p.items[0].kind === 'meals' &&
          items[0].kind === 'meals' &&
          p.items[0].meals.join() === items[0].meals.join()) ||
          (p.items.length === 0 && items.length === 0));
      if (same(prev)) prev.to = k;
      else if (edge || items.length || linked)
        days.push({
          date: k,
          edge,
          right: k === range.a ? startRel : k === range.z ? byEleven : null,
          items,
        });
    }
  }

  // Owner, 23 Oct: "nothing about travel in here": a live stay with no journey says so.
  const noTravel = linked && !days.some((x) => x.items.some((it) => it.kind !== 'meals'));

  // Cancel sits in the bottom bar, in reach of the thumb. The sheet asks before a booking goes;
  // meals go on the bar's own button (tick, Cancel), as in the old app.
  const cancel =
    b.type === 'food'
      ? null
      : plan.allowed && !ranOut
        ? {
            text: 'Cancel booking',
            color: TONE.bad.ink,
            onPress: () => nav.push(`/design-lab/v4/cancel-sheet?id=${b.id}`),
          }
        : null;
  return (
    <FlowPage
      testID="Booking detail page"
      title={catOfType(b.type).key}
      compact
      primary={
        due && !ranOut
          ? {
              text: `Pay ${rupees(b.amount)}`,
              onPress: () => nav.push(`/design-lab/v4/pending-payments?pick=${b.id}`),
            }
          : picked.length
            ? {
                text: `Cancel ${picked.length} ${picked.length === 1 ? 'meal' : 'meals'}`,
                onPress: () => cancelPicked(picked),
              }
            : undefined
      }
      secondary={
        b.type === 'food' && picked.length
          ? (() => {
              const all = mealSelectAll(mealLines([b], now, undefined, 'all'), picked, b.id);
              return all ? { ...all, color: L.accent } : undefined;
            })()
          : (cancel ?? undefined)
      }>
      <View style={{ gap: 12 }}>
        <PageCard testID="Booking card">
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
              <Txt v="title" accessibilityRole="header" style={{ flex: 1 }}>
                {title}
              </Txt>
              {due && !ranOut && payLeft !== null ? (
                <View style={{ paddingTop: 1 }}>
                  <PayChip
                    id="Payment due"
                    min={payLeft}
                    pill
                    said={`${chipWord(payLeft)} to pay`}
                  />
                </View>
              ) : (due && !ranOut) || (b.type === 'food' && b.status === 'confirmed') ? null : (
                <View style={{ paddingTop: 1 }}>
                  <StatusPill b={b} now={now} />
                </View>
              )}
            </View>
            {sub ? <Txt v="sub">{sub}</Txt> : null}
          </View>

          {b.type === 'food' ? (
            <>
              <Hair />
              <MealList foods={[b]} now={now} pickId={b.id} />
            </>
          ) : null}

          {range || oneDay ? (
            <>
              <Hair />
              {stay && range ? (
                <StayDays
                  days={days}
                  showEmpty={linked}
                  onMeals={(id, day) => nav.push(`/design-lab/v4/booking/${id}?day=${day}`)}
                />
              ) : range ? (
                <Ends
                  from={range.from}
                  to={range.to}
                  a={range.a}
                  z={range.z}
                  span={range.span}
                  underA={startRel}
                  underZ={byEleven}
                />
              ) : (
                <OneDay day={oneDay!} under={startRel} />
              )}
            </>
          ) : null}

          {trip ? (
            <>
              <Hair />
              <View testID="Journey route" style={{ gap: 12 }}>
                <View>
                  <Stop label="Pickup" place={trip.pickup} right={trip.bus?.departure} />
                  <Stop label="Drop" place={trip.drop} last />
                </View>
              </View>
            </>
          ) : null}

          {facts.length || noTravel ? (
            <>
              <Hair />
              <View testID="Booking facts" style={{ gap: 12 }}>
                {(noTravel
                  ? [...facts, { label: 'Travel', value: 'Not booked', testID: 'No travel row' }]
                  : facts
                ).map((r) => (
                  <Row key={r.label} r={r} />
                ))}
              </View>
            </>
          ) : null}

          {money ? (
            <>
              <Hair />
              <View
                testID={money.ok ? 'Credit line' : 'Booking money'}
                accessible
                accessibilityLabel={money.said ?? `${money.label}, ${money.value}`}
                style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
                <Txt v="sub" style={{ flex: 1 }}>
                  {money.label}
                </Txt>
                <Txt
                  v="headline"
                  color={money.ok ? TONE.ok.ink : undefined}
                  style={{ fontVariant: ['tabular-nums'] }}>
                  {money.value}
                </Txt>
              </View>
            </>
          ) : null}

          {trip?.bus ? (
            <>
              <Hair />
              <View testID="Also booked" style={{ marginVertical: -6 }}>
                <CardLink
                  icon="people-outline"
                  text={`${trip.bus.name} · ${trip.bus.coordinator}`}
                  label="View bus group details"
                  onPress={() => nav.push(`/design-lab/v4/bus-group?id=${trip.id}`)}
                />
              </View>
            </>
          ) : null}
        </PageCard>
      </View>

      {(due && !ranOut) || picked.length || cancel ? null : (
        <View style={{ height: insets.bottom }} />
      )}
    </FlowPage>
  );
}

/* ───────────── the bus group sheet ───────────── */

export function BusGroupSheet() {
  const L = useLook();
  const { id } = useLocalSearchParams<{ id: string }>();
  const added = useMyBookings((s) => s.added);
  const patch = useMyBookings((s) => s.patch);
  const b = allBookings(added, patch).find((x) => x.id === id);
  const bus = b?.type === 'travel' ? b.bus : undefined;
  const rows = bus
    ? [
        { label: 'Bus', value: bus.name },
        { label: 'Departure time', value: bus.departure },
        { label: 'Co-ordinator', value: bus.coordinator },
        { label: 'Contact number', value: bus.phone },
      ]
    : [];
  return (
    <View
      testID="Bus group sheet"
      style={{ paddingHorizontal: 24, paddingTop: 28, paddingBottom: 24, gap: 20 }}>
      <Txt v="title">Bus group</Txt>
      <Card>
        {rows.map((r, i) => (
          <Fact key={r.label} label={r.label} value={r.value} first={i === 0} />
        ))}
      </Card>
      <Txt v="caption">Departure time is for your pickup point.</Txt>
      <Btn text="Close bus group" tone="quiet" onPress={() => nav.back()} />
      <View style={{ height: 0, backgroundColor: L.bg }} />
    </View>
  );
}

/* ───────────── the cancel sheet ───────────── */

/** Route: /design-lab/v4/cancel-sheet?id=<booking>. One sheet for a booking and for picked meals. */
export function CancelSheet() {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useLab((s) => s.now);
  const added = useMyBookings((s) => s.added);
  const patch = useMyBookings((s) => s.patch);
  const keys = usePicks((s) => s.keys);
  const done = useRef(false);
  const b = allBookings(added, patch).find((x) => x.id === id);
  if (!b) return null;
  const food = b.type === 'food';
  const plan = cancelPlan(b, now);
  const picks = food
    ? keys
        .map((k) => k.split('|') as [DayKey, string])
        .sort((p, q) => (p[0] === q[0] ? 0 : p[0] < q[0] ? -1 : 1))
    : [];
  const t = textsOf(b);
  const confirm = () => {
    if (done.current) return;
    done.current = true;
    if (b.type === 'food') {
      cancelMeals(b, keys, now);
    } else {
      useMyBookings.setState((s) => ({
        patch: {
          ...s.patch,
          [b.id]: {
            status: 'cancelled' as const,
            ...(plan.credit ? { credited: plan.credit } : {}),
          },
        },
      }));
    }
    haptic.light();
    nav.back();
  };
  return (
    <View
      testID="Cancel sheet"
      style={{
        paddingHorizontal: 24,
        paddingTop: 28,
        paddingBottom: process.env.EXPO_OS === 'ios' ? 8 : insets.bottom + 16,
        gap: 20,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Txt v="title" accessibilityRole="header" style={{ flex: 1 }}>
          {food ? 'Cancel these meals?' : 'Cancel this booking?'}
        </Txt>
        <CircleBtn icon="close" label="Close" onPress={() => nav.back()} />
      </View>
      <View
        testID="Cancel summary"
        style={{
          backgroundColor: L.card,
          borderRadius: R.card,
          borderCurve: 'continuous',
          padding: 20,
          gap: 14,
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ico name={ICON[b.type]} size={20} color={L.ink2} />
          <Txt v="body" style={{ flex: 1, fontFamily: L.sansMedium }}>
            {SERVICE[b.type]}
          </Txt>
        </View>
        {food ? (
          picks.map(([date, m]) => (
            <Txt key={`${date}|${m}`} testID={`Cancel meal ${date} ${m}`} v="sub" c="ink">
              {`${weekdayShort(date)} · ${m}`}
            </Txt>
          ))
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Ico name="calendar-outline" size={20} color={L.ink2} />
            <View style={{ flex: 1, gap: 1 }}>
              <Txt v="headline" style={{ fontVariant: ['tabular-nums'] }}>
                {weekdayRange(startOf(b), endOf(b))}
              </Txt>
              <Txt v="caption">
                {[t.sub, forWho(b) ? `For ${forWho(b)}` : null].filter(Boolean).join(' · ')}
              </Txt>
            </View>
          </View>
        )}
      </View>
      {plan.credit ? <CreditLine text={`${rupees(plan.credit)} back as Stay credit`} /> : null}
      {!food && !plan.credit && plan.note ? (
        <Txt testID="No credit note" v="sub">
          {plan.note}
        </Txt>
      ) : null}
      {food && b.pay === 'paid' && b.amount > 0 ? <CreditLine text="Back as Food credit" /> : null}
      <View style={{ gap: 10 }}>
        <Btn text={food ? 'Yes, cancel meals' : 'Yes, cancel booking'} onPress={confirm} />
        <Btn text={food ? 'Keep meals' : 'Keep booking'} tone="quiet" onPress={() => nav.back()} />
      </View>
    </View>
  );
}
