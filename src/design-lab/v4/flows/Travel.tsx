// Raj Pravas, the Book tab's Travel category (S8). The same page as Raj Sharan and Raj Prasad
// (owner-approved skeleton): cards where one is open at a time (When, Who's travelling,
// Journey), and the white bar with the one action.
// - When: one travel day on the shared calendar. Today is the earliest (backend:
//   mumukshuBooking.controller.js checkTravelAvailability rejects only a day before today; no
//   cut-off time). On an Utsav day the points are the Utsav's. One way or Return (owner, 20 Oct):
//   with Return the next tap is the day you return, the same day or later, and a Return journey
//   card opens below Journey. The return needs backend PR #346 (open, not merged).
// - Who's travelling: the merged party, You and Mumukshus only. The backend's guest booking has
//   no travel (guestBooking.controller.js L374/L423, L432/L483), so a saved guest shows why it
//   can't be ticked and Add someone takes a Mumukshu's number only.
// - Journey: the S6-4 travel form, shared with Review's Add travel sheet. One journey for
//   everyone; "Each person" opens one person's own journey in place, and "Same as everyone"
//   puts them back. Pickup and Drop open the points sheet (/design-lab/v4/travel-points).
// - The bar has no total (owner, 20 Oct: no "Fare later"): the backend books travel
//   AWAITING_CONFIRMATION with charge 0, and staff set the fare. Confirm booking goes straight to Request Received.
// Refs: research/run-lab/book-redesign/s8-refs.md.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';

import {
  BarBtn,
  BookBar,
  COLLAPSE_MS,
  StayCard,
  WhoList,
  partyShortFix,
  peopleWord,
  whoValue,
} from '../BookHub';
import { RangeCalendar } from '../Calendar';
import { weekdayRange, weekdayShort } from '../Flow';
import {
  attendees,
  backTripOf,
  newTrip,
  personLabel,
  travelProblem,
  travelTripOf,
  tripRule,
  useDraft,
  validate,
  type Draft,
  type TravelBack,
  type TravelChoice,
  type Trip,
} from '../booking';
import { Choice, Ico, Press, Txt, haptic, type IcoName } from '../kit';
import { R, useLook } from '../look';
import { todayKey, useLab, type DayKey } from '../mock';
import { nav } from '../nav';
import { SheetFrame } from './Review';
import {
  JourneyRow,
  PointList,
  TravelForm,
  UtsavNote,
  fixOf,
  pickPoint,
  prune,
  retime,
  sameTrip,
  type End,
} from './TravelForm';

type CardKey = 'when' | 'who' | 'journey' | 'back';

/** The journey for everyone in the points sheet's link; BACK is the return; any other id is one
 * person's own. */
const EVERYONE = '*';
const BACK = '~return';
const DAY_WORDS = { start: 'Travel day', end: 'Travel day', within: '', single: 'Travel day' };
const RETURN_WORDS = { start: 'Going', end: 'Return', within: '', single: 'Travel day' };
const WAYS = [
  { key: 'one' as const, text: 'One way' },
  { key: 'return' as const, text: 'Return' },
];

/** Own journeys kept only while they differ from everyone's. The return stays as it is. */
function tidy(shared: Trip, per: Record<string, Trip>, back?: TravelBack): TravelChoice {
  const kept = prune(per, shared);
  return {
    shared,
    ...(Object.keys(kept).length ? { per: kept } : {}),
    ...(back ? { back } : {}),
  };
}
const choiceOf = (d: Draft): TravelChoice => d.travel ?? { shared: newTrip(d.start ?? '') };
const withShared = (t: TravelChoice, shared: Trip) => tidy(shared, t.per ?? {}, t.back);
function withOwn(t: TravelChoice, id: string, trip: Trip): TravelChoice {
  const { [id]: _drop, ...rest } = t.per ?? {};
  return tidy(t.shared, sameTrip(trip, t.shared) ? rest : { ...rest, [id]: trip }, t.back);
}
const withBack = (t: TravelChoice, trip: Trip): TravelChoice => ({
  ...t,
  back: { date: t.back?.date ?? '', trip },
});
/** "Tue 27 – Thu 29 Oct", "Tue 27 Oct · Same-day return". */
const returnSpan = (go: DayKey, back: DayKey) =>
  back === go ? `${weekdayShort(go)} · Same-day return` : weekdayRange(go, back);
/** "Your journey", "Meera Joshi’s journey". */
const journeyOf = (name: string) => (name === 'You' ? 'Your journey' : `${name}’s journey`);
const routeWord = (t: Trip) => (t.pickup && t.drop ? `${t.pickup} → ${t.drop}` : '');

export function TravelBody({ guest }: { guest: boolean }) {
  const L = useLook();
  const draft = useDraft();
  const { begin, set } = draft;
  useEffect(() => {
    const was = useDraft.getState().type;
    begin('travel');
    // A new booking when coming from another category: its days are not this journey's.
    if (was !== 'travel') set({ start: undefined, end: undefined });
    const s = useDraft.getState();
    if (!s.party) set({ party: { self: true } });
    if (!s.travel) set({ travel: { shared: newTrip(s.start ?? '') } });
  }, [begin, set]);
  // With Guest status you book only for yourself (as on Raj Sharan).
  useEffect(() => {
    const s = useDraft.getState();
    if (guest && (s.mumukshus.length || s.guests.length)) set({ mumukshus: [], guests: [] });
  }, [guest, set]);
  const now = useLab((s) => s.now);
  const min = todayKey(now);

  // Until the effect has run, the draft is still the last category's: show nothing of it.
  const mine = draft.type === 'travel';
  const start = mine ? draft.start : undefined;
  const travel: TravelChoice = (mine && draft.travel) || { shared: newTrip('') };

  const [open, setOpen] = useState<CardKey | null>('when');
  // The person whose own journey is open in the Journey card, or null for everyone's.
  const [step, setStep] = useState<string | null>(null);
  const [barH, setBarH] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const journeyY = useRef(0);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopClosing = () => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
  };
  useEffect(() => stopClosing, []);

  const openCard = (k: CardKey) => {
    if (open === k) return;
    stopClosing();
    setStep(null);
    setOpen(k);
    if (k === 'when') scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const closeWhenSoon = () => {
    closing.current = setTimeout(() => {
      closing.current = null;
      setOpen('who');
    }, COLLAPSE_MS);
  };
  // One tap is the day. It moves every journey to that day and clears a point the day does not
  // have (an Utsav day has its own points); then When closes and Who's travelling opens.
  // Return: the first tap is the day you go and the next the day you return (the day you go again
  // is a same-day return); then When closes. A day before the day you go starts again from it, as
  // on the stay calendar, and so does any tap once both days are set.
  const onPick = (k: DayKey) => {
    if (closing.current) return;
    haptic.select();
    const s = useDraft.getState();
    const t = choiceOf(s);
    const b = t.back;
    if (b && s.start && s.start >= min && !b.date && k >= s.start) {
      set({ travel: { ...t, back: { date: k, ...(b.trip ? { trip: retime(b.trip, k) } : {}) } } });
      return closeWhenSoon();
    }
    const shared = retime(t.shared, k);
    const per = Object.fromEntries(
      Object.entries(t.per ?? {}).map(([id, x]) => [id, retime(x, k)])
    );
    set({ start: k, end: undefined, travel: tidy(shared, per, b && { ...b, date: '' }) });
    if (!b) closeWhenSoon();
  };
  // One way drops the return; Return keeps When open for the day you return.
  const setWay = (way: 'one' | 'return') => {
    const t = choiceOf(useDraft.getState());
    if ((way === 'return') === !!t.back) return;
    stopClosing();
    if (way === 'return') return set({ travel: { ...t, back: { date: '' } } });
    const { back: _back, ...rest } = t;
    set({ travel: rest });
    if (open === 'back') setOpen('journey');
  };

  const people = attendees(draft);
  const multi = people.length > 1;
  const others = [...draft.mumukshus, ...draft.guests].map((p) => p.name.trim() || 'New guest');
  const onTrip = draft.party?.self ?? true;
  const nobody = !onTrip && others.length === 0;
  const isOwn = (id: string) => multi && !!travel.per?.[id];
  const tripOf = (id: string) => travelTripOf(mine ? draft : { ...draft, travel }, id);
  const shared: Trip = { ...travel.shared, date: start ?? '' };
  const back = mine ? travel.back : undefined;
  const backTrip = mine ? backTripOf(draft) : null;
  const backDay = back?.date || undefined;
  const blocked = mine ? validate('travel', draft, now) : 'Pick the date you are travelling.';
  const bad = mine && start ? travelProblem(draft) : null;
  // A day that has passed since it was picked (the lab clock moved) is picked again.
  const past = !!start && start < min;
  const backRule = backTrip && backDay ? tripRule(backTrip) : null;
  const shortFix =
    !start || past
      ? 'Pick a travel date'
      : back && !backDay
        ? 'Pick a return date'
        : nobody
          ? "Choose who's going"
          : bad
            ? fixOf(bad.rule)
            : backRule
              ? fixOf(backRule)
              : blocked
                ? (partyShortFix(draft) ?? "Check who's going")
                : null;
  // The bar's line names what is missing and whose journey it is ("Kiran Patel: Choose a pickup
  // and a drop point."). An empty party needs no line: the button says it.
  const note = start && blocked && !nobody ? blocked : undefined;

  // The person open in the Journey card, if they are still on the booking.
  const stepIdx = step && multi ? people.findIndex((p) => p.id === step) : -1;
  const stepPerson = stepIdx >= 0 ? people[stepIdx] : null;
  useEffect(() => {
    if (!stepPerson) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(null);
      return true;
    });
    return () => sub.remove();
  }, [stepPerson]);
  // A new page of the Journey card starts at the card's top.
  const showStep = (id: string | null) => {
    setStep(id);
    scroll.current?.scrollTo({ y: Math.max(0, journeyY.current - 8), animated: true });
  };

  const setShared = (t: Trip) => set({ travel: withShared(travel, t) });
  const setOwn = (id: string, t: Trip) => set({ travel: withOwn(travel, id, t) });
  const openPoints = (id: string, end: End) =>
    nav.push({ pathname: '/design-lab/v4/travel-points', params: { end, id } });

  const solo = people[0] ? personLabel(draft, people[0], 0) : 'You';
  const journeyTitle = stepPerson
    ? journeyOf(personLabel(draft, stepPerson, stepIdx))
    : multi
      ? 'Journey for everyone'
      : journeyOf(solo);
  const journeyValue =
    multi && travel.per ? 'Varies by person' : routeWord(shared) || 'Choose the points';
  const whenValue = !start
    ? 'Add a date'
    : !back
      ? weekdayShort(start)
      : backDay
        ? returnSpan(start, backDay)
        : `${weekdayShort(start)} · Add a return date`;
  const pickedWord = !back
    ? start
      ? weekdayShort(start)
      : 'Choose the day you travel'
    : !start
      ? 'Choose the day you go'
      : backDay
        ? returnSpan(start, backDay)
        : `Going ${weekdayShort(start)}`;
  const pickedHint =
    back && start && !backDay
      ? 'Now tap the day you return. Tap the same day for a same-day return.'
      : multi
        ? back
          ? 'Everyone on this booking travels on these days.'
          : 'Everyone on this booking travels on this day.'
        : 'From today on.';

  return (
    <View testID="Travel body" style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        testID="Travel scroll"
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingTop: 10,
          gap: 8,
          paddingBottom: barH + 12,
        }}>
        <StayCard
          id="When"
          title="When are you travelling?"
          value={whenValue}
          open={open === 'when'}
          onOpen={() => openCard('when')}>
          <View testID="Way" style={{ paddingHorizontal: 16, paddingTop: 2, paddingBottom: 8 }}>
            <Choice compact options={WAYS} value={back ? 'return' : 'one'} onChange={setWay} />
          </View>
          <RangeCalendar
            testID="Travel calendar"
            mode={back ? 'range' : 'single'}
            min={min}
            start={start}
            end={backDay}
            words={back ? RETURN_WORDS : DAY_WORDS}
            onPick={onPick}
          />
          <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, gap: 4 }}>
            <Txt testID="Picked day" v="sub" c="ink" center style={{ fontFamily: L.sansMedium }}>
              {pickedWord}
            </Txt>
            <Txt testID="Picked hint" v="caption" center>
              {pickedHint}
            </Txt>
            <UtsavNote day={start ?? ''} />
            {backDay && backDay !== start ? <UtsavNote day={backDay} /> : null}
          </View>
        </StayCard>
        <StayCard
          id="Who's travelling"
          title="Who's travelling?"
          value={whoValue(onTrip, others)}
          open={open === 'who'}
          onOpen={() => openCard('who')}>
          <WhoList
            guest={guest}
            pays="Nothing is charged now."
            onAddSomeone={() => nav.push('/design-lab/v4/add-someone')}
            onEdit={(id) => nav.push({ pathname: '/design-lab/v4/add-someone', params: { id } })}
          />
        </StayCard>
        <View onLayout={(e) => (journeyY.current = e.nativeEvent.layout.y)}>
          <StayCard
            id="Journey"
            title={journeyTitle}
            value={journeyValue}
            open={open === 'journey'}
            onOpen={() => openCard('journey')}>
            {stepPerson ? (
              <OwnJourney
                key={stepPerson.id}
                trip={tripOf(stepPerson.id)}
                mine={isOwn(stepPerson.id)}
                onChange={(t) => setOwn(stepPerson.id, t)}
                onPoints={(e) => openPoints(stepPerson.id, e)}
                onSame={() => {
                  const { [stepPerson.id]: _drop, ...rest } = travel.per ?? {};
                  set({ travel: tidy(travel.shared, rest, travel.back) });
                }}
                onBack={() => showStep(null)}
              />
            ) : (
              <View style={{ paddingBottom: 16, gap: 16 }}>
                {multi ? (
                  <Txt v="caption" style={{ paddingHorizontal: 20 }}>
                    For everyone. Change one person below.
                  </Txt>
                ) : null}
                <TravelForm
                  inCard
                  trip={shared}
                  onChange={setShared}
                  onOpenPoints={(e) => openPoints(EVERYONE, e)}
                />
                {multi ? (
                  <View testID="Each person">
                    <Txt v="caption" style={{ paddingHorizontal: 20, paddingBottom: 2 }}>
                      Each person
                    </Txt>
                    {people.map((p, i) => (
                      <JourneyRow
                        key={p.id}
                        name={personLabel(draft, p, i)}
                        trip={tripOf(p.id)}
                        own={isOwn(p.id)}
                        rule={isOwn(p.id) ? tripRule(tripOf(p.id)) : null}
                        first={i === 0}
                        onPress={() => showStep(p.id)}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            )}
          </StayCard>
        </View>
        {back && backTrip ? (
          <StayCard
            id="Return journey"
            title="Return journey"
            value={routeWord(backTrip) || 'Choose the points'}
            open={open === 'back'}
            onOpen={() => openCard('back')}>
            <View style={{ paddingBottom: 16, gap: 16 }}>
              <Txt testID="Return note" v="caption" style={{ paddingHorizontal: 20 }}>
                {`${multi ? 'For everyone. ' : ''}${back.trip ? 'Your own return.' : 'The journey there, reversed. Going back somewhere else? Change the drop.'}`}
              </Txt>
              <TravelForm
                inCard
                trip={backTrip}
                onChange={(t) => set({ travel: withBack(choiceOf(useDraft.getState()), t) })}
                onOpenPoints={(e) => openPoints(BACK, e)}
              />
            </View>
          </StayCard>
        ) : null}
      </ScrollView>
      <BookBar
        total=""
        sub={`${start ? (backDay ? returnSpan(start, backDay) : weekdayShort(start)) : 'Add a date'} · ${people.length ? peopleWord(people.length) : 'No one yet'}`}
        note={note}
        muted={!!blocked}
        onHeight={setBarH}>
        {/* Owner, 23 Oct: everything you gave, on Review, before Confirm (as on the other tabs). */}
        <BarBtn
          text="Review"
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

/** A 44-pt action with an icon and its words; the words are its id. */
export function ActBtn({
  icon,
  text,
  onPress,
}: {
  icon: IcoName;
  text: string;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      label={text}
      onPress={() => {
        haptic.light();
        onPress();
      }}
      style={{
        minHeight: 44,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: R.pill,
        borderCurve: 'continuous',
        backgroundColor: L.fill,
      }}>
      <Ico name={icon} size={18} color={L.ink} />
      <Txt v="sub" c="ink" style={{ fontFamily: L.sansMedium }}>
        {text}
      </Txt>
    </Press>
  );
}

/** One person's own journey, in the Journey card's place: back to everyone's, or the same again. */
function OwnJourney({
  trip,
  mine,
  onChange,
  onPoints,
  onSame,
  onBack,
}: {
  trip: Trip;
  mine: boolean;
  onChange: (t: Trip) => void;
  onPoints: (e: End) => void;
  onSame: () => void;
  onBack: () => void;
}) {
  return (
    <View testID="Own journey" style={{ paddingBottom: 16, gap: 14 }}>
      <View style={{ paddingHorizontal: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <ActBtn icon="chevron-back" text="Back to everyone" onPress={onBack} />
        {mine ? (
          <ActBtn icon="arrow-undo-outline" text="Same as everyone" onPress={onSame} />
        ) : null}
      </View>
      <Txt testID="Own journey note" v="caption" style={{ paddingHorizontal: 20 }}>
        {mine
          ? 'Only this journey differs. The others keep the shared one.'
          : 'Same as everyone. Change anything here for this person only.'}
      </Txt>
      <TravelForm inCard trip={trip} onChange={onChange} onOpenPoints={onPoints} />
    </View>
  );
}

/**
 * The points for one end of a journey (MAP §C lists; the Utsav's on an Utsav day), grouped.
 * One tap picks the point, sets the other end to the Centre when needed, and closes the sheet.
 * Route: /design-lab/v4/travel-points?end=pickup|drop&id=*|<person id>.
 */
export function TravelPointsSheet() {
  const { end: e, id = EVERYONE } = useLocalSearchParams<{ end?: string; id?: string }>();
  const end: End = e === 'drop' ? 'drop' : 'pickup';
  const d = useDraft();
  const done = useRef(false);
  const people = attendees(d);
  const idx = people.findIndex((p) => p.id === id);
  const isBack = id === BACK && !!d.travel?.back;
  const everyone = !isBack && (id === EVERYONE || idx < 0 || people.length < 2);
  const t = choiceOf(d);
  const trip = isBack
    ? backTripOf(d)!
    : everyone
      ? { ...t.shared, date: d.start ?? '' }
      : travelTripOf(d, id);
  const whose = isBack
    ? 'Return journey'
    : everyone
      ? people.length > 1
        ? 'Journey for everyone'
        : journeyOf(people[0] ? personLabel(d, people[0], 0) : 'You')
      : journeyOf(personLabel(d, people[idx], idx));
  return (
    <SheetFrame
      testID="Travel points sheet"
      title={end === 'pickup' ? 'Pickup point' : 'Drop point'}
      caption={whose}>
      <PointList
        end={end}
        trip={trip}
        onPick={(v) => {
          if (done.current) return;
          done.current = true;
          const s = useDraft.getState();
          const now = choiceOf(s);
          const next = pickPoint(trip, end, v);
          s.set({
            travel: isBack
              ? withBack(now, next)
              : everyone
                ? withShared(now, next)
                : withOwn(now, id, next),
          });
          nav.back();
        }}
      />
    </SheetFrame>
  );
}
