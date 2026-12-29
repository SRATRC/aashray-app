// Raj Prasad, the Book tab's Food category (S7). The same page as Raj Sharan (owner-approved
// skeleton): cards where one is open at a time (When, Who's eating, Meals), and the white bar
// with the total and the one action.
// - When: a day or a range. Meals close at 11 AM the day before (only the app enforces it for
//   members; backend and docs 05 agree it is not checked there).
// - Who's eating: the same merged party as Who's coming (?family=1 shows the saved list).
// - Meals: all three by default, spice, high tea (None by default), shared by everyone; one
//   person can be changed on their own (backend: meals, spice and high tea are per person, the
//   dates are shared).
// - Prices show only when someone with Guest status is on the booking (₹60 / ₹120 / ₹120 a day;
//   Mumukshus eat free). Then the bar says Review, and Review takes the payment. With no one to
//   pay for, the bar says Confirm booking and goes straight to Request Received.
// Refs: research/run-lab/book-redesign/s7-refs.md.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';

import {
  BarBtn,
  BookBar,
  COLLAPSE_MS,
  Rule,
  StayCard,
  SwitchRow,
  WhoList,
  partyShortFix,
  peopleWord,
  plural,
  whoValue,
} from '../BookHub';
import { RangeCalendar } from '../Calendar';
import { RuleLine, weekdayRange, weekdayShort } from '../Flow';
import {
  MEALS_DEFAULT,
  MEAL_ORDER,
  PRICE,
  attendees,
  foodDatesFix,
  labMember,
  mealChoiceOf,
  mealClosed,
  mealClosedIn,
  mealClosedNote,
  mealDaysOf,
  minFoodDate,
  paysForMeals,
  personLabel,
  quote,
  rupees,
  useDraft,
  validate,
  type FoodChoice,
  type HighTeaKey,
  type MealChoice,
  type Person,
} from '../booking';
import { Ico, LinkBtn, Press, Txt, haptic } from '../kit';
import { R, useLook } from '../look';
import { useLab, type DayKey } from '../mock';
import { nav } from '../nav';
import { MEAL_WORD, TEA_WORD, bookNow, choiceWord, mealsWord, sameChoice } from './Review';
import { PickRow, toggle } from './SheetParts';

type CardKey = 'when' | 'who' | 'meals';

const RULE = 'Meals must be booked before 11 AM the day before.';
const TEAS: HighTeaKey[] = ['TEA', 'COFFEE', 'NONE'];
const DAY_WORDS = {
  start: 'First day',
  end: 'Last day',
  within: 'With meals',
  closed: 'Closed for booking',
  full: 'No meals',
};

const shared = (f: FoodChoice): MealChoice => ({
  meals: f.meals,
  spice: f.spice,
  highTea: f.highTea,
});

/** Keeps a person's own meals only while they differ from everyone's. */
function prune(f: FoodChoice): FoodChoice {
  const all = shared(f);
  const per = Object.fromEntries(
    Object.entries(f.per ?? {}).filter(([, c]) => !sameChoice(c, all))
  );
  return { ...all, ...(Object.keys(per).length ? { per } : {}) };
}

/** "Sun 18 – Mon 19 Oct" or "Sun 18 Oct". */
const daysWord = (start: DayKey, end?: DayKey) =>
  end && end !== start ? weekdayRange(start, end) : weekdayShort(start);

export function FoodBody({ guest }: { guest: boolean }) {
  const L = useLook();
  const draft = useDraft();
  const { begin, set } = draft;
  useEffect(() => {
    const was = useDraft.getState().type;
    begin('food');
    // A new booking when coming from Raj Sharan: a stay's nights are not meal days.
    if (was !== 'food') set({ start: undefined, end: undefined });
    if (!useDraft.getState().party) set({ party: { self: true } });
    if (!useDraft.getState().food) set({ food: { ...MEALS_DEFAULT, meals: [...MEAL_ORDER] } });
  }, [begin, set]);
  // With Guest status you book only for yourself (as on Raj Sharan).
  useEffect(() => {
    const s = useDraft.getState();
    if (guest && (s.mumukshus.length || s.guests.length)) set({ mumukshus: [], guests: [] });
  }, [guest, set]);
  const now = useLab((s) => s.now);
  const credit = useLab((s) => s.stayCredit);
  const status = useLab((s) => s.resStatus);
  const min = minFoodDate(now);

  // Until the effect has run, the draft is still the last category's: show nothing of it.
  const mine = draft.type === 'food';
  const start = mine ? draft.start : undefined;
  const end = mine ? draft.end : undefined;
  const food: FoodChoice = (mine && draft.food) || MEALS_DEFAULT;

  const [open, setOpen] = useState<CardKey | null>('when');
  // The person whose own meals are open in the Meals card, or null for everyone's.
  const [step, setStep] = useState<string | null>(null);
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
    setStep(null);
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
  // Why the last tap was not taken: a closed meal day (owner, 20 Oct), as on the stay calendar.
  const [pickErr, setPickErr] = useState<string | null>(null);
  // One tap is one day, and already a booking. A later day makes it a range and closes When;
  // the first day tapped again keeps the one day and closes When too. A first day that has
  // closed since (the lab clock moved) is replaced by the next tap. A closed day is never a first
  // day, and a range over one is not taken: the first day stays and the error names the closed
  // days. With that error showing, the next such tap starts there (as the stay calendar does).
  const onPick = (k: DayKey) => {
    if (closing.current) return;
    const startAt = () => {
      if (mealClosed(k)) {
        haptic.warn();
        setPickErr(mealClosedNote([k], true));
        return;
      }
      haptic.select();
      setPickErr(null);
      set({ start: k, end: undefined });
    };
    if (!start || end || k < start || start < min) return startAt();
    if (k === start) {
      setPickErr(null);
      return closeWhenSoon();
    }
    const shut = mealClosedIn(start, k);
    if (shut.length) {
      if (pickErr) return startAt();
      haptic.warn();
      setPickErr(mealClosedNote(shut));
      return;
    }
    haptic.select();
    setPickErr(null);
    set({ end: k });
    closeWhenSoon();
  };

  const people = attendees(draft);
  const others = [...draft.mumukshus, ...draft.guests].map((p) => p.name.trim() || 'New guest');
  const onTrip = draft.party?.self ?? true;
  const nobody = !onTrip && others.length === 0;
  const priced = people.some((p) => paysForMeals(draft, p, guest));
  const who = { ...labMember(credit), resStatus: status };
  const q = quote(mine ? draft : { ...draft, start: undefined }, who);
  const days = mealDaysOf(start, end);
  const datesFix = pickErr ?? (start ? foodDatesFix(start, end, now) : null);
  const blocked = mine ? validate('food', draft, now) : 'Pick the days you need meals for.';
  const noMeals = people.some((p) => mealChoiceOf(food, p.id).meals.length === 0);
  const shortFix = nobody
    ? "Choose who's eating"
    : noMeals
      ? 'Choose a meal'
      : blocked && !datesFix && start
        ? partyShortFix(draft)
        : null;

  // The person open in the Meals card, if they are still on the booking.
  const stepIdx = step ? people.findIndex((p) => p.id === step) : -1;
  const stepPerson = stepIdx >= 0 ? people[stepIdx] : null;
  useEffect(() => {
    if (!stepPerson) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(null);
      return true;
    });
    return () => sub.remove();
  }, [stepPerson]);

  const setShared = (c: MealChoice) => set({ food: prune({ ...food, ...c }) });
  const setOwn = (p: Person, c: MealChoice) =>
    set({ food: prune({ ...food, per: { ...food.per, [p.id]: c } }) });

  const whenValue = !start ? 'Add dates' : daysWord(start, end);
  const mealsValue = food.per ? 'Varies by person' : mealsWord(food.meals);
  const facts = !start
    ? { total: 'Add dates', sub: `Meals · ${peopleWord(people.length)}` }
    : {
        total: priced ? rupees(q.total) : daysWord(start, end),
        sub: `${plural(days, 'day')} · ${peopleWord(people.length)}`,
      };

  return (
    <View testID="Food body" style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        testID="Food scroll"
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
          title="When do you need meals?"
          value={whenValue}
          open={open === 'when'}
          onOpen={() => openCard('when')}>
          <View
            testID="Meals rule"
            accessible
            accessibilityLabel={RULE}
            style={{
              marginHorizontal: 16,
              marginTop: 4,
              padding: 12,
              borderRadius: R.tile,
              borderCurve: 'continuous',
              backgroundColor: L.fill,
              flexDirection: 'row',
              gap: 10,
              alignItems: 'flex-start',
            }}>
            <Ico name="time-outline" size={18} color={L.ink2} />
            <Txt v="sub" c="ink" style={{ flex: 1 }}>
              {RULE}
            </Txt>
          </View>
          <View style={{ marginTop: 6 }}>
            <RangeCalendar
              testID="Meals calendar"
              mode="range"
              min={min}
              start={start}
              end={end}
              words={DAY_WORDS}
              isFull={mealClosed}
              onPick={onPick}
            />
          </View>
          <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, gap: 4 }}>
            {datesFix ? (
              <View testID="Dates error">
                <RuleLine text={datesFix} />
              </View>
            ) : (
              <>
                <Txt
                  testID="Picked dates"
                  v="sub"
                  c="ink"
                  center
                  style={{ fontFamily: L.sansMedium }}>
                  {start
                    ? `${daysWord(start, end)} · ${plural(days, 'day')}`
                    : 'Choose the first day'}
                </Txt>
                {start && !end ? (
                  <Txt v="caption" center>
                    Tap a later day for more than one day.
                  </Txt>
                ) : null}
              </>
            )}
          </View>
        </StayCard>
        <StayCard
          id="Who's eating"
          title="Who's eating?"
          value={whoValue(onTrip, others)}
          open={open === 'who'}
          onOpen={() => openCard('who')}>
          <WhoList
            guest={guest}
            pays="Guests pay for their meals. Mumukshus eat free."
            onAddSomeone={() => nav.push('/design-lab/v4/add-someone')}
            onEdit={(id) => nav.push({ pathname: '/design-lab/v4/add-someone', params: { id } })}
          />
        </StayCard>
        <StayCard
          id="Meals"
          title={
            stepPerson
              ? stepPerson.id === draft.self.id
                ? 'Meals for you'
                : `Meals for ${personLabel(draft, stepPerson, stepIdx)}`
              : 'What would you like?'
          }
          value={mealsValue}
          open={open === 'meals'}
          onOpen={() => openCard('meals')}>
          {stepPerson ? (
            <OwnMeals
              key={stepPerson.id}
              choice={mealChoiceOf(food, stepPerson.id)}
              same={!food.per?.[stepPerson.id]}
              pays={paysForMeals(draft, stepPerson, guest)}
              error={
                mealChoiceOf(food, stepPerson.id).meals.length === 0
                  ? 'Choose at least one meal to continue.'
                  : null
              }
              onChange={(c) => setOwn(stepPerson, c)}
              onSame={() => {
                haptic.light();
                setOwn(stepPerson, shared(food));
              }}
              onBack={() => setStep(null)}
            />
          ) : (
            <View style={{ paddingBottom: 12 }}>
              {people.length > 1 ? (
                <Txt v="caption" style={{ paddingHorizontal: 20, paddingBottom: 4 }}>
                  For everyone. Change one person below.
                </Txt>
              ) : null}
              <MealRows choice={shared(food)} priced={priced} onChange={setShared} />
              {food.meals.length === 0 ? (
                <View testID="Meals error" style={{ paddingHorizontal: 16, paddingTop: 10 }}>
                  <RuleLine text="Choose at least one meal to continue." />
                </View>
              ) : null}
              {people.length > 1 ? (
                <View testID="Each person" style={{ paddingTop: 12 }}>
                  <Txt v="caption" style={{ paddingHorizontal: 20, paddingBottom: 2 }}>
                    Each person
                  </Txt>
                  {people.map((p, i) => {
                    const name = personLabel(draft, p, i);
                    const own = food.per?.[p.id];
                    return (
                      <PersonMeals
                        key={p.id}
                        name={name}
                        sub={
                          !own
                            ? 'Same as everyone'
                            : own.meals.length
                              ? choiceWord(own)
                              : 'No meals picked'
                        }
                        missing={!!own && own.meals.length === 0}
                        onPress={() => {
                          haptic.select();
                          setStep(p.id);
                        }}
                      />
                    );
                  })}
                </View>
              ) : null}
            </View>
          )}
        </StayCard>
      </ScrollView>
      <BookBar total={facts.total} sub={facts.sub} onHeight={setBarH}>
        <BarBtn
          text={priced ? 'Review' : 'Confirm booking'}
          shown={shortFix}
          fix={blocked}
          onPress={() => {
            if (priced) {
              nav.push({ pathname: '/design-lab/v4/book/[type]', params: { type: 'review' } });
              return;
            }
            // Nothing to pay: booked here, as Review books a ₹0 stay.
            if (!nav.hold()) return;
            bookNow(q);
            nav.pushHeld('/design-lab/v4/result?kind=received');
          }}
        />
      </BookBar>
    </View>
  );
}

/**
 * The meal rows (shared or one person's): a tick per meal, Non spicy as a switch, and high tea
 * as one choice of three. A meal's price shows only when this choice is charged.
 */
function MealRows({
  choice,
  priced,
  onChange,
}: {
  choice: MealChoice;
  priced: boolean;
  onChange: (c: MealChoice) => void;
}) {
  return (
    <View>
      {MEAL_ORDER.map((m, i) => (
        <PickRow
          key={m}
          title={MEAL_WORD[m]}
          sub={priced ? `${rupees(PRICE.guestMeal[m])} a day for each guest` : undefined}
          role="checkbox"
          first={i === 0}
          on={choice.meals.includes(m)}
          onPress={() =>
            onChange({
              ...choice,
              meals: MEAL_ORDER.filter((x) => toggle(choice.meals, m).includes(x)),
            })
          }
        />
      ))}
      <Rule />
      <SwitchRow
        title="Non spicy"
        sub="Milder food at every meal"
        value={choice.spice === 'nonspicy'}
        onChange={(on) => {
          haptic.select();
          onChange({ ...choice, spice: on ? 'nonspicy' : 'regular' });
        }}
      />
      <Rule />
      <Txt v="caption" style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 2 }}>
        High tea
      </Txt>
      {TEAS.map((t, i) => (
        <PickRow
          key={t}
          title={TEA_WORD[t]}
          role="radio"
          first={i === 0}
          on={choice.highTea === t}
          onPress={() => onChange({ ...choice, highTea: t })}
        />
      ))}
    </View>
  );
}

/** One person under "Each person": their name, their meals or "Same as everyone", a chevron. */
function PersonMeals({
  name,
  sub,
  missing,
  onPress,
}: {
  name: string;
  sub: string;
  missing: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      testID={`Meals for ${name}`}
      label={`Meals for ${name}, ${sub}`}
      hint="Change this person's meals"
      scaleTo={0.99}
      onPress={onPress}
      style={{
        minHeight: 60,
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
      }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="body" style={{ fontFamily: L.sansMedium }}>
          {name}
        </Txt>
        <Txt v="caption" color={missing ? L.danger : undefined}>
          {sub}
        </Txt>
      </View>
      <Ico name="chevron-forward" size={18} color={L.ink3} />
    </Press>
  );
}

/** One person's own meals, in the Meals card's place: back to everyone's, or the same again. */
function OwnMeals({
  choice,
  same,
  pays,
  error,
  onChange,
  onSame,
  onBack,
}: {
  choice: MealChoice;
  same: boolean;
  pays: boolean;
  error: string | null;
  onChange: (c: MealChoice) => void;
  onSame: () => void;
  onBack: () => void;
}) {
  return (
    <View testID="Own meals" style={{ paddingBottom: 12 }}>
      <View style={{ paddingHorizontal: 12, paddingBottom: 4, alignItems: 'flex-start' }}>
        <LinkBtn text="Back to all meals" onPress={onBack} />
      </View>
      <MealRows choice={choice} priced={pays} onChange={onChange} />
      {error ? (
        <View testID="Meals error" style={{ paddingHorizontal: 16, paddingTop: 10 }}>
          <RuleLine text={error} />
        </View>
      ) : null}
      {same ? null : (
        <View style={{ alignItems: 'center', paddingTop: 8 }}>
          <LinkBtn text="Same as everyone" onPress={onSame} />
        </View>
      )}
    </View>
  );
}
