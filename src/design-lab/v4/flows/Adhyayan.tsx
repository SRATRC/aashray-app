// Raj Adhyayan, the Book tab's Adhyayan category (S9). The same page as Raj Sharan, Raj Prasad and
// Raj Pravas (owner-approved skeleton): cards where one is open at a time (Shibir, Who's coming),
// and the white bar with the one action.
// - Shibir: the upcoming shibirs by month, as the backend sends them (FetchAllShibir, by start
//   date: adhyayanBooking.controller.js L35-55). Each row: title, dates, Swadhyay Karta, place,
//   price, and "Only N spots left" at 10 or fewer, or "Waitlist only" (docs §07 L99).
// - Who's coming: the merged party. Guest status: yourself only (docs §07 L101). Guests and
//   Mumukshus in one booking needs a backend change before ship (guestBooking is one party type).
// - Seats go one person at a time; the rest wait at no charge (adhyayanBooking.helper.js
//   L161-172). A full shibir: a note, and Join waitlist at ₹0 goes straight to Request Received.
// - Anyone who already holds this shibir blocks the whole booking, named (L68-78).
// - Review: away from the Research Centre it has no add-ons (docs §07 L102).
// Refs: research/v4-design/S9-refs.md.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  BarBtn,
  BookBar,
  COLLAPSE_MS,
  StayCard,
  Tick,
  WhoList,
  partyShortFix,
  peopleWord,
  whoValue,
} from '../BookHub';
import { weekdayRange } from '../Flow';
import {
  attendees,
  holdOf,
  labMember,
  quote,
  rupees,
  useDraft,
  validate,
  type Draft,
  type Hold,
} from '../booking';
import { Press, Txt, haptic } from '../kit';
import { useLook } from '../look';
import { daysBetween, rangeShort, shibirs, todayKey, useLab, type Shibir } from '../mock';
import { nav } from '../nav';
import { bookNow } from './Review';

type CardKey = 'shibir' | 'who';

/** The seats in plain words (docs §07 L99). */
export const seatWord = (n: number) =>
  n === 0
    ? 'Waitlist only'
    : n <= 10
      ? `Only ${n} ${n === 1 ? 'spot' : 'spots'} left`
      : 'Spots available';
/** What you already hold, as it reads on the row (a "Booked" tag: S9 ref 9). */
export const HELD: Record<Hold, string> = {
  confirmed: 'You are booked',
  waitlist: 'You are on the waitlist',
  due: 'Your payment is due',
};
export const FULL_NOTE =
  'This shibir is full. You can still book: you join the waitlist, and nothing is charged.';

const upcoming = (today: string) =>
  shibirs
    .filter((s) => daysBetween(today, s.end) >= 0)
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));

export function AdhyayanBody({ guest }: { guest: boolean }) {
  const draft = useDraft();
  const { begin, set } = draft;
  useEffect(() => {
    const was = useDraft.getState().type;
    begin('adhyayan');
    // A new booking when coming from another category: its dates are not this shibir's.
    if (was !== 'adhyayan') set({ start: undefined, end: undefined, shibirId: undefined });
    if (!useDraft.getState().party) set({ party: { self: true } });
  }, [begin, set]);
  // With Guest status you book only for yourself (docs §07 L101).
  useEffect(() => {
    const s = useDraft.getState();
    if (guest && (s.mumukshus.length || s.guests.length)) set({ mumukshus: [], guests: [] });
  }, [guest, set]);
  const now = useLab((s) => s.now);
  const credit = useLab((s) => s.stayCredit);
  const status = useLab((s) => s.resStatus);
  const today = todayKey(now);
  const list = upcoming(today);

  const mine = draft.type === 'adhyayan';
  const shibir = mine ? list.find((s) => s.id === draft.shibirId) : undefined;

  const [open, setOpen] = useState<CardKey | null>('shibir');
  const [barH, setBarH] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopClosing = () => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
  };
  useEffect(() => stopClosing, []);
  const openCard = (k: CardKey) => {
    if (open === k) return;
    stopClosing();
    setOpen(k);
    if (k === 'shibir') scroll.current?.scrollTo({ y: 0, animated: false });
  };
  // One tap is the shibir: its dates become the booking's, add-ons start over; then the card
  // closes and Who's coming opens.
  const onPick = (s: Shibir) => {
    if (closing.current) return;
    haptic.select();
    set({ shibirId: s.id, start: s.start, end: s.end, addons: {} });
    closing.current = setTimeout(() => {
      closing.current = null;
      setOpen('who');
    }, COLLAPSE_MS);
  };

  const people = attendees(draft);
  const others = [...draft.mumukshus, ...draft.guests].map((p) => p.name.trim() || 'New guest');
  const onIt = draft.party?.self ?? true;
  const nobody = !onIt && others.length === 0;
  const who = { ...labMember(credit), resStatus: status };
  const q = quote(mine ? draft : { ...draft, shibirId: undefined }, who);
  const blocked =
    mine && shibir ? validate('adhyayan', draft, now) : 'Choose a shibir to continue.';
  const held = shibir ? people.some((p) => holdOf(draft, p, 'adhyayan', shibir.id)) : false;
  const shortFix = !shibir
    ? 'Choose a shibir'
    : nobody
      ? "Choose who's coming"
      : blocked
        ? (partyShortFix(draft) ?? (held ? "Edit who's coming" : "Check who's coming"))
        : null;
  const waitAll = !blocked && q.waitlisted;
  const waitSome = !blocked && q.partWaitlisted;
  // The bar's line: the rule, naming the person; or what the waitlist means.
  const note =
    shibir && blocked && !nobody
      ? blocked
      : waitAll
        ? FULL_NOTE
        : waitSome
          ? `Only ${shibir?.spotsLeft} ${shibir?.spotsLeft === 1 ? 'seat is' : 'seats are'} left. The others join the waitlist at no charge.`
          : undefined;
  // Owner, 20 Oct: no placeholder price; the bar has a total only when there is one.
  const total = !shibir || blocked ? '' : rupees(q.total);
  const sub = `${shibir ? rangeShort(shibir.start, shibir.end) : 'Choose a shibir'} · ${people.length ? peopleWord(people.length) : 'No one yet'}`;

  return (
    <View testID="Adhyayan body" style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        testID="Adhyayan scroll"
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingTop: 10,
          gap: 8,
          paddingBottom: barH + 12,
        }}>
        <StayCard
          id="Shibir"
          value={shibir ? shibir.title : 'Choose a shibir'}
          open={open === 'shibir'}
          onOpen={() => openCard('shibir')}>
          <ShibirList list={list} picked={shibir?.id} draft={draft} onPick={onPick} />
        </StayCard>
        <StayCard
          id="Who's coming"
          title="Who's coming?"
          value={whoValue(onIt, others)}
          open={open === 'who'}
          onOpen={() => openCard('who')}>
          <WhoList
            guest={guest}
            onAddSomeone={() => nav.push('/design-lab/v4/add-someone')}
            onEdit={(id) => nav.push({ pathname: '/design-lab/v4/add-someone', params: { id } })}
          />
        </StayCard>
      </ScrollView>
      <BookBar total={total} sub={sub} note={note} muted={!!blocked} onHeight={setBarH}>
        {waitAll ? (
          <BarBtn
            text="Join waitlist"
            fix={null}
            onPress={() => {
              // Nothing is charged: booked here on the waitlist, and staff confirm it.
              if (!nav.hold()) return;
              bookNow(q);
              nav.pushHeld('/design-lab/v4/result?kind=received');
            }}
          />
        ) : (
          <BarBtn
            text="Review"
            shown={shortFix}
            fix={blocked}
            onPress={() =>
              nav.push({ pathname: '/design-lab/v4/book/[type]', params: { type: 'review' } })
            }
          />
        )}
      </BookBar>
    </View>
  );
}

const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** The shibirs under a month header each: rows, no columns (S9 refs 3 and 6). */
function ShibirList({
  list,
  picked,
  draft,
  onPick,
}: {
  list: Shibir[];
  picked?: string;
  draft: Draft;
  onPick: (s: Shibir) => void;
}) {
  const months: { month: string; rows: Shibir[] }[] = [];
  for (const s of list) {
    const m = MONTH_LONG[Number(s.start.slice(5, 7)) - 1];
    const last = months[months.length - 1];
    if (last && last.month === m) last.rows.push(s);
    else months.push({ month: m, rows: [s] });
  }
  return (
    <View testID="Shibir list" style={{ paddingBottom: 8 }}>
      {months.map((g, gi) => (
        <View key={g.month} testID={`Month ${g.month}`} style={{ paddingTop: gi === 0 ? 0 : 24 }}>
          {/* Owner, 20 Oct: the month was lost in the rows. Ink headline with air above it. */}
          <Txt
            v="headline"
            accessibilityRole="header"
            style={{ paddingHorizontal: 20, paddingBottom: 4 }}>
            {g.month}
          </Txt>
          {g.rows.map((s, i) => (
            <ShibirRow
              key={s.id}
              s={s}
              on={picked === s.id}
              hold={holdOf(draft, draft.self, 'adhyayan', s.id)}
              first={i === 0}
              onPress={() => onPick(s)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function ShibirRow({
  s,
  on,
  hold,
  first,
  onPress,
}: {
  s: Shibir;
  on: boolean;
  hold: Hold | null;
  first: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  const dates = weekdayRange(s.start, s.end);
  const status = hold ? HELD[hold] : seatWord(s.spotsLeft);
  return (
    <Press
      testID={s.title}
      label={`${s.title}, ${dates}, ${s.karta}, ${s.location}, ${rupees(s.price)}, ${status}`}
      role="radio"
      selected={on}
      scaleTo={0.99}
      onPress={onPress}
      style={{
        minHeight: 60,
        paddingHorizontal: 20,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: L.hair,
      }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="body" style={{ fontFamily: L.sansMedium }}>
          {s.title}
        </Txt>
        <Txt v="caption">
          {dates} · {s.karta}
        </Txt>
        <Txt v="caption">
          {s.location} · {rupees(s.price)}
        </Txt>
        <Txt testID={`${s.title} status`} v="caption" c="ink" style={{ fontFamily: L.sansMedium }}>
          {status}
        </Txt>
      </View>
      <Tick on={on} radio />
    </Press>
  );
}
