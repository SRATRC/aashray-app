// v4 booking draft + mock prices + quote/validate. The backend decides in the real app; this is a
// stand-in that follows the rules in the business-logic docs, so the lab screens only display.
import { create } from 'zustand';

import {
  type BookingType,
  type Credits,
  type DayKey,
  type LabState,
  type ResStatus,
  OTHER_POINT as TRIP_OTHER,
  RC as TRIP_RC,
  addDays,
  bookings,
  daysBetween,
  isFullNight,
  lookupMumukshu,
  member,
  monthName,
  mumukshuGender,
  mumukshuUtsavIds,
  pendingPayments,
  rangeShort,
  shibirs,
  todayKey,
  useLab,
  type UtsavInfo,
  utsavOn,
  utsavs,
} from './mock';

// ── Prices (mock, from the docs). Screens never inline a number. ─────────────
export const PRICE = {
  nightNonAc: 700,
  nightAc: 1100,
  // A day visit: no room is free; a room for the day is the half-day price (owner, 14 Oct).
  dayNonAc: 350,
  dayAc: 550,
  nightFlat: 700, // flat, for anyone who is not the owner
  guestMeal: { breakfast: 60, lunch: 120, dinner: 120 },
  travel: 0, // staff set the fare later
};
export const ROLLING_WINDOW_NIGHTS = 9;

export type RoomKey = 'nac' | 'ac';
export type FloorKey = 'n' | 'SC';
export type MealKey = 'breakfast' | 'lunch' | 'dinner';
export type SpiceKey = 'regular' | 'nonspicy';
export type HighTeaKey = 'TEA' | 'COFFEE' | 'NONE';
export type CarType = 'regular' | 'full';

export const stayRate = (room: RoomKey) => (room === 'ac' ? PRICE.nightAc : PRICE.nightNonAc);
/** A room for the day on a day visit (half-day price). */
export const dayRoomRate = (room: RoomKey) => (room === 'ac' ? PRICE.dayAc : PRICE.dayNonAc);
/** What one person's day visit costs: their room for the day, or nothing without a room. */
export const dayVisitRate = (p: { needRoom: 'no' | 'yes'; room: RoomKey }) =>
  p.needRoom === 'yes' ? dayRoomRate(p.room) : 0;
export const MEAL_ORDER: MealKey[] = ['breakfast', 'lunch', 'dinner'];

/** "₹2,100" (Indian digit grouping, no Intl needed). */
export function rupees(n: number) {
  const s = String(Math.abs(Math.round(n)));
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${n < 0 ? '−' : ''}₹${rest ? `${rest},${last3}` : last3}`;
}

// ── Draft ────────────────────────────────────────────────────────────────────
export type Audience = 'self' | 'guests' | 'mumukshus';

/** One person on the booking. Every per-type option lives here; each flow reads its own. */
export type Person = {
  id: string;
  phone: string; // digits
  name: string; // guests type it; Mumukshus fill it from the lookup
  gender: '' | 'M' | 'F';
  guestType: '' | 'Driver' | 'VIP' | 'Friend' | 'Family';
  // Raj Sharan
  room: RoomKey;
  floor: FloorKey;
  needRoom: 'no' | 'yes'; // day visit only
  // Raj Prasad
  meals: MealKey[];
  spice: SpiceKey;
  highTea: HighTeaKey;
  // Raj Pravas
  pickup: string;
  drop: string;
  luggage: string[];
  carType: CarType;
  fullCount: string;
  arrival: string;
  where: string; // "Where exactly?" for Other
  afterAdhyayan: boolean;
  // Raj Utsav
  pkg: string; // package key
  byCar: 'no' | 'yes';
  carNo: string;
  seva: string;
};

let seq = 0;
export const newPerson = (over: Partial<Person> = {}): Person => ({
  id: `p${++seq}`,
  phone: '',
  name: '',
  gender: '',
  guestType: '',
  room: 'nac',
  floor: 'n',
  needRoom: 'no',
  meals: ['breakfast', 'lunch', 'dinner'],
  spice: 'regular',
  highTea: 'NONE',
  pickup: '',
  drop: '',
  luggage: [],
  carType: 'regular',
  fullCount: '',
  arrival: '',
  where: '',
  afterAdhyayan: false,
  pkg: '',
  byCar: 'no',
  carNo: '',
  seva: '',
  ...over,
});

/** Options for a stay, food or travel booked as an add-on to the main booking. */
export type AddonStay = { start: DayKey; end: DayKey; room: RoomKey; floor: FloorKey };
export type AddonFood = {
  start: DayKey;
  end: DayKey;
  meals: MealKey[];
  spice: SpiceKey;
  highTea: HighTeaKey;
  /** S6: the people (ids) who need meals. Unset means everyone on the booking. */
  for?: string[];
  /**
   * S6-3: a person's own meals, spice and high tea, keyed by id. Unset means they share the
   * defaults above. The days are one range for everyone: the backend takes a single start and end
   * date for the whole booking, but each group of people has its own meals, spice and high tea
   * (foodBooking.helper.js `mumukshuGroup`).
   */
  per?: Record<string, MealChoice>;
};
/** What can differ per person in a meals add-on. */
export type MealChoice = { meals: MealKey[]; spice: SpiceKey; highTea: HighTeaKey };
/**
 * S7: the Food tab's meals. The fields are shared by everyone; `per` holds a person's own change.
 * Same shape as a meals add-on without its dates: the backend takes one start and end for the
 * whole booking and a meals, spice and high-tea choice per person (foodBooking.helper.js).
 */
export type FoodChoice = MealChoice & { per?: Record<string, MealChoice> };
export const MEALS_DEFAULT: MealChoice = {
  meals: ['breakfast', 'lunch', 'dinner'],
  spice: 'regular',
  highTea: 'NONE',
};
export type AddonTravel = Pick<
  Person,
  'pickup' | 'drop' | 'luggage' | 'carType' | 'fullCount' | 'arrival' | 'where'
> & { date: DayKey };
export type Addons = {
  stay?: AddonStay;
  food?: AddonFood;
  adhyayan?: string; // shibir id
  travel?: AddonTravel;
  /**
   * S6: Review's Add travel. One trip per person (keyed by id), with every field of the real
   * travel form. Travel costs nothing at booking (docs 06/08): staff set the fare later, so it
   * adds no line to the quote.
   */
  trips?: Record<string, Trip>;
  /**
   * S6-4: the journey everyone shares, set once in the sheet. A person whose trip in `trips`
   * differs from it has their own journey; everyone else has this one. `trips` stays what is sent.
   */
  tripShared?: Trip;
  /**
   * Owner, 23 Oct: a return in the add-on, one journey back for everyone travelling, on its own
   * day. The backend books every travel entry of `addons` on its own date
   * (mumukshuBooking.controller.js book → bookTravel per entry; checkTravelAlreadyBooked blocks
   * only the same direction on the same day), so the return goes as a second travel entry. That
   * works on main today; the Travel tab's return waits for PR #346.
   */
  tripBack?: { date: DayKey; trip: Trip };
};

/**
 * One person's journey, with every field of the real travel form (app TravelBooking/TravelAddon,
 * backend mumukshuBooking travel case, docs 06). The S8 Travel tab reuses it.
 */
export type Trip = {
  date: DayKey;
  pickup: string;
  drop: string;
  /** Multi-select; sent joined with ", " like the real app. */
  luggage: string[];
  carType: CarType;
  /** Full car only: how many people travel, digits, at most 2. */
  fullCount: string;
  /** Train or flight arrival time, for an airport or railway end. */
  arrival: string;
  /** Leaving after the Adhyayan? S6-4: never asked; set at save from your confirmed Adhyayan
   * bookings (leavesAfterAdhyayan in flows/TravelForm.tsx). */
  afterAdhyayan: boolean;
  comments: string;
};

/** A new trip on `date`: to the Research Centre, Regular car, not after an Adhyayan. */
export const newTrip = (date: DayKey): Trip => ({
  date,
  pickup: '',
  drop: TRIP_RC,
  luggage: [],
  carType: 'regular',
  fullCount: '',
  arrival: '',
  afterAdhyayan: false,
  comments: '',
});

/** An airport or railway end, where the real app asks for the arrival time. */
export const isStation = (s: string) => /Airport|Railway/.test(s);

/** The far end of a trip (the end that is not the Research Centre), or ''. */
export const tripAway = (t: Pick<Trip, 'pickup' | 'drop'>) =>
  t.pickup === TRIP_RC ? t.drop : t.drop === TRIP_RC ? t.pickup : '';

/**
 * A trip's first missing piece, or null. Same strings and order as the real app's travel rules;
 * the date must be one of `dates` (the stay's days) when given.
 */
export function tripRule(t: Trip, dates?: DayKey[]): string | null {
  if (!t.date || (dates && !dates.includes(t.date))) return 'Pick the date you are travelling.';
  if (!t.pickup || !t.drop) return 'Choose a pickup and a drop point.';
  if ((t.pickup === TRIP_RC) === (t.drop === TRIP_RC)) {
    return 'One end of the journey must be the Research Centre, and only one.';
  }
  if (t.luggage.length === 0) return 'Say what luggage is coming along.';
  if (t.carType === 'full' && !(Number(t.fullCount) > 0)) {
    return 'A full car needs the number of people travelling.';
  }
  const away = tripAway(t);
  if (isStation(away) && !t.arrival.trim()) return 'Add the train or flight arrival time.';
  if (away === TRIP_OTHER && !t.comments.trim()) {
    return 'Describe the other location in the comments.';
  }
  return null;
}

/**
 * S8: the Travel tab's journeys. `shared` is everyone's; `per` holds a person's own journey,
 * keyed by id, only while it differs. The one travel date is the draft's `start` (the backend
 * takes one date for the whole group: mumukshuBooking.controller.js bookTravel L561-565).
 */
export type TravelChoice = { shared: Trip; per?: Record<string, Trip>; back?: TravelBack };

/**
 * Owner, 20 Oct: a return journey. Set only when Return is chosen. `date` is '' until the day is
 * picked; it may be the day you go, never before it. `trip` is unset while the return is the way
 * there reversed. The return is one journey for everyone on the booking. Backend PR #346 (open, not
 * merged): return_date with returnMumukshuGroup, a full travel group of its own, both or neither,
 * and return_date on or after date.
 */
export type TravelBack = { date: DayKey | ''; trip?: Trip };

/**
 * S9: the Utsav tab's choices for one person: the package, arriving by car and the car number,
 * and the seva preference (optional). `shared` is everyone's; `per` holds one person's own,
 * keyed by id, only while it differs (the backend takes them per person:
 * utsavBooking.helper.js L105-108).
 */
export type UtsavPick = { pkgs: string[]; byCar: 'no' | 'yes'; carNo: string; seva: string };
export type UtsavChoice = { shared: UtsavPick; per?: Record<string, UtsavPick> };
export const newUtsavPick = (): UtsavPick => ({ pkgs: [], byCar: 'no', carNo: '', seva: '' });
/** One person's Utsav choices: their own, else everyone's; a v1 draft keeps them on the person. */
export function utsavPickOf(d: Draft, p: Person): UtsavPick {
  if (d.utsav) return d.utsav.per?.[p.id] ?? d.utsav.shared;
  return { pkgs: p.pkg ? [p.pkg] : [], byCar: p.byCar, carNo: p.carNo, seva: p.seva };
}

// ── Packages that go together (owner, 16 Oct: Paryushan) ─────────────────────────────────────
// The admin decides per Utsav which packages one person may book together (`combos`). With none,
// one package a person, as the backend allows today (utsav_boking.model.js L46: one packageid).

/** The picked packages, in the Utsav's own order. */
export const picked = (u: UtsavInfo, keys: string[]) =>
  u.packages.filter((k) => keys.includes(k.key));
/** "First 4 Days + Last Day (No Stay)". */
export const packagesWord = (u: UtsavInfo, keys: string[]) =>
  picked(u, keys)
    .map((k) => k.name)
    .join(' + ');
/** Whether one person may hold all these packages: one always; more only as the admin allows. */
export const combines = (u: UtsavInfo, keys: string[]) =>
  keys.length <= 1 || (u.combos ?? []).some((c) => keys.every((k) => c.includes(k)));
/**
 * Why package `key` cannot join the picks, in plain words with the fix, or null when it can (or
 * is picked, or the Utsav takes one package and a tap just swaps it). From the package dates:
 * "Last 4 Days already includes the last day. Untick Last 4 Days to choose this."
 */
export function packageBlock(u: UtsavInfo, keys: string[], key: string): string | null {
  if (!u.combos || keys.length === 0 || keys.includes(key) || combines(u, [...keys, key]))
    return null;
  const x = u.packages.find((k) => k.key === key);
  const blockers = picked(u, keys).filter((k) => !combines(u, [k.key, key]));
  const p = blockers[0];
  if (!x || !p) return null;
  // G3-nits 2: with two picked packages in the way, the reason names both.
  const names = and(blockers.map((k) => k.name));
  const xs = x.start ?? u.start;
  const xe = x.end ?? u.end;
  const ps = p.start ?? u.start;
  const pe = p.end ?? u.end;
  const days =
    xs !== xe
      ? 'these days'
      : xe === u.end
        ? 'the last day'
        : xs === u.start
          ? 'the first day'
          : rangeShort(xs, xe);
  const why =
    ps <= xs && xe <= pe
      ? `${names} already includes ${days}.`
      : xs <= ps && pe <= xe
        ? `Includes ${names}.`
        : xs <= pe && ps <= xe
          ? `Overlaps ${names}.`
          : `Can't be booked with ${names}.`;
  return `${why} Untick ${names} to choose this.`;
}
/**
 * A car number as typed: capitals and digits only. G3-nits 3: up to 20 are kept (a longer paste
 * is cut at 20), so a number of 11 or more shows an error and blocks Continue instead of being
 * cut to ten without a word. A valid number is exactly 10.
 */
export const carNumberOf = (v: string) =>
  v
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);

export type Draft = {
  type: BookingType;
  audience: Audience;
  self: Person;
  guests: Person[];
  mumukshus: Person[];
  mode: 'dates' | 'day'; // Raj Sharan: dates, or a one-day visit
  start?: DayKey; // stay/flat/food range start, or the travel date
  end?: DayKey;
  shibirId?: string;
  utsavId?: string;
  addons: Addons;
  reason: string; // why the extra nights
  /**
   * The v2 Book tab's mixed party (S4e): you when `self` is true, plus everyone in `mumukshus`
   * and `guests`. It overrides `audience`. Unset in the v1 flows.
   */
  party?: { self: boolean };
  /**
   * S7: a Raj Sharan stay in the member's own flat ("My flat"). It counts only for a flat owner
   * and not for a day visit: read it through `isFlatStay`, never directly.
   */
  flat?: boolean;
  /** S7: the Food tab's meals. Unset means the defaults for everyone. */
  food?: FoodChoice;
  /** S8: the Travel tab's journeys. Unset means one new journey for everyone. */
  travel?: TravelChoice;
  /** S9: the Utsav tab's package and arrival choices. Unset means nothing chosen yet. */
  utsav?: UtsavChoice;
};

const fresh = (): Draft => ({
  type: 'stay',
  audience: 'self',
  self: newPerson(),
  guests: [],
  mumukshus: [],
  mode: 'dates',
  addons: {},
  reason: '',
  // Listed so a reset clears it: the store merges, so a missing key would survive.
  party: undefined,
  flat: undefined,
  food: undefined,
  travel: undefined,
  utsav: undefined,
});

/**
 * G2-fix1: what a person leaves behind when they come off the party: their journey and their own
 * meals (the backend takes only the people on the booking). Hidden is not enough; the choices go.
 */
function withoutChoices(s: Draft, id: string): Partial<Draft> {
  const { [id]: _trip, ...trips } = s.addons.trips ?? {};
  const { [id]: _ownTrip, ...ownTrips } = s.travel?.per ?? {};
  const { [id]: _ownUtsav, ...ownUtsav } = s.utsav?.per ?? {};
  const food = s.addons.food;
  const per = (m?: Record<string, MealChoice>) => {
    if (!m) return m;
    const { [id]: _own, ...rest } = m;
    return rest;
  };
  return {
    addons: {
      ...s.addons,
      // No one left on the journey: the travel add-on goes, so Review does not ask who travels.
      ...(s.addons.trips
        ? Object.keys(trips).length
          ? { trips }
          : { trips: undefined, tripShared: undefined, tripBack: undefined }
        : {}),
      ...(food
        ? { food: { ...food, for: food.for?.filter((x) => x !== id), per: per(food.per) } }
        : {}),
    },
    ...(s.food ? { food: { ...s.food, per: per(s.food.per) } } : {}),
    // S8: their own journey on the Travel tab goes too.
    ...(s.travel?.per?.[id] ? { travel: { ...s.travel, per: ownTrips } } : {}),
    // S9: and their own Utsav package.
    ...(s.utsav?.per?.[id] ? { utsav: { ...s.utsav, per: ownUtsav } } : {}),
  };
}

type Store = Draft & {
  begin: (type: BookingType) => void;
  set: (patch: Partial<Draft>) => void;
  setSelf: (patch: Partial<Person>) => void;
  addPerson: (list: 'guests' | 'mumukshus') => void;
  patchPerson: (list: 'guests' | 'mumukshus', id: string, patch: Partial<Person>) => void;
  removePerson: (list: 'guests' | 'mumukshus', id: string) => void;
  /** Tick or untick yourself on the v2 party. Unticking drops your travel and meal choices. */
  setSelfOn: (on: boolean) => void;
  setAddon: <K extends keyof Addons>(key: K, value: Addons[K] | undefined) => void;
  /** Back to an empty draft. Call after a booking completes or the member leaves via the result. */
  reset: () => void;
  /** S6: counts resets, so a screen that keeps its own state (the Book tab) can start over. */
  gen: number;
};

/** The draft survives going back from review. Starting the same type again keeps it; a new type resets. */
export const useDraft = create<Store>((set, get) => ({
  ...fresh(),
  begin: (type) => {
    if (get().type !== type) set({ ...fresh(), type });
  },
  set: (patch) => set(patch),
  setSelf: (patch) => set((s) => ({ self: { ...s.self, ...patch } })),
  addPerson: (list) => set((s) => ({ [list]: [...s[list], newPerson()] }) as Partial<Draft>),
  patchPerson: (list, id, patch) =>
    set(
      (s) =>
        ({ [list]: s[list].map((p) => (p.id === id ? { ...p, ...patch } : p)) }) as Partial<Draft>
    ),
  removePerson: (list, id) =>
    set(
      (s) =>
        ({ [list]: s[list].filter((p) => p.id !== id), ...withoutChoices(s, id) }) as Partial<Draft>
    ),
  setSelfOn: (on) =>
    set((s) => ({ party: { self: on }, ...(on ? {} : withoutChoices(s, s.self.id)) })),
  setAddon: (key, value) => set((s) => ({ addons: { ...s.addons, [key]: value } })),
  gen: 0,
  // The dates and picks are listed: the store merges, so a key fresh() leaves out would survive.
  reset: () =>
    set({
      ...fresh(),
      type: get().type,
      start: undefined,
      end: undefined,
      shibirId: undefined,
      utsavId: undefined,
      gen: get().gen + 1,
    }),
}));

/** Who is on the booking, in order. A Mumukshu's name comes from the lookup. */
export function attendees(d: Draft): Person[] {
  const named = () => d.mumukshus.map((p) => ({ ...p, name: lookupMumukshu(p.phone) ?? p.name }));
  if (d.party) return [...(d.party.self ? [d.self] : []), ...named(), ...d.guests];
  if (d.audience === 'self') return [d.self];
  if (d.audience === 'guests') return d.guests;
  return named();
}

export const personLabel = (d: Draft, p: Person, i: number) => {
  if (d.party) return p.id === d.self.id ? 'You' : p.name.trim() || `Person ${i + 1}`;
  return d.audience === 'self'
    ? 'You'
    : p.name.trim() || `${d.audience === 'guests' ? 'Guest' : 'Mumukshu'} ${i + 1}`;
};

// ── Dates and nights ─────────────────────────────────────────────────────────
/** A real calendar day written "YYYY-MM-DD" ("2026-02-30" and "17 Oct" are not). */
export const isDay = (k?: string): k is DayKey =>
  !!k && /^\d{4}-\d{2}-\d{2}$/.test(k) && addDays(k, 0) === k;
/** Never NaN: a bad or missing date counts as no nights. */
export const nightsOf = (start?: DayKey, end?: DayKey) =>
  isDay(start) && isDay(end) ? Math.max(0, daysBetween(start, end)) : 0;
/** Days of meals, both ends counted. Never NaN. */
export const mealDaysOf = (start?: DayKey, end?: DayKey) =>
  isDay(start) && (end === undefined || isDay(end))
    ? Math.max(1, daysBetween(start, end ?? start) + 1)
    : 0;

/**
 * What is wrong with a stay's dates, in a short fix, or null. A day visit has no check-out.
 * Used by validate() and by the dates page, so the button and the quote never disagree.
 */
export function stayDatesFix(
  dayVisit: boolean,
  start?: DayKey,
  end?: DayKey,
  today = todayKey(),
  // S7: a flat stay does not use the rooms, so full nights do not stop it (backend flatBooking
  // has no room check).
  full = true
): string | null {
  if (dayVisit) {
    if (!start) return 'Pick the day you are visiting.';
    if (!isDay(start)) return 'That date looks wrong. Pick the day again.';
    if (start < today) return 'That day has passed. Pick a day from today on.';
    if (full && isFullNight(start)) return fullNote([start], true);
    return null;
  }
  if (!start || !end || start === end) return 'Pick a check-in and a check-out date.';
  if (!isDay(start) || !isDay(end)) return 'Those dates look wrong. Pick them again.';
  if (start < today) return 'Those dates have passed. Pick new ones.';
  if (end < start) return 'Check-out must come after check-in.';
  const nights = full ? fullNightsIn(start, end) : [];
  if (nights.length) return fullNote(nights);
  return null;
}

/** The full nights a stay from start to end would spend (the check-out day is not a night). */
export function fullNightsIn(start: DayKey, end: DayKey): DayKey[] {
  const out: DayKey[] = [];
  for (let k = start; k < end; k = addDays(k, 1)) if (isFullNight(k)) out.push(k);
  return out;
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekdayOf = (k: DayKey) =>
  WEEKDAY[new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8))).getUTCDay()];
/**
 * "Fri 23 and Sat 24 Oct": the month is said once per run of days in the same month, and the year
 * only when it is not the lab's.
 */
function dayList(days: DayKey[]) {
  const year = (k: DayKey) =>
    Number(k.slice(0, 4)) === useLab.getState().now.y ? '' : ` ${k.slice(0, 4)}`;
  const parts = days.map((k, i) => {
    const more = i < days.length - 1 && days[i + 1].slice(0, 7) === k.slice(0, 7);
    return `${weekdayOf(k)} ${Number(k.slice(8))}${more ? '' : ` ${monthName(k)}${year(k)}`}`;
  });
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return list;
}

/** "Fri 23 and Sat 24 Oct are full. Choose other dates." */
export function fullNote(days: DayKey[], oneDay = false) {
  const verb = days.length === 1 ? 'is' : 'are';
  return `${dayList(days)} ${verb} full. ${oneDay ? 'Choose another day.' : 'Choose other dates.'}`;
}

/**
 * Owner, 20 Oct: no meals on a day a stay cannot be booked. In the lab that is a night the stay
 * calendar closes (its full nights stand in for the backend's blocked days) and a day of an Utsav
 * at the Research Centre (the backend blocks stays over it). The backend's food booking checks
 * neither yet, so the real app needs that change first.
 */
export const mealClosed = (k: DayKey) => isFullNight(k) || !!utsavOn(k);

/** The closed meal days from start to end, both days counted. */
export function mealClosedIn(start: DayKey, end: DayKey = start): DayKey[] {
  const out: DayKey[] = [];
  for (let k = start; k <= end; k = addDays(k, 1)) if (mealClosed(k)) out.push(k);
  return out;
}

/**
 * "Meals are closed during Diwali Utsav (31 Oct – 2 Nov). Choose other days." or "Fri 23 and
 * Sat 24 Oct are closed for meals. Choose other days."
 */
export function mealClosedNote(days: DayKey[], oneDay = false) {
  const again = oneDay ? 'Choose another day.' : 'Choose other days.';
  const u = days.map(utsavOn).find(Boolean);
  if (u) return `Meals are closed during ${u.name} (${rangeShort(u.start, u.end)}). ${again}`;
  return `${dayList(days)} ${days.length === 1 ? 'is' : 'are'} closed for meals. ${again}`;
}

/**
 * Meals close at 11 AM the day before: tomorrow is open before 11 AM, the day after tomorrow later.
 * Only the app enforces this for members; the backend checks only for past dates (docs 05). A
 * screen passes the `now` it subscribes to, so a `?now=` change re-draws it.
 */
export function minFoodDate(now = useLab.getState().now): DayKey {
  return addDays(todayKey(now), now.h < 11 ? 1 : 2);
}

/** What is wrong with the days meals are booked for, or null. validate('food') starts with it. */
export function foodDatesFix(
  start?: DayKey,
  end?: DayKey,
  now: LabState['now'] = useLab.getState().now
): string | null {
  if (!start) return 'Pick the days you need meals for.';
  if (!isDay(start) || (end !== undefined && (!isDay(end) || end < start)))
    return 'Those dates look wrong. Pick them again.';
  if (start < minFoodDate(now)) return 'Meals must be booked before 11 AM the day before.';
  const shut = mealClosedIn(start, end);
  if (shut.length) return mealClosedNote(shut, !end || end === start);
  return null;
}

// ── Quote ────────────────────────────────────────────────────────────────────
export type Verdict = 'available' | 'waitlist' | 'awaiting';
export type Line = {
  key: string;
  section: BookingType; // which card it belongs to
  label: string;
  amount: number; // what is charged now (0 for a waitlisted line)
  struck?: number; // the price shown crossed out, when waitlisted
  verdict: Verdict;
  reason?:
    'ROLLING_WINDOW_LIMIT' | 'FULL' | 'CLOSED' | 'ROOM_UNAVAILABLE' | 'UTSAV_BOUNDARY' | 'NO_SEAT';
  /** G2-fix1: the nights this line covers, when the stay was split around an Utsav. */
  span?: { start: DayKey; end: DayKey; nights: number };
  /** G2-fix1: the Utsav whose nights this person's stay leaves out. */
  covered?: UtsavInfo;
  /** The person the line is for, when it is one person's (stay, food). */
  personId?: string;
};
export type Quote = {
  lines: Line[];
  creditLines: { label: string; amount: number }[];
  subtotal: number;
  credit: number;
  total: number;
  waitlisted: boolean; // every chargeable line is waitlisted
  partWaitlisted: boolean; // some are
  awaiting: boolean; // a stay is over the rolling window
  verdict: Verdict;
  payLabel: string;
};

type Member = { resStatus: ResStatus; isFlatOwner: boolean; credits: Credits };
/**
 * The member as the lab switches set them. A screen passes the stay credit it subscribes to, so
 * a `?credit=` change re-prices it (the React Compiler caches on inputs, not on store reads).
 */
export const labMember = (stayCredit?: number): Member => {
  const l = useLab.getState();
  return {
    resStatus: l.resStatus,
    isFlatOwner: l.isFlatOwner,
    credits: { ...member.credits, stay: stayCredit ?? l.stayCredit },
  };
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * S7: is this a stay in the member's own flat? Only a flat owner can book one (backend
 * flatBooking: "Only flat owners can book"), and never as a day visit. A `flat` left on the draft
 * after `?owner=0` prices as rooms.
 */
export function isFlatStay(d: Draft, who: Pick<Member, 'isFlatOwner'> = labMember()) {
  if (!who.isFlatOwner) return false;
  return d.type === 'flat' || (d.type === 'stay' && !!d.flat && d.mode !== 'day');
}

export const ROOM_WORD: Record<RoomKey, string> = { nac: 'Non AC', ac: 'AC' };
export const FLOOR_WORD: Record<FloorKey, string> = { n: 'Any floor', SC: 'Ground floor' };

// ── Stays around an Utsav (G2-fix1; backend utsavBooking.helper.js + roomBooking.helper.js) ──
/** One side of a stay: the nights a person is housed. A split stay has up to two. */
export type StaySide = { start: DayKey; end: DayKey; nights: number; boundary: boolean };
export type StayPlan = {
  sides: StaySide[];
  /** The Utsav the person attends inside the stay: its nights are left out. */
  covered?: UtsavInfo;
  /** An Utsav the person is not booked on, with rooms landing inside it. The backend refuses. */
  refused?: UtsavInfo;
};

/** The Utsavs a person holds a live booking on: you from your bookings, a Mumukshu from the mock. */
function utsavsOf(d: Draft, p: Person): UtsavInfo[] {
  let ids: string[] = [];
  if (p.id === d.self.id) {
    ids = bookings.flatMap((b) =>
      b.type === 'utsav' && b.status !== 'cancelled' ? [b.utsavId] : []
    );
  } else if (d.mumukshus.some((x) => x.id === p.id)) ids = mumukshuUtsavIds(p.phone);
  return utsavs.filter((u) => ids.includes(u.id));
}

/**
 * Where one person sleeps between `start` and `end`. Booked on an Utsav that touches the stay:
 * the nights before it and the nights after it, never the Utsav's own (its package covers them).
 * Not booked on it: the whole stay, and a room that lands inside an Utsav is refused. A side is
 * "boundary" when it sits next to an Utsav: one night of it waits for review, more get a room.
 */
export function stayPlan(d: Draft, p: Person, start: DayKey, end: DayKey): StayPlan {
  const held = utsavsOf(d, p);
  const covered = held.find((u) => u.start <= end && u.end >= start);
  const side = (a: DayKey, b: DayKey, boundary: boolean): StaySide => ({
    start: a,
    end: b,
    nights: nightsOf(a, b),
    boundary,
  });
  const sides: StaySide[] = [];
  if (covered) {
    if (start < covered.start) sides.push(side(start, covered.start, true));
    if (end > covered.end) sides.push(side(covered.end, end, true));
  } else {
    sides.push(
      side(
        start,
        end,
        utsavs.some((u) => u.end === start || u.start === end)
      )
    );
  }
  const refused = utsavs.find(
    (u) => !held.includes(u) && sides.some((s) => u.start < s.end && u.end > s.start)
  );
  return { sides, covered, refused };
}

/** Whether this stay is priced as rooms with the Utsav split: a dated, overnight room stay. */
const splitsAroundUtsav = (d: Draft, owner: boolean) =>
  d.type === 'stay' && d.mode !== 'day' && !isFlatStay(d, { isFlatOwner: owner });
const ownerNow = () => useLab.getState().isFlatOwner;

/** The nights the stay books: the stay's nights less any Utsav nights. The most any one person has. */
export function stayNights(d: Draft, owner = ownerNow()): number {
  if (!isDay(d.start) || !isDay(d.end)) return 0;
  const whole = nightsOf(d.start, d.end);
  if (!splitsAroundUtsav(d, owner)) return whole;
  const start = d.start;
  const end = d.end;
  const per = attendees(d).map((p) =>
    stayPlan(d, p, start, end).sides.reduce((t, s) => t + s.nights, 0)
  );
  return per.length ? Math.max(...per) : whole;
}

/** The Utsavs the party attends inside the stay, with who: their nights are left out. */
export function stayCovered(d: Draft, owner = ownerNow()): { utsav: UtsavInfo; who: Person[] }[] {
  if (!splitsAroundUtsav(d, owner) || !isDay(d.start) || !isDay(d.end)) return [];
  const out: { utsav: UtsavInfo; who: Person[] }[] = [];
  for (const p of attendees(d)) {
    const u = stayPlan(d, p, d.start, d.end).covered;
    if (!u) continue;
    const g = out.find((x) => x.utsav.id === u.id);
    if (g) g.who.push(p);
    else out.push({ utsav: u, who: [p] });
  }
  return out;
}

/**
 * Why the backend would refuse this stay for the Utsav, in words with the fix, or null. Rooms
 * inside an Utsav a person is not booked on: ERR_ROOM_DURING_UTSAV for the whole request.
 * Dates wholly inside an Utsav they attend leave no night to book.
 */
export function utsavRefusal(d: Draft, owner = ownerNow()): string | null {
  if (!splitsAroundUtsav(d, owner) || !isDay(d.start) || !isDay(d.end)) return null;
  const people = attendees(d);
  for (let i = 0; i < people.length; i++) {
    const p = people[i];
    const plan = stayPlan(d, p, d.start, d.end);
    const you = p.id === d.self.id;
    const name = personLabel(d, p, i);
    if (plan.refused) {
      const u = plan.refused;
      const when = `${u.name} (${rangeShort(u.start, u.end)})`;
      return you
        ? `You are not booked on ${when}. Book it, or choose dates around it.`
        : `${name} is not booked on ${when}. Book them on it, or choose dates around it.`;
    }
    if (plan.covered && plan.sides.length === 0) {
      const u = plan.covered;
      return `${you ? 'These dates' : `${name}'s dates`} fall inside ${u.name} (${rangeShort(u.start, u.end)}), which the Utsav booking already covers. Choose dates around it.`;
    }
  }
  return null;
}

/**
 * Lines, credit, total and verdict for the draft, including add-ons. `member` defaults to the
 * lab member (with the ?status / ?owner switches). Guests pay for food; waitlisted seats are
 * never charged. Credit is per category and never goes below zero.
 */
export function quote(d: Draft, who: Member = labMember()): Quote {
  const guest = who.resStatus === 'GUEST';
  const lines: Line[] = [];
  const people = attendees(d);
  const { usedNights: used, roomsLeft } = useLab.getState();
  // S6-3: rooms left per room type and gender pool (`?rooms=`). Unset means no limit.
  const left: Record<string, number> = {};

  const stayLines = (
    section: BookingType,
    start: DayKey | undefined,
    end: DayKey | undefined,
    per: { p: Person; room: RoomKey; rate: (p: Person) => number }[],
    dayVisit: boolean,
    rooms = false
  ) => {
    // A bad or missing date makes no lines: no price is better than a wrong one.
    if (!isDay(start) || (!dayVisit && !isDay(end))) return;
    per.forEach(({ p, room, rate }, i) => {
      const name = personLabel(d, p, i);
      // G2-fix1: a room stay leaves out the nights of an Utsav the person attends.
      const plan = section === 'stay' && !dayVisit ? stayPlan(d, p, start, end as DayKey) : null;
      const sides: StaySide[] = plan
        ? plan.sides
        : [
            {
              start,
              end: dayVisit ? start : (end as DayKey),
              nights: dayVisit ? 0 : nightsOf(start, end),
              boundary: false,
            },
          ];
      const total = sides.reduce((t, s) => t + s.nights, 0);
      // The rolling window counts the person's nights across both sides.
      const over = total > 0 && used + total > ROLLING_WINDOW_NIGHTS;
      // The backend's verdict is per person, in booking order: a person over the rolling window
      // waits for approval and takes no room; otherwise the next free room of their type in their
      // gender's pool, or the waitlist with nothing charged (checkRoomAvailabilityForMumukshus).
      sides.forEach((side, k) => {
        const n = side.nights;
        // A day visit is one charge for the day (`rate` is the day rate then), not per night.
        const full = dayVisit ? rate(p) : rate(p) * n;
        // A single night beside an Utsav waits for review and takes no room.
        const lone = !over && side.boundary && n === 1;
        let noRoom = false;
        if (rooms && !over && !lone && roomsLeft && roomsLeft[room] !== undefined) {
          const pool = `${room}-${genderOf(d, p)}`;
          left[pool] = left[pool] ?? roomsLeft[room]!;
          if (left[pool] > 0) left[pool] -= 1;
          else noRoom = true;
        }
        const split = !!plan?.covered;
        const what = dayVisit
          ? `Day visit · ${p.needRoom === 'yes' ? `${ROOM_WORD[room]} room` : 'No room'}`
          : `${section === 'flat' ? 'Flat' : ROOM_WORD[room]} · ${split ? `${rangeShort(side.start, side.end)} · ` : ''}${plural(n, 'night', 'nights')}`;
        const held = over || noRoom || lone;
        lines.push({
          key: split ? `${section}-${p.id}-${k}` : `${section}-${p.id}`,
          section,
          label: `${name} · ${what}`,
          amount: held ? 0 : full,
          struck: held && full > 0 ? full : undefined,
          verdict: over ? 'awaiting' : noRoom || lone ? 'waitlist' : 'available',
          reason: over
            ? 'ROLLING_WINDOW_LIMIT'
            : lone
              ? 'UTSAV_BOUNDARY'
              : noRoom
                ? 'ROOM_UNAVAILABLE'
                : undefined,
          personId: p.id,
          span: split ? { start: side.start, end: side.end, nights: n } : undefined,
          covered: plan?.covered,
        });
      });
    });
  };

  // Main booking
  const inFlat = isFlatStay(d, who);
  if (d.type === 'stay' && !inFlat) {
    const dayVisit = d.mode === 'day';
    stayLines(
      'stay',
      d.start,
      dayVisit ? d.start : d.end,
      // Each person's own answer: S5b's room per person needs no change here.
      people.map((p) => ({
        p,
        room: p.room,
        rate: (x) => (dayVisit ? dayVisitRate(x) : stayRate(x.room)),
      })),
      dayVisit,
      // A day visit takes no room for the night, so it never meets the room limit.
      !dayVisit
    );
  }
  if (inFlat) {
    // S7: the owner stays free; everyone else pays the Non AC rate a night (backend flatBooking:
    // owners charge 0, others roomCharge(NAC) x nights). Stay credit pays first (bucket below).
    // Flat nights count toward the 9-night window like room nights (rollingWindow.helper.js).
    stayLines(
      'flat',
      d.start,
      d.end,
      people.map((p) => ({
        p,
        room: 'nac' as RoomKey,
        rate: (x) => (x.id === d.self.id ? 0 : PRICE.nightFlat),
      })),
      false
    );
  }
  if (d.type === 'food') {
    // S7: the Food tab keeps its meals in `food`; a v1 draft keeps them on each person.
    const pick = (p: Person) => (d.food ? mealChoiceOf(d.food, p.id) : p);
    foodLines(lines, d, people, d.start, d.end, pick, guest);
  }
  if (d.type === 'travel' && d.start) {
    // S8: one line a traveller, at no charge: staff set the fare later (docs 06; the backend
    // books travel AWAITING_CONFIRMATION with charge 0).
    people.forEach((p, i) => {
      const t = travelTripOf(d, p.id);
      lines.push({
        key: `travel-${p.id}`,
        section: 'travel',
        label: `${personLabel(d, p, i)} · ${t.pickup || 'Pickup'} to ${t.drop || 'Drop'}`,
        amount: PRICE.travel,
        verdict: 'available',
      });
    });
    // The return: one more line a traveller, at no charge too.
    const back = backTripOf(d);
    if (back) {
      people.forEach((p, i) => {
        lines.push({
          key: `travel-back-${p.id}`,
          section: 'travel',
          label: `${personLabel(d, p, i)} · Return · ${back.pickup || 'Pickup'} to ${back.drop || 'Drop'}`,
          amount: PRICE.travel,
          verdict: 'available',
        });
      });
    }
  }
  if (d.type === 'adhyayan') {
    const s = shibirs.find((x) => x.id === d.shibirId);
    if (s) {
      // S9: seats go one person at a time, in order; the rest wait at no charge
      // (adhyayanBooking.helper.js L161-172: a seat only while available_seats > 0).
      people.forEach((p, i) => {
        const seat = i < s.spotsLeft;
        lines.push({
          key: `adhyayan-${p.id}`,
          section: 'adhyayan',
          label: `${personLabel(d, p, i)} · ${s.title}`,
          amount: seat ? s.price : 0,
          struck: seat ? undefined : s.price,
          verdict: seat ? 'available' : 'waitlist',
          reason: seat ? undefined : s.spotsLeft === 0 ? 'FULL' : 'NO_SEAT',
          personId: p.id,
        });
      });
    }
  }
  if (d.type === 'utsav') {
    const u = utsavs.find((x) => x.id === d.utsavId);
    if (u) {
      // One line a package: a person on two pays both (owner, 16 Oct). A full Utsav, or a full
      // package, waits at no charge; the rest is paid.
      people.forEach((p, i) => {
        picked(u, utsavPickOf(d, p).pkgs).forEach((pkg) => {
          const wait = !!(u.full || pkg.full);
          lines.push({
            key: `utsav-${p.id}-${pkg.key}`,
            section: 'utsav',
            label: `${personLabel(d, p, i)} · ${u.name} · ${pkg.name}`,
            amount: wait ? 0 : pkg.amount,
            struck: wait ? pkg.amount : undefined,
            verdict: wait ? 'waitlist' : 'available',
            reason: wait ? 'FULL' : undefined,
            personId: p.id,
          });
        });
      });
    }
  }

  // Add-ons (self and the people in the booking; guests never get travel)
  const a = d.addons;
  if (a.stay) {
    stayLines(
      'stay',
      a.stay.start,
      a.stay.end,
      people.map((p) => ({ p, room: a.stay!.room, rate: () => stayRate(a.stay!.room) })),
      false
    );
  }
  if (a.food) {
    const eating = a.food.for ? people.filter((p) => a.food!.for!.includes(p.id)) : people;
    foodLines(
      lines,
      d,
      eating,
      a.food.start,
      a.food.end,
      (p) => mealChoiceOf(a.food!, p.id),
      guest
    );
  }
  if (a.adhyayan) {
    const s = shibirs.find((x) => x.id === a.adhyayan);
    if (s) {
      const full = s.spotsLeft === 0;
      people.forEach((p, i) =>
        lines.push({
          key: `addon-adhyayan-${p.id}`,
          section: 'adhyayan',
          label: `${personLabel(d, p, i)} · ${s.title}`,
          amount: full ? 0 : s.price,
          struck: full ? s.price : undefined,
          verdict: full ? 'waitlist' : 'available',
          reason: full ? 'FULL' : undefined,
        })
      );
    }
  }
  if (a.travel && d.audience !== 'guests' && !guest) {
    lines.push({
      key: 'addon-travel',
      section: 'travel',
      label: `${a.travel.pickup || 'Pickup'} to ${a.travel.drop || 'Drop'}`,
      amount: PRICE.travel,
      verdict: 'available',
    });
  }

  // Every amount is a finite number, whatever the draft holds.
  lines.forEach((l) => {
    if (!Number.isFinite(l.amount)) l.amount = 0;
    if (l.struck !== undefined && !Number.isFinite(l.struck)) l.struck = undefined;
  });
  const subtotal = lines.reduce((t, l) => t + l.amount, 0);

  // Credit: per category, only against what is charged now. Adhyayan has no credit.
  const bucket: Record<string, { key: keyof Credits; label: string } | undefined> = {
    stay: { key: 'stay', label: 'Stay' },
    flat: { key: 'stay', label: 'Stay' },
    food: { key: 'food', label: 'Food' },
    travel: { key: 'travel', label: 'Travel' },
    utsav: { key: 'utsav', label: 'Utsav' },
  };
  const spent: Record<string, number> = {};
  const creditLines: Quote['creditLines'] = [];
  const bySection: Record<string, number> = {};
  lines.forEach((l) => (bySection[l.section] = (bySection[l.section] ?? 0) + l.amount));
  Object.entries(bySection).forEach(([section, amount]) => {
    const b = bucket[section];
    if (!b || amount <= 0) return;
    const left = who.credits[b.key] - (spent[b.key] ?? 0);
    const use = Math.max(0, Math.min(left, amount));
    if (use > 0) {
      spent[b.key] = (spent[b.key] ?? 0) + use;
      creditLines.push({ label: `${b.label} credit`, amount: use });
    }
  });
  const credit = creditLines.reduce((t, c) => t + c.amount, 0);
  const total = Math.max(0, subtotal - credit);

  const chargeable = lines.filter((l) => l.amount > 0 || l.struck);
  const waited = chargeable.filter((l) => l.verdict !== 'available');
  const waitlisted = lines.length > 0 && lines.every((l) => l.verdict !== 'available');
  const partWaitlisted = waited.length > 0 && !waitlisted;
  const awaiting = lines.some((l) => l.verdict === 'awaiting');
  const verdict: Verdict = awaiting ? 'awaiting' : waited.length > 0 ? 'waitlist' : 'available';
  const payLabel = waitlisted
    ? 'Join waitlist'
    : total > 0
      ? partWaitlisted
        ? `Pay ${rupees(total)} now`
        : `Pay ${rupees(total)}`
      : 'Confirm booking';
  return {
    lines,
    creditLines,
    subtotal,
    credit,
    total,
    waitlisted,
    partWaitlisted,
    awaiting,
    verdict,
    payLabel,
  };
}

function foodLines(
  lines: Line[],
  d: Draft,
  people: Person[],
  start: DayKey | undefined,
  end: DayKey | undefined,
  pick: (p: Person) => Pick<Person, 'meals'>,
  guest: boolean
) {
  if (!isDay(start) || (end !== undefined && !isDay(end))) return;
  const days = mealDaysOf(start, end);
  people.forEach((p, i) => {
    const meals = pick(p).meals;
    const perDay = paysForMeals(d, p, guest)
      ? meals.reduce((t, m) => t + PRICE.guestMeal[m], 0)
      : 0;
    lines.push({
      key: `food-${p.id}`,
      section: 'food',
      label: `${personLabel(d, p, i)} · ${plural(meals.length, 'meal', 'meals')} · ${plural(days, 'day', 'days')}`,
      amount: perDay * days,
      verdict: 'available',
      personId: p.id,
    });
  });
}

/**
 * Guests (and a member whose status is GUEST) pay per meal; Mumukshus eat free. In the v2 mixed
 * party, each person by their own list: docs 03 §10, "Meals are charged only for a person with
 * guest status" (backend `isGuest`, foodBooking.helper.js).
 */
export function paysForMeals(d: Draft, p: Person, guest = labMember().resStatus === 'GUEST') {
  return d.party
    ? d.guests.some((g) => g.id === p.id) || (p.id === d.self.id && guest)
    : d.audience === 'guests' || guest;
}

/** One person's meals, spice and high tea: their own change, or the shared defaults. */
export function mealChoiceOf(f: FoodChoice, id: string): MealChoice {
  return f.per?.[id] ?? { meals: f.meals, spice: f.spice, highTea: f.highTea };
}

/** The gender pool a person's room comes from: their own answer, else the account's. */
export function genderOf(d: Draft, p: Person): '' | 'M' | 'F' {
  if (p.gender) return p.gender;
  if (p.id === d.self.id) return member.gender;
  return mumukshuGender(p.phone) ?? '';
}

// ── Validate: the first missing piece, in the real app's words ───────────────
const digits10 = (s: string) => s.replace(/\D/g, '').length === 10;

// ── The party: who is on the booking ─────────────────────────────────────────
export type PartyList = 'guests' | 'mumukshus';
export const GUEST_TYPES: Exclude<Person['guestType'], ''>[] = [
  'Driver',
  'VIP',
  'Friend',
  'Family',
];

/** True when someone else in the same list already has this 10-digit number. */
export const isRepeatNumber = (all: Person[], p: Person) =>
  digits10(p.phone) &&
  all.some((q) => q.id !== p.id && q.phone.replace(/\D/g, '') === p.phone.replace(/\D/g, ''));

const ONE_MISSING: Record<string, string> = {
  'phone number': 'Add a phone number',
  name: 'Add a name',
  gender: 'Choose a gender',
  'guest type': 'Choose a guest type',
};
const and = (xs: string[]) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

/**
 * What one guest or Mumukshu still needs, in a few words for their card ("Add a name"), or
 * null when they are complete. `all` is their list, for the repeated-number rule.
 */
export function personIssue(list: PartyList, p: Person, all: Person[]): string | null {
  if (list === 'mumukshus') {
    if (!digits10(p.phone)) return 'Add their phone number';
    if (lookupMumukshu(p.phone) === null) return 'No Mumukshu with this number';
    if (isRepeatNumber(all, p)) return 'Already on this booking';
    return null;
  }
  const missing = [
    !digits10(p.phone) && 'phone number',
    !p.name.trim() && 'name',
    !p.gender && 'gender',
    !p.guestType && 'guest type',
  ].filter((x): x is string => !!x);
  if (missing.length === 4) return 'Add their details';
  if (missing.length === 1) return ONE_MISSING[missing[0]];
  if (missing.length) return `Add ${and(missing)}`;
  if (isRepeatNumber(all, p)) return 'Number already on this booking';
  return null;
}

const listDone = (list: PartyList, all: Person[]) =>
  all.length > 0 && all.every((p) => !personIssue(list, p, all));

/** The party's short fix for the button (26 characters at most), or null when it is complete. */
export function partyFix(d: Draft): string | null {
  if (d.party) {
    // A mixed party: only the lists that have someone in them must be complete.
    if (d.guests.length && !listDone('guests', d.guests)) return "Add each guest's details";
    if (d.mumukshus.length && !listDone('mumukshus', d.mumukshus)) return 'Add Mumukshu details';
    return null;
  }
  if (d.audience === 'guests' && !listDone('guests', d.guests)) return "Add each guest's details";
  if (d.audience === 'mumukshus' && !listDone('mumukshus', d.mumukshus))
    return 'Add Mumukshu details';
  return null;
}

/** The "Fill in each …" note for the chosen audience, or null when everyone is complete. */
export function partyNote(d: Draft, withMeals = false): string | null {
  if (!partyFix(d)) return null;
  const who = d.party ? "person's" : d.audience === 'guests' ? "guest's" : "Mumukshu's";
  return withMeals
    ? `Fill in each ${who} details and meals to continue.`
    : `Fill in each ${who} details to continue.`;
}

const RC = 'Research Centre';
const isRail = (s: string) => /Airport|Terminus|LTT|CSMT|Central/.test(s);

/** One traveller's missing piece, or null. Same strings as the real app's travel rules. */
export function travelRule(
  p: Pick<Person, 'pickup' | 'drop' | 'luggage' | 'carType' | 'fullCount' | 'arrival' | 'where'>
) {
  if (!p.pickup || !p.drop) return 'Choose a pickup and a drop point.';
  if ((p.pickup === RC) === (p.drop === RC)) {
    return 'One end of the journey must be the Research Centre, and only one.';
  }
  if (p.luggage.length === 0) return 'Say what luggage is coming along.';
  if (p.carType === 'full' && !(Number(p.fullCount) > 0)) {
    return 'A full car needs the number of people travelling.';
  }
  const away = p.pickup === RC ? p.drop : p.pickup;
  if (isRail(away) && !p.arrival.trim()) return 'Add the train or flight arrival time.';
  if (away.startsWith('Other') && !p.where.trim()) {
    return 'Describe the other location in the comments.';
  }
  return null;
}

/** S8: one person's journey on the Travel tab: their own, or everyone's. With one traveller
 * there is no own journey: theirs is the shared one. */
export function travelTripOf(d: Draft, id: string): Trip {
  const t = d.travel ?? { shared: newTrip(d.start ?? '') };
  const own = attendees(d).length > 1 ? t.per?.[id] : undefined;
  return { ...(own ?? t.shared), date: d.start ?? '' };
}

/** The return journey, or null for one way: the member's own, or the way there reversed (a new
 * arrival time: it is a different train or flight). */
export function backTripOf(d: Draft): Trip | null {
  const b = d.travel?.back;
  if (!b) return null;
  const out = d.travel?.shared ?? newTrip(d.start ?? '');
  const t = b.trip ?? { ...out, pickup: out.drop, drop: out.pickup, arrival: '' };
  return { ...t, date: b.date };
}

/** The return's first missing piece, or null (also for one way). */
export function travelBackProblem(d: Draft): string | null {
  const b = d.travel?.back;
  if (!b) return null;
  if (!b.date) return 'Pick the day you return.';
  if (d.start && b.date < d.start) return 'The return must be on or after the day you go.';
  const rule = tripRule(backTripOf(d)!);
  return rule ? `Return journey: ${rule}` : null;
}

/**
 * S8: the Travel tab's first journey with a missing piece: everyone's journey first (if anyone
 * is on it), then each own journey in party order. `who` is "Everyone" for the shared journey
 * when more than one travel, the person for their own journey, or null for one traveller.
 */
export function travelProblem(
  d: Draft
): { who: string | null; id: string | null; rule: string } | null {
  const people = attendees(d);
  const multi = people.length > 1;
  const per = multi ? (d.travel?.per ?? {}) : {};
  const date = d.start ?? '';
  if (people.some((p) => !per[p.id])) {
    const rule = tripRule({ ...(d.travel?.shared ?? newTrip(date)), date });
    if (rule) return { who: multi ? 'Everyone' : null, id: null, rule };
  }
  for (const [i, p] of people.entries()) {
    const own = per[p.id];
    const rule = own ? tripRule({ ...own, date }) : null;
    if (rule) return { who: personLabel(d, p, i), id: p.id, rule };
  }
  return null;
}

/**
 * A rule for someone in a group: "For Kiran Patel, say what luggage is coming along." Owner,
 * 23 Oct: "You: Say what..." read as nonsense. One person: the rule alone.
 */
export const ruleFor = (who: string | null, rule: string) =>
  who
    ? `For ${who === 'Everyone' ? 'everyone' : who}, ${rule[0].toLowerCase()}${rule.slice(1)}`
    : rule;

export const CAR_NUMBER_NOTE = 'Enter the 10-character car number, like MH01AB1234.';

export type Hold = 'confirmed' | 'waitlist' | 'due';
/**
 * S9: what one person already holds on this shibir or Utsav. The backend refuses the whole
 * request when anyone on it has a live booking (adhyayanBooking.helper.js L68-78,
 * utsavBooking.helper.js L258-285). You: from your bookings and payments due. A Mumukshu: the
 * lookup's Utsavs. Guests hold nothing in the lab.
 */
export function holdOf(d: Draft, p: Person, type: 'adhyayan' | 'utsav', id: string): Hold | null {
  if (p.id === d.self.id) {
    const b = bookings.find(
      (x) =>
        ((x.type === 'adhyayan' && type === 'adhyayan' && x.shibirId === id) ||
          (x.type === 'utsav' && type === 'utsav' && x.utsavId === id)) &&
        (x.status === 'confirmed' || x.status === 'waitlist')
    );
    if (b) return b.status === 'waitlist' ? 'waitlist' : 'confirmed';
    if (type === 'adhyayan' && pendingPayments.some((x) => x.shibirId === id)) return 'due';
    return null;
  }
  if (type === 'utsav' && d.mumukshus.some((x) => x.id === p.id)) {
    return mumukshuUtsavIds(p.phone).includes(id) ? 'confirmed' : null;
  }
  return null;
}
const HOLD_WORD: Record<Hold, string> = {
  confirmed: 'a booking for',
  waitlist: 'a waitlist place on',
  due: 'a booking with a payment due for',
};
/** "You already have a booking for Diwali Utsav. Untick yourself to book the others." */
function heldNote(d: Draft, type: 'adhyayan' | 'utsav', id: string, name: string) {
  for (const [i, p] of attendees(d).entries()) {
    const h = holdOf(d, p, type, id);
    if (!h) continue;
    if (p.id === d.self.id) {
      return h === 'due'
        ? `You already have ${HOLD_WORD[h]} ${name}. Pay it from Pending payments, or untick yourself.`
        : `You already have ${HOLD_WORD[h]} ${name}. Untick yourself to book the others.`;
    }
    return `${personLabel(d, p, i)} already has ${HOLD_WORD[h]} ${name}. Untick them to book the others.`;
  }
  return null;
}

/**
 * S9: the first Utsav choice that is missing, and whose: "Everyone" for the shared choice when
 * more than one come, the person for their own, or null for one person.
 */
export function utsavProblem(
  d: Draft
): { who: string | null; id: string | null; rule: string } | null {
  const people = attendees(d);
  const multi = people.length > 1;
  const per = multi ? (d.utsav?.per ?? {}) : {};
  // G3-nits 4: several packages only where this Utsav lets them combine (admins decide per Utsav).
  const utsav = utsavs.find((x) => x.id === d.utsavId);
  const rule = (x: UtsavPick) =>
    !x.pkgs.length
      ? 'Choose a package.'
      : utsav && !combines(utsav, x.pkgs)
        ? 'This Utsav takes one package. Choose one.'
        : x.byCar === 'yes' && x.carNo.length !== 10
          ? CAR_NUMBER_NOTE
          : null;
  const shared = d.utsav?.shared ?? newUtsavPick();
  if (people.some((p) => !per[p.id])) {
    const r = rule(shared);
    if (r) return { who: multi ? 'Everyone' : null, id: null, rule: r };
  }
  for (const [i, p] of people.entries()) {
    const own = per[p.id];
    const r = own ? rule(own) : null;
    if (r) return { who: personLabel(d, p, i), id: p.id, rule: r };
  }
  return null;
}

/**
 * The first thing missing for this booking type, or null when Continue can go. `now` and `owner`
 * are the lab values the screen subscribes to (meals' 11 AM rule, My flat); unset reads the store.
 */
export function validate(
  type: BookingType,
  d: Draft,
  now: LabState['now'] = useLab.getState().now,
  owner: boolean = useLab.getState().isFlatOwner
): string | null {
  const people = attendees(d);
  switch (type) {
    case 'stay': {
      const flat = isFlatStay(d, { isFlatOwner: owner });
      const fix = stayDatesFix(d.mode === 'day', d.start, d.end, todayKey(now), !flat);
      if (fix) return fix;
      // The v2 tab lets the member untick themselves, so the party can be empty.
      if (d.party && people.length === 0) return "Choose who's coming.";
      return partyNote(d) ?? utsavRefusal(d, owner);
    }
    case 'flat': {
      const fix = stayDatesFix(false, d.start, d.end, todayKey(now), false);
      if (fix) return fix;
      return partyNote(d);
    }
    case 'food': {
      const fix = foodDatesFix(d.start, d.end, now);
      if (fix) return fix;
      if (d.party) {
        // S7: the Food tab. Meals are per person, from the shared choice or their own change.
        if (people.length === 0) return "Choose who's eating.";
        const choice = (p: Person) => (d.food ? mealChoiceOf(d.food, p.id) : p);
        const none = people.findIndex((p) => choice(p).meals.length === 0);
        if (none >= 0) {
          const p = people[none];
          const own = !!d.food?.per?.[p.id];
          return own && people.length > 1
            ? `Choose at least one meal for ${personLabel(d, p, none)}.`
            : 'Choose at least one meal to continue.';
        }
        return partyNote(d, true);
      }
      if (people.some((p) => p.meals.length === 0)) {
        return d.audience === 'self'
          ? 'Choose at least one meal to continue.'
          : "Fill in each guest's details and meals to continue.";
      }
      return partyNote(d, true);
    }
    case 'travel': {
      if (!d.start) return 'Pick the date you are travelling.';
      if (!isDay(d.start)) return 'That date looks wrong. Pick the day again.';
      if (d.start < todayKey(now)) return 'That day has passed. Pick a day from today on.';
      if (d.party) {
        // S8: the Travel tab. You, guests and Mumukshus (guest travel needs a backend change before ship).
        if (people.length === 0) return "Choose who's travelling.";
        const party = partyNote(d);
        if (party) return party;
        const bad = travelProblem(d);
        if (bad) return ruleFor(bad.who, bad.rule);
        return travelBackProblem(d);
      }
      if (d.audience === 'guests') return 'Travel is for you and Mumukshus only.';
      const party = partyNote(d);
      if (party) return party;
      if (d.audience === 'self') return travelRule(d.self);
      return people.every((p) => !travelRule(p))
        ? null
        : "Complete each traveller's journey to continue.";
    }
    case 'adhyayan': {
      if (!d.shibirId) return 'Choose a shibir to continue.';
      if (d.party) {
        // S9: the Adhyayan tab: you, Mumukshus and guests in one party.
        const s = shibirs.find((x) => x.id === d.shibirId);
        if (!s) return 'Choose a shibir to continue.';
        if (people.length === 0) return "Choose who's coming.";
        return partyNote(d) ?? heldNote(d, 'adhyayan', s.id, s.title);
      }
      return partyNote(d);
    }
    case 'utsav': {
      if (!d.utsavId) return 'Choose an Utsav to continue.';
      if (d.party) {
        // S9: the Utsav tab: a package (and a car number when by car) for everyone.
        const u = utsavs.find((x) => x.id === d.utsavId);
        if (!u) return 'Choose an Utsav to continue.';
        if (people.length === 0) return "Choose who's coming.";
        const held = partyNote(d) ?? heldNote(d, 'utsav', u.id, u.name);
        if (held) return held;
        const bad = utsavProblem(d);
        return bad ? ruleFor(bad.who, bad.rule) : null;
      }
      const party = partyNote(d);
      if (party) return party;
      if (people.some((p) => !p.pkg)) {
        return 'Choose a package and arrival for everyone attending.';
      }
      if (people.some((p) => p.byCar === 'yes' && p.carNo.length !== 10)) return CAR_NUMBER_NOTE;
      return null;
    }
  }
}
