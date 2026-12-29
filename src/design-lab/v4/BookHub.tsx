// v4 Book tab, v2 (S4e). The owner's first mockup fixes the shape: the category's name, a row
// of category tabs, and for Raj Sharan one page of cards where one card is open at a time
// (When, Who's coming, Room). A white bar above the app's tab bar carries the total and the one
// action. Nothing is pushed until Review. There is no segmented control: Room is option rows
// (with My flat as one more row for flat owners), a day visit is a pill under the calendar once
// a check-in is picked, and Ground floor only is a switch. Parts and sources:
// research/run-lab/book-redesign/spec-v2.md.
// ?owner=0 hides My flat · ?status=guest lists only you in Who's coming.
// S5b: Add someone opens a sheet (AddSomeone.tsx). The Room card gives each person their own
// room once two or more are coming: one row per person, one open at a time (no segmented
// control, no scroll inside the page). My flat is one answer for the whole party.
// S7: My flat is priced (the owner free, everyone else ₹700 a night) and goes on to Review. The
// Food category is flows/Food.tsx, handed in by the tab route (`food`) so this file does not
// import it (Food imports this file). ?cat=food|stay picks the category.
import { useLocalSearchParams } from 'expo-router';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type ComponentRef,
} from 'react';
import { Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import Animated, {
  LinearTransition,
  ReduceMotion,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Circle, savedPerson } from './AddSomeone';
import { RangeCalendar } from './Calendar';
import { FlowPage, RuleLine, weekdayRange, weekdayShort } from './Flow';
import {
  FLOOR_WORD,
  ROOM_WORD,
  attendees,
  dayRoomRate,
  fullNightsIn,
  fullNote,
  isFlatStay,
  labMember,
  nightsOf,
  stayNights,
  utsavRefusal,
  personIssue,
  quote,
  rupees,
  stayDatesFix,
  stayRate,
  useDraft,
  validate,
  type Draft,
  type PartyList,
  type Person,
  type RoomKey,
} from './booking';
import { FlatNote } from './flows/Flat';
import { Ico, LinkBtn, ObjectSlot, Press, Txt, haptic, markStyle, type IcoName } from './kit';
import { EASE, R, shadowCard, useLook } from './look';
import {
  addDays,
  applyLabParams,
  bookTiles,
  bookings,
  groupPhone,
  isFullNight,
  member,
  savedPeople,
  todayKey,
  useLab,
  utsavs,
  type BookingType,
  type DayKey,
} from './mock';
import { nav } from './nav';

/* ───────────── the tab ───────────── */

type Cat = 'Stay' | 'Food' | 'Travel' | 'Adhyayan' | 'Utsav';
/** The real app's category order (owner mockup). The icon fills in when the tab is picked. */
const CATS: { key: Cat; type: BookingType; on: IcoName; off: IcoName }[] = [
  { key: 'Stay', type: 'stay', on: 'bed', off: 'bed-outline' },
  { key: 'Food', type: 'food', on: 'restaurant', off: 'restaurant-outline' },
  { key: 'Travel', type: 'travel', on: 'bus', off: 'bus-outline' },
  { key: 'Adhyayan', type: 'adhyayan', on: 'book', off: 'book-outline' },
  { key: 'Utsav', type: 'utsav', on: 'flower', off: 'flower-outline' },
];
export const tileOf = (t: BookingType) => bookTiles.find((x) => x.key === t)!;

/** S7: `food` is the Food category's body (flows/Food.tsx). Unset, Food says it comes next.
 * S8: `travel` is the Travel category's (flows/Travel.tsx), the same way. */
export function BookTab({
  food: Food,
  travel: Travel,
  adhyayan: Adhyayan,
  utsav: Utsav,
}: {
  food?: ComponentType<{ guest: boolean }>;
  travel?: ComponentType<{ guest: boolean }>;
  /** S9: Raj Adhyayan and Raj Utsav, handed in by the route like Food and Travel. */
  adhyayan?: ComponentType<{ guest: boolean }>;
  utsav?: ComponentType<{ guest: boolean }>;
}) {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const key = JSON.stringify(params);
  useEffect(() => applyLabParams(params), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const owner = useLab((s) => s.isFlatOwner);
  const guest = useLab((s) => s.resStatus) === 'GUEST';
  // S6: a finished booking resets the draft; the Stay body starts over with it (its cards).
  const gen = useDraft((s) => s.gen);
  // All five for everyone: guests can book travel too (owner, overturning MAP §D).
  const [picked, setPicked] = useState<Cat>('Stay');
  const cat = CATS.find((c) => c.key === picked) ?? CATS[0];
  // S7: a link can open a category (?cat=food). A tab tapped after that wins until the link changes.
  const linked = CATS.find((c) => c.type === params.cat)?.key;
  useEffect(() => {
    if (linked) setPicked(linked);
  }, [linked, key]);

  return (
    <View testID="Book page" style={{ flex: 1, backgroundColor: L.bg }}>
      <View
        style={{
          backgroundColor: L.card,
          paddingTop: insets.top,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: L.hair,
        }}>
        <View style={{ height: 36, alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="headline" accessibilityRole="header">
            {tileOf(cat.type).title}
          </Txt>
        </View>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', paddingHorizontal: 4 }}>
          {CATS.map((c) => (
            <CatTab key={c.key} cat={c} on={c.key === cat.key} onPress={() => setPicked(c.key)} />
          ))}
        </View>
      </View>
      {cat.key === 'Stay' ? (
        <StayBody key={gen} owner={owner} guest={guest} />
      ) : cat.key === 'Food' && Food ? (
        <Food key={gen} guest={guest} />
      ) : cat.key === 'Travel' && Travel ? (
        <Travel key={gen} guest={guest} />
      ) : cat.key === 'Adhyayan' && Adhyayan ? (
        <Adhyayan key={gen} guest={guest} />
      ) : cat.key === 'Utsav' && Utsav ? (
        <Utsav key={gen} guest={guest} />
      ) : (
        <Coming cat={cat.key} type={cat.type} />
      )}
    </View>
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
      label={cat.key}
      role="tab"
      selected={on}
      onPress={onPress}
      scaleTo={0.96}
      style={{ flex: 1, alignItems: 'center', paddingTop: 4, gap: 2 }}>
      <Ico name={on ? cat.on : cat.off} size={24} color={on ? L.ink : L.ink2} />
      <View style={{ paddingBottom: 9 }}>
        <Txt
          v="caption"
          color={on ? L.ink : L.ink2}
          style={on ? { fontFamily: L.sansMedium } : null}>
          {cat.key}
        </Txt>
        {/* The underline runs a little past the word, as in the mockup. */}
        {on ? (
          <View
            testID={`${cat.key} underline`}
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

/* ───────────── the categories not built yet ───────────── */

function Coming({ cat, type }: { cat: Cat; type: BookingType }) {
  const t = tileOf(type);
  return (
    <View
      testID={`${cat} body`}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 }}>
      <ObjectSlot icon={t.icon} />
      <View style={{ gap: 6, alignItems: 'center' }}>
        <Txt v="headline" center>
          {t.hint}
        </Txt>
        <Txt v="sub" center>
          Coming next in the lab.
        </Txt>
      </View>
    </View>
  );
}

/* ───────────── Raj Sharan ───────────── */

type CardKey = 'when' | 'who' | 'room';
/** How long a finished pick stays on screen before When closes and Who's coming opens. */
export const COLLAPSE_MS = 350;

/** The days of each Utsav the member has a live booking for. They get a dot. */
function attendedDays() {
  const out = new Set<DayKey>();
  for (const b of bookings) {
    if (b.type !== 'utsav' || b.status === 'cancelled') continue;
    const u = utsavs.find((x) => x.id === b.utsavId);
    if (!u) continue;
    for (let k = u.start; k <= u.end; k = addDays(k, 1)) out.add(k);
  }
  return out;
}

/**
 * One day tapped on the calendar. Returns the new dates and the error to show, or null.
 * A full night cannot be a check-in or sit inside the stay. A check-out that would cover one
 * is not taken: the check-in stays, and the error names the full nights. With that error
 * showing (`retry`), the next such tap starts a new stay there, so the full nights are never
 * a wall the member cannot get past. S7: `full` false (My flat) takes any day: a flat does not
 * use the rooms.
 */
export function pickDay(
  mode: 'range' | 'single',
  start: DayKey | undefined,
  end: DayKey | undefined,
  k: DayKey,
  retry = false,
  full = true
): { start?: DayKey; end?: DayKey; error: string | null } {
  const isFull = (x: DayKey) => full && isFullNight(x);
  if (mode === 'single')
    return isFull(k)
      ? { start, end: undefined, error: fullNote([k], true) }
      : { start: k, end: undefined, error: null };
  const asStart = () =>
    isFull(k) ? { start, end, error: fullNote([k]) } : { start: k, end: undefined, error: null };
  if (!start || end || k < start) return asStart();
  if (k === start) return { start, end, error: null };
  const nights = full ? fullNightsIn(start, k) : [];
  if (!nights.length) return { start, end: k, error: null };
  return retry ? asStart() : { start, end: undefined, error: fullNote(nights) };
}

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const peopleWord = (n: number) => (n === 1 ? '1 person' : `${n} people`);

/**
 * What the bar says about the draft. S5b: a price per person changes only `quote`. S7: My flat
 * names the choice until there are dates, then shows its price like a room (the owner alone is
 * Free).
 */
export function barFacts(d: Draft, flat = false, credit?: number, blocked = false) {
  const n = attendees(d).length;
  const day = d.mode === 'day';
  // Owner, 20 Oct: no placeholder price. Until there is a real total the bar has none.
  const from = '';
  if (!d.start || (!day && !d.end)) return { total: from, sub: 'Add dates' };
  // G2-fix1: the nights booked, less any Utsav nights the party attends.
  // G3-nits 1: a blocked bar never says "0 nights" (dates inside an attended Utsav); it shows the
  // nights picked, and the reason above says the Utsav covers them.
  const shown = flat || (blocked && stayNights(d) === 0) ? nightsOf(d.start, d.end) : stayNights(d);
  const what = day ? 'Day visit' : plural(shown, 'night');
  if (n === 0) return { total: from, sub: `${what} · No one yet` };
  // G2-fix2: a blocked bar has no total (the party's price adds nights that can never be booked).
  if (blocked) return { total: from, sub: `${what} · ${peopleWord(n)}` };
  const q = quote(d, labMember(credit));
  // "Free" only when nothing is charged (a day visit with no room). When credit pays a charge,
  // the bar shows ₹0 and says so: a ₹350 room paid by credit is not free.
  const free = q.lines.length > 0 && q.lines.every((l) => l.amount === 0 && !l.struck);
  const covered = !free && q.total === 0 && q.credit > 0;
  return {
    total: free ? 'Free' : rupees(q.total),
    sub: `${what} · ${peopleWord(n)}${covered ? ' · Paid by credit' : ''}`,
  };
}

/** Who's coming, closed: "You", "You + 2", "Meera Joshi", "Meera + 1" or "No one yet". */
export function whoValue(self: boolean, others: string[]) {
  if (self) return others.length ? `You + ${others.length}` : 'You';
  if (!others.length) return 'No one yet';
  if (others.length === 1) return others[0];
  return `${others[0].split(' ')[0]} + ${others.length - 1}`;
}

function StayBody({ owner, guest }: { owner: boolean; guest: boolean }) {
  const L = useLook();
  const draft = useDraft();
  const { begin, set, setSelf, patchPerson, start, end, mode, self, party } = draft;
  useEffect(() => {
    const was = useDraft.getState().type;
    begin('stay');
    // S7: coming from the Food tab starts a new stay. begin() keeps the dates on purpose (the v1
    // flows hand them on), but meal days are not a stay's nights.
    if (was !== 'stay') set({ start: undefined, end: undefined });
    // The v2 tab books a mixed party, and you are on it until you untick yourself.
    if (!useDraft.getState().party) set({ party: { self: true } });
  }, [begin, set]);
  // With Guest status you book only for yourself, so people added before the status changed
  // (the lab's ?status=guest) come off the booking instead of being counted out of sight.
  useEffect(() => {
    const s = useDraft.getState();
    if (guest && (s.mumukshus.length || s.guests.length)) set({ mumukshus: [], guests: [] });
  }, [guest, set]);
  const now = useLab((s) => s.now);
  const today = todayKey(now);
  const credit = useLab((s) => s.stayCredit);
  const dots = useMemo(() => attendedDays(), []);

  const day = mode === 'day';
  // A flat is booked by the night, so a day visit offers rooms for the day only. The owner's
  // My flat answer comes back when the visit has a check-out again. S7: kept on the draft, so
  // Review prices it; isFlatStay also drops it for a non-owner (?owner=0).
  const flat = isFlatStay(draft, { isFlatOwner: owner });
  const [open, setOpen] = useState<CardKey | null>('when');
  const [tapError, setTapError] = useState<string | null>(null);
  const [barH, setBarH] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Set while a finished pick waits to close When. A second tap in that time is ignored, so a
  // double tap on the check-out cannot start a new stay.
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopClosing = () => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
  };
  useEffect(() => stopClosing, []);

  // A flat does not use the rooms, so full nights do not stop it (S7).
  const datesFix = stayDatesFix(day, start, end, today, !flat);
  // A picked-but-wrong date (the lab clock moved past it) says so too, not only a bad tap.
  const whole = !!start && (day || !!end);
  const error = tapError ?? (whole ? datesFix : null);

  const openCard = (k: CardKey) => {
    if (open === k) return;
    stopClosing();
    setOpen(k);
    if (k === 'when') scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const closeWhenSoon = () => {
    stopClosing();
    closing.current = setTimeout(() => {
      closing.current = null;
      setOpen('who');
    }, COLLAPSE_MS);
  };
  const onPick = (k: DayKey) => {
    if (closing.current) return;
    const r = pickDay(day ? 'single' : 'range', start, end, k, !!tapError, !flat);
    setTapError(r.error);
    if (!r.error && r.start === start && r.end === end) {
      // The visit day tapped again confirms it. The check-in tapped again changes nothing.
      if (day && start) closeWhenSoon();
      return;
    }
    if (r.error) haptic.warn();
    else haptic.select();
    set({ start: r.start, end: r.end });
    if (!r.error && r.start && (day || r.end)) closeWhenSoon();
  };
  // The check-in becomes the visit day (a day visit has no check-out), and back again.
  const setDay = (on: boolean) => {
    stopClosing();
    setTapError(null);
    set({ mode: on ? 'day' : 'dates', end: undefined });
    if (on) {
      haptic.select();
      closeWhenSoon();
    }
  };
  // Each person's own answer. quote() prices each person by their own room and, on a day
  // visit, their own needRoom, so the Room card only patches the person it is about.
  const patchOne = (p: Person, patch: Partial<Person>) => {
    if (p.id === self.id) return setSelf(patch);
    const list: PartyList = draft.mumukshus.some((m) => m.id === p.id) ? 'mumukshus' : 'guests';
    patchPerson(list, p.id, patch);
  };

  const others = [...draft.mumukshus, ...draft.guests].map((p) => p.name.trim() || 'New guest');
  const onTrip = party?.self ?? true;
  const nobody = !onTrip && others.length === 0;
  const whenValue = !start
    ? 'Add dates'
    : day
      ? `${weekdayShort(start)} · Day visit`
      : end
        ? weekdayRange(start, end)
        : `From ${weekdayShort(start)}`;
  const people = attendees(draft);
  const blocked = validate('stay', draft, now, owner);
  const facts = barFacts(draft, flat, credit, !!blocked);
  // The button names a missing detail in a few words; the full sentence stays its hint. Dates
  // are left out: the bar already says "Add dates", and a date error shows in When.
  // G2-fix1: the backend refuses rooms inside an Utsav someone is not booked on. The bar says who
  // and what to do, in words, since the greyed button only has a hint.
  const utsavNote = blocked && blocked === utsavRefusal(draft, owner) ? blocked : undefined;
  const shortFix = blocked && !datesFix && !nobody ? partyShortFix(draft) : null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        testID="Book scroll"
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingTop: 10,
          gap: 8,
          paddingBottom: barH + 12,
        }}>
        <StayCard
          id="When"
          title="When are you coming?"
          value={whenValue}
          open={open === 'when'}
          onOpen={() => openCard('when')}>
          <View style={{ marginTop: 6 }}>
            <RangeCalendar
              mode={day ? 'single' : 'range'}
              min={today}
              start={start}
              end={day ? undefined : end}
              isFull={flat ? undefined : isFullNight}
              isDot={(k) => dots.has(k)}
              onPick={onPick}
            />
          </View>
          <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, gap: 6 }}>
            {error ? (
              <View testID="Dates error">
                <RuleLine text={error} />
              </View>
            ) : (
              <Txt
                testID="Picked dates"
                v="sub"
                c="ink"
                center
                style={{ fontFamily: L.sansMedium }}>
                {pickedLine(day, start, end)}
              </Txt>
            )}
            {/* A day visit is offered where the check-out would be chosen, once a check-in is
                picked: one more answer to "when", not a mode above the calendar. */}
            {!error && !day && start && !end ? <DayVisitPill onPress={() => setDay(true)} /> : null}
            {day ? (
              <View style={{ alignItems: 'center' }}>
                <LinkBtn text="Stay overnight instead" onPress={() => setDay(false)} />
              </View>
            ) : null}
            <Legend />
          </View>
        </StayCard>
        <StayCard
          id="Who's coming"
          title="Who's coming?"
          value={whoValue(onTrip, others)}
          open={open === 'who'}
          onOpen={() => openCard('who')}>
          <WhoList
            guest={guest}
            onAddSomeone={() => nav.push('/design-lab/v4/add-someone')}
            onEdit={(id) => nav.push({ pathname: '/design-lab/v4/add-someone', params: { id } })}
          />
        </StayCard>
        <StayCard
          id="Room"
          // A flat owner can still book a room (for themselves or for others), so My flat is
          // one more answer to the same question, not a card of its own. A day visit asks
          // whether a room is needed at all: no room is free, a room is the half-day price.
          title={day ? 'Need a room for the day?' : owner ? 'Where will you stay?' : 'Which room?'}
          value={flat ? 'My flat' : roomsValue(people, day)}
          open={open === 'room'}
          onOpen={() => openCard('room')}>
          <RoomBody
            people={people}
            day={day}
            owner={owner}
            flat={flat}
            setFlat={(on) => {
              setTapError(null);
              set({ flat: on });
            }}
            onPatch={patchOne}
          />
        </StayCard>
      </ScrollView>
      <BookBar
        total={facts.total}
        sub={facts.sub}
        note={utsavNote}
        muted={!!blocked}
        onHeight={setBarH}>
        <BarBtn
          text={nobody ? "Choose who's coming" : 'Review'}
          shown={shortFix}
          fix={blocked}
          onPress={() =>
            nav.push({ pathname: '/design-lab/v4/book/[type]', params: { type: 'review' } })
          }
        />
      </BookBar>
    </View>
  );
}

/**
 * The white bar over the app's tab bar: the total, a line on what it covers, and the one
 * action (`children`). Shared by Raj Sharan and Raj Prasad (S7).
 */
export function BookBar({
  total,
  sub,
  note,
  muted,
  onHeight,
  children,
}: {
  total: string;
  sub: string;
  /** Why the action is blocked, when the member needs the words (not just a hint). */
  note?: string;
  /** Blocked: a total, if there is one, is greyed. */
  muted?: boolean;
  onHeight: (h: number) => void;
  children: ReactNode;
}) {
  const L = useLook();
  const insets = useSafeAreaInsets();
  // iOS: the screen runs under the glass tab bar; the bottom inset already includes that bar.
  const padB = (Platform.OS === 'ios' ? insets.bottom : 0) + 10;
  return (
    <View
      testID="Book bar"
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: L.card,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: L.hair,
        paddingTop: 10,
        paddingBottom: padB,
        paddingHorizontal: 20,
      }}>
      {note ? (
        <View testID="Bar note" accessible accessibilityLabel={note} style={{ paddingBottom: 8 }}>
          <Txt v="caption" c="ink">
            {note}
          </Txt>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12 }}>
        <View style={{ flex: 1 }} accessible accessibilityLabel={total ? `${total}, ${sub}` : sub}>
          {/* Owner, 20 Oct: no "From ₹700" or "Fare later". With no real total, the summary
              is the bar's one line. */}
          {total ? (
            <Txt
              testID="Total"
              v="headline"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{
                fontSize: 19,
                lineHeight: 24,
                fontVariant: ['tabular-nums'],
                ...(muted ? { color: L.ink3 } : null),
              }}>
              {total}
            </Txt>
          ) : null}
          <Txt
            testID="Bar summary"
            v={total ? 'caption' : 'sub'}
            c={total ? undefined : 'ink'}
            numberOfLines={1}>
            {sub}
          </Txt>
        </View>
        {children}
      </View>
    </View>
  );
}

function pickedLine(day: boolean, start?: DayKey, end?: DayKey) {
  if (day) return start ? `${weekdayShort(start)} · Day visit` : 'Choose your visit day';
  if (!start) return 'Choose check-in';
  if (!end) return `${weekdayShort(start)} – choose check-out`;
  return `${weekdayShort(start)} – ${weekdayShort(end)} (${plural(nightsOf(start, end), 'night')})`;
}

/** The Room card, closed: "AC", "AC · Ground floor", "2 AC · 1 Non AC" or "No room". */
export function roomsValue(people: Person[], day: boolean) {
  if (!people.length) return 'No one yet';
  const words = people.map((p) => (day && p.needRoom !== 'yes' ? 'No room' : ROOM_WORD[p.room]));
  if (words.every((w) => w === words[0])) {
    const ground = words[0] !== 'No room' && people.every((p) => p.floor === 'SC');
    return ground ? `${words[0]} · ${FLOOR_WORD.SC}` : words[0];
  }
  return [ROOM_WORD.ac, ROOM_WORD.nac, 'No room']
    .map((w) => ({ w, n: words.filter((x) => x === w).length }))
    .filter((x) => x.n > 0)
    .map((x) => `${x.n} ${x.w}`)
    .join(' · ');
}

/** One person's answer with its price: "AC · ₹1,100 a night", "No room · Free". */
function roomLine(p: Person, day: boolean) {
  if (day && p.needRoom !== 'yes') return 'No room · Free';
  const price = day
    ? `${rupees(dayRoomRate(p.room))} for the day`
    : `${rupees(stayRate(p.room))} a night`;
  return `${ROOM_WORD[p.room]} · ${price}${p.floor === 'SC' ? ` · ${FLOOR_WORD.SC}` : ''}`;
}

/** What a guest's missing detail turns the bar's button into. */
const SHORT_FIX: Record<string, string> = {
  'Add a name': "Add the guest's name",
  'Choose a gender': "Add the guest's gender",
  'Choose a guest type': 'Add the guest type',
  'Add a phone number': "Add the guest's number",
  'Number already on this booking': 'Remove repeat number',
};

/**
 * The fix the bar's button names, in a few words, or null when the party is complete. One
 * guest with one gap gets that gap; more than that gets the general fix.
 */
export function partyShortFix(d: Draft): string | null {
  const gaps = d.guests
    .map((p) => personIssue('guests', p, d.guests))
    .filter((x): x is string => !!x);
  if (gaps.length > 1) return "Add guests' details";
  if (gaps.length === 1) return SHORT_FIX[gaps[0]] ?? "Add the guest's details";
  if (d.mumukshus.some((p) => personIssue('mumukshus', p, d.mumukshus)))
    return 'Check Mumukshu number';
  return null;
}

/** Left edge of a choice under a person's row: past the 40 pt circle, in line with the name. */
const INSET = 66;

/**
 * Room, expanded. One person: their answer as one list, and My flat for an owner. More people:
 * a row each with its answer and price, and one row expanded at a time with that person's
 * choices under it (Booking.com, seats per flight). For a party, My flat is one answer for all.
 */
function RoomBody({
  people,
  day,
  owner,
  flat,
  setFlat,
  onPatch,
}: {
  people: Person[];
  day: boolean;
  owner: boolean;
  flat: boolean;
  setFlat: (on: boolean) => void;
  onPatch: (p: Person, patch: Partial<Person>) => void;
}) {
  const L = useLook();
  const selfId = useDraft((x) => x.self.id);
  // The expanded person. Unset (or someone since removed) means the first; '' means none.
  const [shownId, setShownId] = useState<string>();
  const canFlat = owner && !day;
  if (!people.length)
    return (
      <Txt testID="Room note" v="caption" style={{ paddingHorizontal: 20, paddingBottom: 16 }}>
        Choose who&apos;s coming first.
      </Txt>
    );
  if (people.length === 1) {
    const p = people[0];
    return (
      <View style={{ paddingBottom: 10 }}>
        <RoomChoices
          p={p}
          day={day}
          off={flat}
          onPatch={(patch) => {
            setFlat(false);
            onPatch(p, patch);
          }}
          extra={
            canFlat ? (
              <Choice
                title="My flat"
                sub="Your flat, for you or your guests"
                on={flat}
                onPress={() => setFlat(true)}
              />
            ) : null
          }
        />
        {flat ? <FlatNote /> : null}
      </View>
    );
  }
  if (flat)
    return (
      <View style={{ paddingBottom: 12 }}>
        <Choice
          title="My flat"
          sub="Your flat, for the whole party"
          on
          onPress={() => setFlat(true)}
        />
        <FlatNote />
        <View style={{ alignItems: 'center', paddingTop: 8 }}>
          <LinkBtn text="Choose rooms instead" onPress={() => setFlat(false)} />
        </View>
      </View>
    );
  const cur = shownId === '' ? '' : people.some((p) => p.id === shownId) ? shownId : people[0].id;
  return (
    <View style={{ paddingBottom: 10 }}>
      {people.map((p) => {
        const on = p.id === cur;
        const you = p.id === selfId;
        return (
          <View
            key={p.id}
            style={
              on
                ? {
                    marginHorizontal: 8,
                    paddingBottom: 6,
                    backgroundColor: L.bg,
                    borderRadius: R.input,
                    borderCurve: 'continuous',
                  }
                : undefined
            }>
            <PersonRoomRow
              title={you ? 'You' : p.name.trim() || 'New guest'}
              name={you ? member.full : p.name}
              line={roomLine(p, day)}
              shown={on}
              onPress={() => setShownId(on ? '' : p.id)}
            />
            {on ? (
              <RoomChoices p={p} day={day} inset onPatch={(patch) => onPatch(p, patch)} />
            ) : null}
          </View>
        );
      })}
      {canFlat ? (
        <>
          <Rule />
          <Choice
            title="My flat"
            sub="Your flat, for the whole party"
            on={false}
            onPress={() => setFlat(true)}
          />
        </>
      ) : null}
    </View>
  );
}

/** A person in Room: who, and their answer with its price. A tap shows their choices. */
function PersonRoomRow({
  title,
  name,
  line,
  shown,
  onPress,
}: {
  title: string;
  name: string;
  line: string;
  shown: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      testID={`${title} room`}
      label={`${title}, ${line}`}
      hint={shown ? undefined : 'Shows their room choices'}
      scaleTo={0.99}
      onPress={onPress}
      style={{
        minHeight: 60,
        paddingHorizontal: shown ? 12 : 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
      }}>
      <Circle name={name} />
      <View style={{ flex: 1 }}>
        <Txt v="body" style={{ fontFamily: L.sansMedium }}>
          {title}
        </Txt>
        <Txt v="caption" numberOfLines={1}>
          {line}
        </Txt>
      </View>
      <Ico name={shown ? 'chevron-up' : 'chevron-down'} size={18} color={L.ink3} />
    </Press>
  );
}

/**
 * One person's room: no room (a day visit only), Non AC or AC with the price, then Ground
 * floor only as a switch set apart by a rule, so it never reads as one more room. `off` shows
 * none picked (My flat is), and `extra` sits after the rooms.
 */
function RoomChoices({
  p,
  day,
  inset,
  off,
  extra,
  onPatch,
}: {
  p: Person;
  day: boolean;
  inset?: boolean;
  off?: boolean;
  extra?: ReactNode;
  onPatch: (patch: Partial<Person>) => void;
}) {
  const none = day && p.needRoom !== 'yes';
  const room = (k: RoomKey) => (
    <Choice
      inset={inset}
      title={ROOM_WORD[k]}
      sub={day ? `${rupees(dayRoomRate(k))} for the day` : `${rupees(stayRate(k))} a night`}
      on={!off && !none && p.room === k}
      onPress={() => onPatch(day ? { needRoom: 'yes', room: k } : { room: k })}
    />
  );
  return (
    <>
      {day ? (
        <Choice
          inset={inset}
          title="No room"
          sub="Free"
          on={none}
          onPress={() => onPatch({ needRoom: 'no' })}
        />
      ) : null}
      {room('nac')}
      {room('ac')}
      {extra}
      {off || none ? null : (
        <>
          <Rule inset={inset} />
          <SwitchRow
            inset={inset}
            title="Ground floor only"
            sub="For anyone who cannot use stairs"
            value={p.floor === 'SC'}
            onChange={(on) => onPatch({ floor: on ? 'SC' : 'n' })}
          />
        </>
      )}
    </>
  );
}

export function Rule({ inset }: { inset?: boolean }) {
  const L = useLook();
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        backgroundColor: L.hair,
        marginLeft: inset ? INSET : 20,
        marginRight: inset ? 12 : 20,
        marginVertical: 6,
      }}
    />
  );
}

/**
 * Who's coming, open. Two cases (owner, 15 Oct):
 * - No saved list (today: the backend has none). You, then each person added on this booking
 *   with Add someone, each with × to remove. This is the default.
 * - A saved family list (?family=1, for when the backend has one). The same, with the people
 *   you booked with before as ticks between You and the added people.
 * You can untick yourself, to book only for others. A member with Guest status books only for
 * themselves. An added person's row leads to their sheet, to fix them. S7: `pays` is who pays,
 * per category (meals: only guests are charged). S8: `noGuests` (travel) is why a saved guest
 * can't be ticked; Add someone then takes a Mumukshu only.
 */
export function WhoList({
  guest,
  onAddSomeone,
  onEdit,
  pays = 'You pay for everyone you add.',
}: {
  guest: boolean;
  onAddSomeone: () => void;
  onEdit: (id: string) => void;
  pays?: string;
}) {
  const d = useDraft();
  const family = useLab((s) => s.family);
  const onTrip = d.party?.self ?? true;
  const has = (id: string) =>
    d.mumukshus.some((p) => p.id === id) || d.guests.some((p) => p.id === id);
  // Without a list, nobody is a saved tick: everyone in the draft is an added row.
  const saved = new Set(family ? savedPeople.map((x) => x.id) : []);
  const added = [
    ...d.mumukshus.filter((p) => !saved.has(p.id)).map((p) => ({ p, list: 'mumukshus' as const })),
    ...d.guests.filter((p) => !saved.has(p.id)).map((p) => ({ p, list: 'guests' as const })),
  ];
  return (
    <View style={{ paddingBottom: 14 }}>
      <PersonTick
        name={member.full}
        initials={member.initials}
        sub={`You · Card ${member.cardno}`}
        on={onTrip}
        onPress={() => d.setSelfOn(!onTrip)}
      />
      {guest ? (
        <Txt v="caption" style={{ paddingHorizontal: 20, paddingTop: 6 }}>
          With Guest status you book for yourself.
        </Txt>
      ) : (
        <>
          {family ? (
            <Txt
              testID="Booked with before"
              v="caption"
              style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 2 }}>
              Booked with before
            </Txt>
          ) : null}
          {(family ? savedPeople : []).map((x) => (
            <PersonTick
              key={x.id}
              name={x.name}
              initials={x.initials}
              sub={x.note}
              on={has(x.id)}
              onPress={() => {
                if (has(x.id)) return d.removePerson(x.list, x.id);
                // A saved person takes your room to start with; Room lets each one change it.
                d.set({ [x.list]: [...d[x.list], savedPerson(x, d.self)] } as Partial<Draft>);
              }}
            />
          ))}
          {added.map(({ p, list }) => (
            <AddedRow
              key={p.id}
              p={p}
              list={list}
              all={d[list]}
              onPress={() => onEdit(p.id)}
              onRemove={() => {
                haptic.light();
                d.removePerson(list, p.id);
              }}
            />
          ))}
          <AddSomeone onPress={onAddSomeone} />
          <Txt testID="Who pays" v="caption" style={{ paddingHorizontal: 20, paddingTop: 8 }}>
            {added.length || (family && savedPeople.some((x) => has(x.id)))
              ? pays
              : `Booking for others too? Add them here. ${pays}`}
          </Txt>
        </>
      )}
    </View>
  );
}

/**
 * Someone added on this booking: what is missing (in red) or who they are. The row opens their
 * sheet; × beside it (a sibling, not inside the row) takes them off the booking.
 */
function AddedRow({
  p,
  list,
  all,
  onPress,
  onRemove,
}: {
  p: Person;
  list: PartyList;
  all: Person[];
  onPress: () => void;
  onRemove: () => void;
}) {
  const L = useLook();
  const issue = personIssue(list, p, all);
  const title = p.name.trim() || 'New guest';
  const sub =
    issue ??
    (list === 'mumukshus' ? `Mumukshu · +91 ${groupPhone(p.phone)}` : `Guest · ${p.guestType}`);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 8 }}>
      <Press
        testID={title}
        label={`${title}, ${sub}`}
        hint="Shows their details, to change them"
        scaleTo={0.99}
        onPress={onPress}
        style={{
          flex: 1,
          minHeight: 60,
          paddingLeft: 20,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
        }}>
        <Circle name={p.name} />
        <View style={{ flex: 1 }}>
          <Txt v="body" style={{ fontFamily: L.sansMedium }}>
            {title}
          </Txt>
          <Txt v="caption" color={issue ? L.danger : undefined}>
            {sub}
          </Txt>
        </View>
      </Press>
      <Press
        label={`Remove ${title}`}
        onPress={onRemove}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Ico name="close" size={18} color={L.ink3} />
      </Press>
    </View>
  );
}

/** A tickable person. S8: with `reason` it is off: no handler, no tick, the reason shown. */
function PersonTick({
  name,
  initials,
  sub,
  reason,
  on,
  onPress,
}: {
  name: string;
  initials: string;
  sub: string;
  reason?: string;
  on: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      testID={name}
      label={`${name}, ${reason ?? sub}`}
      role="checkbox"
      selected={!reason && on}
      disabled={!!reason}
      hint={reason}
      scaleTo={0.99}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{
        minHeight: 60,
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
      }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: R.pill,
          backgroundColor: L.fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Txt v="caption" c="ink" style={{ fontFamily: L.sansMedium }}>
          {initials}
        </Txt>
      </View>
      <View style={{ flex: 1 }}>
        <Txt v="body" c={reason ? 'ink3' : 'ink'} style={{ fontFamily: L.sansMedium }}>
          {name}
        </Txt>
        <Txt v="caption">{reason ?? sub}</Txt>
      </View>
      {reason ? null : <Tick on={on} />}
    </Press>
  );
}

/** The last row of Who's coming: the same shape as a person row, so the list reads as one.
 * S8: `line` says who can be added (travel: a Mumukshu only). */
function AddSomeone({
  onPress,
  line = 'A Mumukshu by phone number, or a guest',
}: {
  onPress: () => void;
  line?: string;
}) {
  const L = useLook();
  return (
    <Press
      testID="Add someone"
      label={`Add someone, ${line[0].toLowerCase()}${line.slice(1)}`}
      scaleTo={0.99}
      onPress={onPress}
      style={{
        minHeight: 60,
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
      }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: R.pill,
          backgroundColor: L.accentTint,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Ico name="person-add-outline" size={18} color={L.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt v="body" color={L.accent} style={{ fontFamily: L.sansMedium }}>
          Add someone
        </Txt>
        <Txt v="caption">{line}</Txt>
      </View>
    </Press>
  );
}

/**
 * One radio choice in a card (Room): an optional icon, a title, a line under it and a round
 * tick at the end. A yes/no choice is a `SwitchRow` instead, so it never reads as one more radio.
 */
function Choice({
  icon,
  title,
  sub,
  on,
  inset,
  onPress,
}: {
  icon?: IcoName;
  title: string;
  sub: string;
  on: boolean;
  /** Under a person's row in Room: lined up with the name, not the card's edge. */
  inset?: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      testID={title}
      label={`${title}, ${sub}`}
      role="radio"
      selected={on}
      scaleTo={0.99}
      onPress={() => {
        if (on) return onPress();
        haptic.select();
        onPress();
      }}
      style={{
        minHeight: inset ? 52 : 60,
        paddingLeft: inset ? INSET : 20,
        paddingRight: inset ? 12 : 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
      }}>
      {icon ? (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: R.pill,
            backgroundColor: L.fill,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ico name={icon} size={20} color={L.ink} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Txt v="body" style={{ fontFamily: L.sansMedium }}>
          {title}
        </Txt>
        <Txt v="caption">{sub}</Txt>
      </View>
      <Tick on={on} radio />
    </Press>
  );
}

const DAY_PILL = 'Day visit · leave the same day';

/**
 * The way to a day visit: a small outlined pill under the grid, shown only while a check-in
 * waits for its check-out. Its visible text is its id.
 */
function DayVisitPill({ onPress }: { onPress: () => void }) {
  const L = useLook();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 2 }}>
      <Press
        label={DAY_PILL}
        hint="No check-out. A room for the day is optional."
        onPress={onPress}
        hitSlop={4}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          minHeight: 40,
          paddingHorizontal: 16,
          borderRadius: R.pill,
          borderWidth: 1,
          borderColor: L.hair,
          backgroundColor: L.card,
        }}>
        <Ico name="sunny-outline" size={16} color={L.ink2} />
        <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium }}>
          {DAY_PILL}
        </Txt>
      </Press>
    </View>
  );
}

/** A yes/no row: the words on the left, a native switch on the right. The switch carries the id. */
export function SwitchRow({
  title,
  sub,
  value,
  inset,
  onChange,
}: {
  title: string;
  sub: string;
  value: boolean;
  inset?: boolean;
  onChange: (on: boolean) => void;
}) {
  const L = useLook();
  return (
    <View
      style={{
        minHeight: inset ? 52 : 56,
        paddingLeft: inset ? INSET : 20,
        paddingRight: inset ? 12 : 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}>
      <View style={{ flex: 1 }}>
        <Txt v="body" style={{ fontFamily: L.sansMedium }}>
          {title}
        </Txt>
        <Txt v="caption">{sub}</Txt>
      </View>
      {/* iOS 26+ lays its taller switch out at the row's top; a centring box puts it level
          with the two lines of text on both platforms. */}
      <View style={{ alignSelf: 'stretch', justifyContent: 'center' }}>
        <Switch
          testID={title}
          accessibilityLabel={title}
          accessibilityHint={sub}
          value={value}
          onValueChange={onChange}
          trackColor={{ false: L.hair, true: L.ink }}
          ios_backgroundColor={L.hair}
          thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
        />
      </View>
    </View>
  );
}

/** The round tick at a row's end: filled ink with a check when on, an empty ring when off. */
export function Tick({ on, radio }: { on: boolean; radio?: boolean }) {
  const L = useLook();
  const reduce = useReducedMotion();
  const mark = markStyle(on, reduce);
  // Owner, 23 Oct: ticked circles on a pick-one list read as "pick several". One choice: a
  // ring with a dot, the mark everyone knows as a single choice.
  if (radio)
    return (
      <Animated.View
        style={{
          width: 24,
          height: 24,
          borderRadius: R.pill,
          borderWidth: on ? 2 : 1.5,
          borderColor: on ? L.ink : L.ink3,
          alignItems: 'center',
          justifyContent: 'center',
          transitionProperty: 'borderColor',
          transitionDuration: 150,
        }}>
        <Animated.View
          style={[{ width: 12, height: 12, borderRadius: 6, backgroundColor: L.ink }, mark]}
        />
      </Animated.View>
    );
  return (
    <View style={{ width: 24, height: 24 }}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: R.pill, borderWidth: 1.5, borderColor: L.ink3 },
        ]}
      />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: R.pill,
            backgroundColor: L.ink,
            alignItems: 'center',
            justifyContent: 'center',
          },
          mark,
        ]}>
        <Ico name="checkmark" size={16} color="#FFFFFF" />
      </Animated.View>
    </View>
  );
}

/**
 * One card of the Raj Sharan page. Closed: a row, the label on the left and what is picked on
 * the right; a tap opens it and closes the open one. Open: the question and `children`.
 * S5b: the Room card's children become a room per person.
 */
export function StayCard({
  id,
  title,
  value,
  open,
  onOpen,
  children,
}: {
  id: string;
  /** Left out when the tab already asks it (Adhyayan, Utsav): the list starts under a short pad. */
  title?: string;
  value: string;
  open: boolean;
  onOpen: () => void;
  children: ReactNode;
}) {
  const L = useLook();
  return (
    <Animated.View
      testID={`${id} card`}
      layout={LinearTransition.duration(220).easing(EASE).reduceMotion(ReduceMotion.System)}
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
      }}>
      <View style={{ borderRadius: R.card, overflow: 'hidden' }}>
        {open ? (
          <>
            {title ? (
              <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
                <Txt v="section" accessibilityRole="header">
                  {title}
                </Txt>
              </View>
            ) : (
              <View style={{ height: 16 }} />
            )}
            {children}
          </>
        ) : (
          <Press
            testID={id}
            label={`${id}, ${value}`}
            onPress={onOpen}
            scaleTo={0.98}
            style={{
              minHeight: 52,
              paddingHorizontal: 20,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            }}>
            <Txt v="sub">{id}</Txt>
            <Txt
              v="sub"
              c="ink"
              numberOfLines={1}
              style={{ flex: 1, textAlign: 'right', fontFamily: L.sansMedium }}>
              {value}
            </Txt>
          </Press>
        )}
      </View>
    </Animated.View>
  );
}

/** "18 Cannot be booked · Utsav you attend", centred under the grid. */
function Legend() {
  const L = useLook();
  return (
    <View
      testID="Calendar key"
      accessible
      accessibilityLabel="Struck-through days cannot be booked. A dot marks an Utsav you attend."
      style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Txt v="caption" c="ink3" style={{ textDecorationLine: 'line-through' }}>
          18
        </Txt>
        <Txt v="caption">Cannot be booked</Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: L.ink2 }} />
        <Txt v="caption">Utsav you attend</Txt>
      </View>
    </View>
  );
}

/**
 * The bar's one action. With `fix` it greys and does nothing; the fix is its hint. `shown`
 * swaps the words for a short fix ("Add the guest's name"); the id stays `text`.
 */
export function BarBtn({
  text,
  shown,
  fix,
  onPress,
}: {
  text: string;
  shown?: string | null;
  fix: string | null;
  onPress: () => void;
}) {
  const L = useLook();
  const blocked = !!fix;
  return (
    <Press
      testID={text}
      label={shown ?? text}
      hint={fix ?? undefined}
      disabled={blocked}
      // Not even handed down when blocked: the id is set here too, so nothing finds a handler.
      onPress={blocked ? undefined : onPress}
      style={{
        height: 48,
        minWidth: 120,
        paddingHorizontal: 24,
        borderRadius: R.pill,
        borderCurve: 'continuous',
        backgroundColor: blocked ? L.fill : L.accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Txt v="button" color={blocked ? L.ink3 : L.accentInk}>
        {shown ?? text}
      </Txt>
    </Press>
  );
}

/* ───────────── Review (until S6; unrouted since S6 built flows/Review) ───────────── */

export function ReviewStub() {
  const draft = useDraft();
  const credit = useLab((s) => s.stayCredit);
  const facts = barFacts(draft, false, credit);
  const when = !draft.start
    ? 'No dates yet'
    : draft.mode === 'day'
      ? `${weekdayShort(draft.start)} · Day visit`
      : draft.end
        ? weekdayRange(draft.start, draft.end)
        : weekdayShort(draft.start);
  const back = () => (nav.canGoBack() ? nav.back() : nav.replace('/design-lab/v4/book'));
  return (
    <FlowPage
      testID="Review page"
      // Through the guard: a double tap on Back pops one page.
      onBack={back}
      title="Review booking"
      flow="Raj Sharan"
      caption={`${when} · ${facts.sub.split(' · ').pop()} · ${facts.total}`}>
      <View style={{ alignItems: 'center', gap: 16, paddingVertical: 32 }}>
        <ObjectSlot icon="receipt-outline" />
        <Txt v="sub" center>
          Review and pay come next in the lab.
        </Txt>
        <LinkBtn text="Back to Book" onPress={back} />
      </View>
    </FlowPage>
  );
}
