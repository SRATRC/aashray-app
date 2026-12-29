// One person's journey for Raj Pravas, with every field of the real travel form: pickup, drop,
// flight or train time, luggage, car type, people in a full car and comments. The rules are the
// real form's (tripRule in booking.ts). The field list and its sources are in
// research/run-lab/handoffs/S6.md.
//
// S6-3 item 8: the form is a short stack of rows in white cards (Booking.com's taxi and car
// search). Pickup and drop are rows that open their list of points as a page of the sheet (never
// an inline list), with a swap button between them; the time is the system time picker; the
// luggage and the car are tick rows; a full car's count is a stepper, not typed. "Every field is
// needed unless it says Optional" is said once, at the top.
//
// S6-4: no "Leaving after an Adhyayan" question (owner: "we can derive it from bookings
// itself"). The answer comes from your confirmed Adhyayan bookings (leavesAfterAdhyayan). The
// day is a strip of the stay's days (DayStrip), not a page of radio rows. Refs:
// research/run-lab/book-redesign/s6-4-refs.md.
//
// S8: the Book tab's Travel category uses this same form (in a card: `inCard`), the same point
// list (now grouped: Planes Live, s8-refs.md), the same "Each person" row and the same short
// fixes. "Where exactly?" is the comments field's name when a point is Other.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';

import { weekdayShort } from '../Flow';
import { isStation, tripAway, type Trip } from '../booking';
import { Field, Ico, Press, Txt, haptic, type IcoName } from '../kit';
import { R, useLook } from '../look';
import {
  LUGGAGE,
  OTHER_POINT,
  RC,
  bookings,
  shibirs,
  travelPoints,
  utsavOn,
  type DayKey,
} from '../mock';
import { Group, PickRow } from './SheetParts';

/** "17:05" → "5:05 pm". */
export function timeWord(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return '';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
const hhmm = (t: Date) =>
  `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
const asDate = (s: string) => {
  // Today's date at the time (9:00 when none): only the time is used.
  const t = new Date();
  t.setHours(9, 0, 0, 0);
  const [h, m] = s.split(':').map(Number);
  if (!Number.isNaN(h) && !Number.isNaN(m)) t.setHours(h, m);
  return t;
};

/** "Sat 17 Oct · Pickup → Research Centre": a trip in one line. */
export function tripLine(t: Trip) {
  const ends = t.pickup && t.drop ? `${t.pickup} → ${t.drop}` : 'Pickup and drop not set';
  return `${t.date ? weekdayShort(t.date) : 'No date'} · ${ends}`;
}

/** The fields a choice hides are cleared, so a hidden answer is never sent. The Adhyayan answer
 * is never asked: it is set from your bookings when the travel is saved (leavesAfterAdhyayan). */
export function tidyTrip(t: Trip): Trip {
  const away = tripAway(t);
  return {
    ...t,
    arrival: isStation(away) ? t.arrival : '',
    afterAdhyayan: false,
    fullCount: t.carType === 'full' ? t.fullCount : '',
  };
}

/**
 * Your confirmed Adhyayan at the Research Centre that ends on day `k`, or null. The lab reads the
 * mock bookings; the real app would read the member's Adhyayan bookings (status confirmed). The
 * backend's staff travel list derives the same thing on its own when it reads the list
 * (travelManagement.controller.js: a confirmed shibir booking whose end_date is the travel date).
 */
export function adhyayanEnding(k: DayKey | '') {
  if (!k) return null;
  for (const b of bookings) {
    if (b.type !== 'adhyayan' || b.status !== 'confirmed') continue;
    const s = shibirs.find((x) => x.id === b.shibirId);
    if (s && !s.away && s.end === k) return s;
  }
  return null;
}

/** "Leaving after an Adhyayan", derived: your own journey that starts at the Research Centre on
 * the day your confirmed Adhyayan ends. The bookings are yours, so it is never set for others. The
 * pickup rule is the lab's reading of docs 06 (the app asked only for a trip from the Centre). */
export const leavesAfterAdhyayan = (t: Trip, yours: boolean) =>
  yours && t.pickup === RC && !!adhyayanEnding(t.date);

/** The trip moved to day `k`. An Utsav at the Research Centre has its own list of points, so a
 * point that is not on the new day's list is cleared. */
export function retime(t: Trip, k: DayKey): Trip {
  const list = travelPoints(k);
  return tidyTrip({
    ...t,
    date: k,
    pickup: list.includes(t.pickup) ? t.pickup : '',
    drop: list.includes(t.drop) ? t.drop : '',
  });
}

export type End = 'pickup' | 'drop';

/** One end is the Research Centre, and only one: picking a point elsewhere sets the other end
 * to the Centre; picking the Centre when the other end is already there clears it. */
export function pickPoint(t: Trip, end: End, v: string): Trip {
  const other: End = end === 'pickup' ? 'drop' : 'pickup';
  const next: Partial<Trip> = { [end]: v };
  if (v !== RC) next[other] = RC;
  else if (t[other] === RC) next[other] = '';
  return tidyTrip({ ...t, ...next });
}

/** Two journeys with the same answers (the date aside: one date serves the whole booking). */
export function sameTrip(a: Trip, b: Trip) {
  const key = (t: Trip) =>
    JSON.stringify([
      t.pickup,
      t.drop,
      [...t.luggage].sort(),
      t.carType,
      t.fullCount,
      t.arrival,
      t.comments.trim(),
    ]);
  return key(a) === key(b);
}

/** The bar's short fix for each journey rule (the full rule is on the line above it). Shared by
 * Review's Add travel and the Travel tab (S8). */
// S8: kept short (18 letters at most) so the bar's fare and summary keep their room; the line
// over the bar says the rule in full.
export const TRIP_FIX: Record<string, string> = {
  'Pick the date you are travelling.': 'Pick a travel date',
  'Pick the day you return.': 'Pick a return day',
  'Choose a pickup and a drop point.': 'Choose the points',
  'One end of the journey must be the Research Centre, and only one.': 'Change one end',
  'Say what luggage is coming along.': 'Add luggage',
  'A full car needs the number of people travelling.': 'Add how many',
  'Add the train or flight arrival time.': 'Add arrival time',
  'Describe the other location in the comments.': 'Say where exactly',
};
export const fixOf = (rule: string) => TRIP_FIX[rule] ?? 'Finish the journey';

/** Drop the own journeys that came back to the shared one: that person is "Same as everyone"
 * again (the meals sheet keeps only the choices that differ, the same way). */
export const prune = (per: Record<string, Trip>, shared: Trip) =>
  Object.fromEntries(Object.entries(per).filter(([, t]) => !sameTrip(t, shared)));

/**
 * One person under "Each person": their name, then "Same as everyone", their own journey, or
 * what it misses (red), and a chevron (Splitwise's group members: s8-refs.md). Opens that
 * person's journey.
 */
export function JourneyRow({
  name,
  trip,
  own,
  rule,
  first,
  onPress,
}: {
  name: string;
  trip: Trip;
  own: boolean;
  /** What this person's own journey misses, or null. */
  rule: string | null;
  first?: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  // Other reads as the place typed under "Where exactly?", not the list's long name.
  const end = (x: string) => (x === OTHER_POINT ? trip.comments.trim() || 'Other' : x);
  const sub = rule
    ? rule
    : own
      ? `Own journey · ${end(trip.pickup)} → ${end(trip.drop)}`
      : 'Same as everyone';
  return (
    <Press
      testID={`Journey for ${name}`}
      label={`Journey for ${name}, ${sub}`}
      hint="Opens this person's journey"
      scaleTo={0.99}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{
        minHeight: 60,
        paddingHorizontal: 20,
        paddingVertical: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: L.hair,
      }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="body" style={{ fontFamily: L.sansMedium }}>
          {name}
        </Txt>
        <Txt v="caption" color={rule ? L.danger : own ? L.ink : undefined}>
          {sub}
        </Txt>
      </View>
      <Ico name="chevron-forward" size={18} color={L.ink3} />
    </Press>
  );
}

/** On an Utsav day at the Research Centre the pickup and drop points are the Utsav's: said once,
 * under the Date row. */
export function UtsavNote({ day }: { day: DayKey | '' }) {
  const utsav = day ? utsavOn(day) : null;
  return utsav ? (
    <Txt testID="Utsav points" v="caption" style={{ paddingHorizontal: 4 }}>
      {`${utsav.name} is on that day, so the pickup and drop points are the Utsav's.`}
    </Txt>
  ) : null;
}

/** What is special about a day of the stay: its short word for the tile and its words for a
 * screen reader. */
function dayTags(k: DayKey, stay: { start: DayKey; end: DayKey }, yours: boolean) {
  const out: { word: string; long: string }[] = [];
  const a = yours ? adhyayanEnding(k) : null;
  if (a) out.push({ word: 'Adhyayan', long: `your ${a.title} Adhyayan ends` });
  const u = utsavOn(k);
  if (u) out.push({ word: 'Utsav', long: u.name });
  if (k === stay.start) out.push({ word: 'Check-in', long: 'check-in' });
  if (k === stay.end) out.push({ word: 'Check-out', long: 'check-out' });
  return out;
}

/** "Mon 2 Nov, Diwali Utsav, check-in": a day of the strip as a screen reader says it. */
export const dayLabel = (k: DayKey, stay: { start: DayKey; end: DayKey }, yours: boolean) =>
  [weekdayShort(k), ...dayTags(k, stay, yours).map((t) => t.long)].join(', ');

const TILE = 60;
const TILE_GAP = 8;

/**
 * The day of the journey, as a strip of the stay's days and only those (Bounded's trip days,
 * Period Tracker's week strip: s6-4-refs.md). One tap picks. A tile is the weekday, the date and
 * one word for what is special: Check-in, Check-out, Utsav, or the day your Adhyayan ends. An
 * Utsav day is tinted so it reads as different before it is tapped. A short stay fills the width;
 * a long one scrolls, snaps to a tile, and keeps the picked day in view. All tiles are mounted
 * (a stay window is at most a few weeks), so a plain ScrollView, not a list.
 */
export function DayStrip({
  value,
  dates,
  stay,
  yours,
  onPick,
}: {
  value: DayKey | '';
  dates: DayKey[];
  stay: { start: DayKey; end: DayKey };
  /** You are travelling: your own Adhyayan's last day is marked. */
  yours: boolean;
  onPick: (k: DayKey) => void;
}) {
  const L = useLook();
  const [w, setW] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const n = dates.length;
  const fits = w > 0 && n * TILE + (n - 1) * TILE_GAP <= w;
  const tileW = fits ? (w - (n - 1) * TILE_GAP) / n : TILE;
  const at = dates.indexOf(value as DayKey);

  // Keep the picked day in view: on open, and when it changes.
  useEffect(() => {
    if (fits || at < 0 || !w) return;
    // The scroller runs 20 pt past each side of the page (it bleeds to the sheet's edges).
    const x = Math.max(0, 20 + at * (TILE + TILE_GAP) - (w + 40 - TILE) / 2);
    scroller.current?.scrollTo({ x, animated: false });
  }, [fits, at, w]);

  const tiles = dates.map((k) => {
    const on = k === value;
    const tags = dayTags(k, stay, yours);
    const utsav = !!utsavOn(k);
    const [wd, num] = weekdayShort(k).split(' ');
    return (
      <Press
        key={k}
        testID={weekdayShort(k)}
        label={dayLabel(k, stay, yours)}
        role="radio"
        selected={on}
        scaleTo={0.95}
        onPress={() => {
          if (on) return;
          haptic.select();
          onPick(k);
        }}
        style={{
          width: tileW,
          height: 84,
          borderRadius: R.input,
          borderCurve: 'continuous',
          backgroundColor: on ? L.accent : utsav ? L.accentTint : L.card,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
        }}>
        <Txt v="eyebrow" color={on ? L.accentInk : L.ink2} style={{ fontSize: 11 }}>
          {wd}
        </Txt>
        <Txt
          v="title"
          color={on ? L.accentInk : L.ink}
          style={{ fontSize: 24, lineHeight: 28, fontVariant: ['tabular-nums'] }}>
          {num}
        </Txt>
        <Txt
          v="caption"
          numberOfLines={1}
          color={on ? L.accentInk : L.ink2}
          style={{ fontSize: 10, lineHeight: 13, fontFamily: L.sansMedium }}>
          {tags[0]?.word ?? ' '}
        </Txt>
      </Press>
    );
  });

  return (
    <View
      testID="Travel days"
      onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}
      style={{ minHeight: 84 }}>
      {fits || !w ? (
        <View style={{ flexDirection: 'row', gap: TILE_GAP, opacity: w ? 1 : 0 }}>{tiles}</View>
      ) : (
        <ScrollView
          ref={scroller}
          testID="Travel days scroll"
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={TILE + TILE_GAP}
          decelerationRate="fast"
          style={{ marginHorizontal: -20 }}
          contentContainerStyle={{ paddingHorizontal: 20, gap: TILE_GAP }}>
          {tiles}
        </ScrollView>
      )}
    </View>
  );
}

/** The points one end can be, as a page of the sheet: one tap picks and goes back. */
export function PointList({
  end,
  trip,
  onPick,
}: {
  end: End;
  trip: Trip;
  onPick: (v: string) => void;
}) {
  const L = useLook();
  const points = travelPoints(trip.date || undefined);
  // S8: the points in small groups under a header (Planes Live's airports list), in the real
  // list's order inside each group. The Centre and Other need no header.
  const groups = POINT_GROUPS.map((g) => ({ ...g, xs: points.filter(g.has) })).filter(
    (g) => g.xs.length
  );
  return (
    <>
      <Txt v="caption" style={{ paddingHorizontal: 4 }}>
        One end of every journey is the Research Centre. Pick a point elsewhere and the other end is
        set to the Centre.
      </Txt>
      <View testID={end === 'pickup' ? 'Pickup points' : 'Drop points'} style={{ gap: 16 }}>
        {groups.map((g) => (
          <View key={g.key} style={{ gap: 6 }}>
            {g.title ? (
              <Txt v="caption" accessibilityRole="header" style={{ paddingHorizontal: 4 }}>
                {g.title}
              </Txt>
            ) : null}
            <View
              style={{
                backgroundColor: L.card,
                borderRadius: R.card,
                borderCurve: 'continuous',
                overflow: 'hidden',
              }}>
              {g.xs.map((x, i) => (
                <PickRow
                  key={x}
                  first={i === 0}
                  role="radio"
                  title={x}
                  on={trip[end] === x}
                  onPress={() => onPick(x)}
                />
              ))}
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

const isAway = (x: string) => x !== RC && x !== OTHER_POINT;
const POINT_GROUPS: { key: string; title: string | null; has: (x: string) => boolean }[] = [
  { key: 'rc', title: null, has: (x) => x === RC },
  { key: 'city', title: 'In the city', has: (x) => isAway(x) && !/Airport|Railway/.test(x) },
  { key: 'air', title: 'Airports', has: (x) => /Airport/.test(x) },
  { key: 'rail', title: 'Railway stations', has: (x) => /Railway/.test(x) },
  { key: 'other', title: null, has: (x) => x === OTHER_POINT },
];

/** A row that opens a picker: an icon, the field's name small, its value under it. */
export function FieldRow({
  testID,
  icon,
  label,
  value,
  placeholder,
  first,
  onPress,
}: {
  testID: string;
  icon: IcoName;
  label: string;
  value: string;
  placeholder: string;
  first?: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      testID={testID}
      label={`${label}, ${value || placeholder}`}
      scaleTo={0.99}
      onPress={onPress}
      style={{
        minHeight: 64,
        paddingLeft: 20,
        paddingRight: 8,
        paddingVertical: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: L.hair,
      }}>
      <Ico name={icon} size={20} color={L.ink2} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="caption">{label}</Txt>
        <Txt
          v="body"
          c={value ? 'ink' : 'ink3'}
          style={value ? { fontFamily: L.sansMedium } : undefined}>
          {value || placeholder}
        </Txt>
      </View>
    </Press>
  );
}

/** A 44-pt round step button for the full car's count. */
function StepBtn({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: IcoName;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      label={label}
      disabled={disabled}
      scaleTo={0.94}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: L.fill,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ico name={icon} size={20} color={disabled ? L.ink3 : L.ink} />
    </Press>
  );
}

export function TravelForm({
  trip,
  onChange,
  onOpenPoints,
  inCard,
}: {
  trip: Trip;
  onChange: (t: Trip) => void;
  /** Opens the list of points for one end (a page of the sheet around the form). */
  onOpenPoints: (end: End) => void;
  /** S8: inside a Book tab card: the groups are rows under a small header, not cards. */
  inCard?: boolean;
}) {
  const L = useLook();
  const [picking, setPicking] = useState(false);
  const set = (patch: Partial<Trip>) => onChange(tidyTrip({ ...trip, ...patch }));
  const away = tripAway(trip);
  const station = isStation(away);
  const people = Number(trip.fullCount) || 0;
  const luggage = (k: string) => {
    const on = trip.luggage.includes(k);
    if (k === 'NONE') return set({ luggage: on ? [] : ['NONE'] });
    const rest = trip.luggage.filter((x) => x !== 'NONE' && x !== k);
    set({ luggage: on ? rest : [...rest, k] });
  };

  const pad = inCard ? 20 : 4;
  return (
    <View testID="Travel form" style={{ gap: inCard ? 20 : 24 }}>
      <Txt testID="Required note" v="caption" style={{ paddingHorizontal: pad }}>
        Every field is needed unless it says Optional.
      </Txt>

      <View style={{ gap: 8 }}>
        <Group title="Route" testID="Route" flat={inCard}>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1 }}>
              <FieldRow
                testID="Pickup"
                icon="navigate-outline"
                label="Pickup"
                value={trip.pickup}
                placeholder="Choose a point"
                first
                onPress={() => onOpenPoints('pickup')}
              />
              <FieldRow
                testID="Drop"
                icon="location-outline"
                label="Drop"
                value={trip.drop}
                placeholder="Choose a point"
                onPress={() => onOpenPoints('drop')}
              />
            </View>
            {/* Between the two rows, as on a taxi search: a ride to the Centre becomes a ride
                from it. */}
            <View style={{ width: 64, alignItems: 'center', justifyContent: 'center' }}>
              <StepBtn
                icon="swap-vertical"
                label="Swap pickup and drop"
                disabled={!trip.pickup && !trip.drop}
                onPress={() => set({ pickup: trip.drop, drop: trip.pickup })}
              />
            </View>
          </View>
          {station ? (
            <FieldRow
              testID="Flight or train time"
              icon="time-outline"
              label="Flight or train time"
              value={trip.arrival ? timeWord(trip.arrival) : ''}
              placeholder="Choose a time"
              onPress={() => setPicking(true)}
            />
          ) : null}
          {station ? (
            // Owner, 23 Oct: the wheel inside the page looked unlike iOS. The real app's picker
            // (FoodBookingCancellation): the system wheel in a sheet from the bottom with Confirm
            // and Cancel on iOS, the system time dialog on Android. Nothing is set until Confirm.
            <DateTimePickerModal
              testID="Arrival time picker"
              isVisible={picking}
              mode="time"
              date={asDate(trip.arrival)}
              minuteInterval={5}
              buttonTextColorIOS={L.accent}
              onConfirm={(t) => {
                setPicking(false);
                // The simulator's picker can hand back no time when the wheel was not moved:
                // set nothing rather than a broken one.
                if (t instanceof Date && !Number.isNaN(t.getTime())) set({ arrival: hhmm(t) });
              }}
              onCancel={() => setPicking(false)}
            />
          ) : null}
        </Group>
        {station ? (
          <Txt testID="Time note" v="caption" style={{ paddingHorizontal: pad }}>
            {trip.pickup === away
              ? 'When your train or flight arrives, so the car is there.'
              : 'When your train or flight leaves, so the car gets you there in time.'}
          </Txt>
        ) : null}
      </View>

      <Group title="Luggage" testID="Luggage" flat={inCard}>
        {LUGGAGE.map((x, i) => (
          <PickRow
            key={x.key}
            first={i === 0}
            role="checkbox"
            title={x.text}
            on={trip.luggage.includes(x.key)}
            onPress={() => luggage(x.key)}
          />
        ))}
      </Group>

      <Group title="Car" testID="Car type" flat={inCard}>
        <PickRow
          first
          role="radio"
          title="Regular car"
          on={trip.carType === 'regular'}
          onPress={() => set({ carType: 'regular' })}
        />
        <PickRow
          role="radio"
          title="Full car"
          sub="Booked for your group alone"
          on={trip.carType === 'full'}
          onPress={() => set({ carType: 'full' })}
        />
        {trip.carType === 'full' ? (
          <View
            testID="People in the car"
            style={{
              minHeight: 64,
              paddingLeft: 20,
              paddingRight: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: L.hair,
            }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="body" style={{ fontFamily: L.sansMedium }}>
                People in the car
              </Txt>
              <Txt v="caption">How many are travelling</Txt>
            </View>
            <StepBtn
              icon="remove"
              label="Fewer people in the car"
              disabled={people <= 1}
              onPress={() => set({ fullCount: String(people - 1) })}
            />
            <Txt
              testID="People count"
              v="headline"
              center
              accessibilityLabel={
                people ? (people === 1 ? '1 person' : `${people} people`) : 'Not set'
              }
              style={{ minWidth: 28, fontVariant: ['tabular-nums'] }}>
              {people ? String(people) : '–'}
            </Txt>
            <StepBtn
              icon="add"
              label="More people in the car"
              disabled={people >= 99}
              onPress={() => set({ fullCount: String(people + 1) })}
            />
          </View>
        ) : null}
      </Group>

      {/* S8: for Other the field asks "Where exactly?" (the real app's Other field). */}
      <View style={inCard ? { paddingHorizontal: 16 } : undefined}>
        <Field
          label={away === OTHER_POINT ? 'Where exactly?' : 'Comments'}
          value={trip.comments}
          onChangeText={(t) => set({ comments: t })}
          multiline
          placeholder={
            away === OTHER_POINT ? 'The address or a landmark' : 'Anything the driver should know'
          }
          hint={
            away === OTHER_POINT ? 'Needed for Other: say where to pick up or drop.' : 'Optional.'
          }
        />
      </View>
    </View>
  );
}
