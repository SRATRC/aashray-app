// v4 mock data. Fake people, fake numbers.
import { create } from 'zustand';

import type { IcoName } from './kit';

import { quotes } from '@/src/constants';

export const KNOWN_PHONE = '9876543210'; // has an account; any other number → "no account"
export const GOOD_PASSWORD = 'aashray'; // anything else → wrong-password state

export const member = {
  first: 'Aarav',
  full: 'Aarav Shah',
  initials: 'AS',
  cardno: '1234567890',
  phone: '98765 43210',
  emailMasked: 'a••••@example.com',
  email: 'aarav.shah@example.com',
  resStatus: 'MUMUKSHU' as ResStatus,
  /** The card's gender: which room pool the member's own room comes from (S6-3). */
  gender: 'M' as 'M' | 'F',
  isFlatOwner: true,
  credits: { stay: 500, travel: 0, food: 0, utsav: 0 } as Credits,
};

export type ResStatus = 'MUMUKSHU' | 'GUEST';
export type Credits = { stay: number; travel: number; food: number; utsav: number };

/** Lab clock: "today" for every mock (Home says 17 Oct is "in 5 days"). Months are 1-based. */
export const LAB_NOW = { y: 2026, m: 10, d: 12, h: 10, min: 0 };

/**
 * Lab switches the screens read. Set from URL params with `applyLabParams`; a param that is
 * absent leaves the value alone, so it survives navigating between screens.
 *  ?owner=0 hides Flat · ?status=guest makes the member a guest · ?now=YYYY-MM-DD[THH:MM] moves the
 *  clock (a date alone is midnight; an impossible date is ignored) · ?used=<n> nights already booked in the last 30 days · ?payfail=1 makes mock pay fail ·
 *  ?credit=<n> sets the stay credit in rupees (?credit=0 shows prices before credit) ·
 *  ?family=1 shows the people booked with before (the backend has no such list yet, so the
 *  default is off: Who's coming is you plus the people added on this booking) ·
 *  ?rooms=ac:1,nac:2 sets the rooms left of each type for each gender (the backend books rooms
 *  per gender), so the last people of a type go on the waitlist; ?rooms=mixed is ac:1 (in the
 *  worked booking, you get the AC room and Kiran waits), ?rooms=none is ac:0,nac:0 and
 *  ?rooms=all (the default) has no limit.
 */
export type LabState = {
  isFlatOwner: boolean;
  resStatus: ResStatus;
  now: { y: number; m: number; d: number; h: number; min: number };
  usedNights: number;
  payFail: boolean;
  stayCredit: number;
  family: boolean;
  /** Rooms left per room type ('ac' | 'nac') and gender. null: no limit. */
  roomsLeft: Partial<Record<'ac' | 'nac', number>> | null;
};
export const useLab = create<LabState>(() => ({
  isFlatOwner: member.isFlatOwner,
  resStatus: member.resStatus,
  now: LAB_NOW,
  usedNights: 0,
  payFail: false,
  stayCredit: member.credits.stay,
  family: false,
  roomsLeft: null,
}));

/** `?rooms=` → rooms left, or undefined when the value makes no sense (it is then ignored). */
function parseRooms(v: string): LabState['roomsLeft'] | undefined {
  if (v === 'all') return null;
  if (v === 'mixed') return { ac: 1 };
  if (v === 'none') return { ac: 0, nac: 0 };
  const out: Partial<Record<'ac' | 'nac', number>> = {};
  for (const part of v.split(',')) {
    const m = part.trim().match(/^(ac|nac):(\d{1,3})$/);
    if (!m) return undefined;
    out[m[1] as 'ac' | 'nac'] = Number(m[2]);
  }
  return Object.keys(out).length ? out : undefined;
}

export function applyLabParams(p: Record<string, string | string[] | undefined>) {
  const one = (k: string) => (Array.isArray(p[k]) ? p[k]![0] : (p[k] as string | undefined));
  const next: Partial<LabState> = {};
  if (one('owner') !== undefined) next.isFlatOwner = one('owner') !== '0';
  if (one('status') !== undefined)
    next.resStatus = one('status') === 'guest' ? 'GUEST' : 'MUMUKSHU';
  if (one('used') !== undefined) next.usedNights = Number(one('used')) || 0;
  if (one('payfail') !== undefined) next.payFail = one('payfail') === '1';
  if (one('credit') !== undefined) next.stayCredit = Math.max(0, Number(one('credit')) || 0);
  if (one('family') !== undefined) next.family = one('family') === '1';
  const rooms = one('rooms') !== undefined ? parseRooms(one('rooms')!) : undefined;
  if (rooms !== undefined) next.roomsLeft = rooms;
  // A date alone is midnight. A month 13, a day that does not exist or a time past 23:59 is
  // ignored: the clock stays where it was.
  const now = one('now')?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/);
  if (now) {
    const [y, m, d, h, min] = [+now[1], +now[2], +now[3], +(now[4] ?? 0), +(now[5] ?? 0)];
    const real = m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (real && h <= 23 && min <= 59) next.now = { y, m, d, h, min };
  }
  if (Object.keys(next).length) useLab.setState(next);
}

export const isGuestMember = () => useLab.getState().resStatus === 'GUEST';

/** Lab only: the signed-in member's name, so the card tab matches a new sign-up. */
export const useSession = create<{ name?: string }>(() => ({}));

export type Upcoming = {
  id: string;
  /** S10a: the booking its card opens (Bookings tab detail). */
  booking: string;
  kind: 'Stay' | 'Utsav' | 'Adhyayan';
  icon: IcoName;
  when: string; // eyebrow
  hero: string; // the one big line
  line: string;
  status: 'Confirmed' | 'Waitlist' | 'Pay to confirm';
  extras: { icon: IcoName; text: string }[];
  /** The food booking behind the Meals chip, for Home's one-tap switch (`?meals=0`). */
  mealsBooking?: string;
};

export const upcoming: Upcoming[] = [
  {
    id: 'S-1042',
    booking: 'S-1042',
    kind: 'Stay',
    icon: 'bed-outline',
    when: 'Next stay · in 5 days',
    hero: '17–20 Oct',
    line: '3 nights · Non AC',
    status: 'Pay to confirm',
    mealsBooking: 'P-3303',
    extras: [
      { icon: 'restaurant-outline', text: 'Meals · 9' },
      { icon: 'bus-outline', text: 'Bus from Mumbai' },
    ],
  },
  {
    id: 'U-311',
    booking: 'UB-311',
    kind: 'Utsav',
    icon: 'flower-outline',
    when: 'Utsav · in 19 days',
    hero: '31 Oct–2 Nov',
    line: 'Diwali Utsav · 2 people',
    status: 'Confirmed',
    extras: [{ icon: 'people-outline', text: 'You + 1 guest' }],
  },
];

/** Home's money owed. S11: `id` is the Pending payments row its Pay opens ticked. */
export const pending = { id: 'S-1042', amount: '₹2,100', for: 'your stay on 17 Oct' };

type Thought = { quote: string; author: string };

/** One thought per day, so "Today's thought" stays put all day. `pick` forces one (lab). */
export function todaysThought(pick?: number): Thought {
  const all = quotes as Thought[];
  if (pick !== undefined && pick >= 0) return all[pick % all.length];
  const now = new Date();
  const day = Math.floor(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(now.getFullYear(), 0, 0)) /
      86400000
  );
  return all[day % all.length];
}

/** The longest quote, for checking the card at its tallest. */
export const LONGEST_QUOTE = (quotes as Thought[]).reduce(
  (best, q, i, all) => (q.quote.length > all[best].quote.length ? i : best),
  0
);

export type BookingType = 'stay' | 'flat' | 'food' | 'travel' | 'adhyayan' | 'utsav';

/** The real app's order. Flat shows for flat owners only (see `visibleTiles`). */
export const bookTiles: {
  key: BookingType;
  icon: IcoName;
  title: string;
  hint: string;
  ownerOnly?: boolean;
}[] = [
  { key: 'adhyayan', icon: 'book-outline', title: 'Raj Adhyayan', hint: 'Join a study programme' },
  { key: 'stay', icon: 'bed-outline', title: 'Raj Sharan', hint: 'A room for your dates' },
  {
    key: 'food',
    icon: 'restaurant-outline',
    title: 'Raj Prasad',
    hint: 'Meals at the Research Centre',
  },
  { key: 'travel', icon: 'bus-outline', title: 'Raj Pravas', hint: 'Pickup and drop' },
  {
    key: 'utsav',
    icon: 'flower-outline',
    title: 'Raj Utsav',
    hint: 'Book a place at the next Utsav',
  },
  {
    key: 'flat',
    icon: 'home-outline',
    title: 'Flat',
    hint: 'Your flat for guests',
    ownerOnly: true,
  },
];

/** Flat for flat owners only; no Raj Pravas for GUEST status (MAP §D). */
export const visibleTiles = (isFlatOwner: boolean, resStatus: ResStatus = 'MUMUKSHU') =>
  bookTiles.filter(
    (t) => (!t.ownerOnly || isFlatOwner) && !(t.key === 'travel' && resStatus === 'GUEST')
  );

export const centreLinks: { key: string; icon: IcoName; label: string }[] = [
  { key: 'wifi', icon: 'wifi-outline', label: 'WiFi' },
  { key: 'menu', icon: 'restaurant-outline', label: 'Menu' },
  { key: 'maintenance', icon: 'construct-outline', label: 'Maintenance' },
  { key: 'payments', icon: 'card-outline', label: 'Payments' },
  { key: 'contact', icon: 'call-outline', label: 'Contact' },
  { key: 'support', icon: 'chatbubble-ellipses-outline', label: 'Support' },
];

// The icon says where the link opens, in that platform's own colour. The real app's logo
// images are 84px, too small to stay sharp at this size. Websites have no brand colour.
const INSTAGRAM = '#E1306C';
export const socials: { key: string; icon: IcoName; label: string; color?: string }[] = [
  { key: 'satshrut', icon: 'globe-outline', label: 'Satshrut' },
  { key: 'smilestones', icon: 'globe-outline', label: 'Smilestones' },
  { key: 'yt', icon: 'logo-youtube', label: 'YouTube', color: '#FF0000' },
  { key: 'vvinsta', icon: 'logo-instagram', label: 'VV Insta', color: INSTAGRAM },
  { key: 'rcglobal', icon: 'logo-instagram', label: 'RC Global', color: INSTAGRAM },
  { key: 'linkedin', icon: 'logo-linkedin', label: 'LinkedIn', color: '#0A66C2' },
  { key: 'sparsh', icon: 'logo-instagram', label: 'Sparsh', color: INSTAGRAM },
];

/** "9876543210" → "98765 43210" */
export function groupPhone(digits: string) {
  return digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
}

// ── Dates ────────────────────────────────────────────────────────────────────
/** "2026-10-17": ISO day keys, no time zones. */
export type DayKey = string;
const p2 = (n: number) => String(n).padStart(2, '0');
export const dayKey = (y: number, m: number, d: number): DayKey => `${y}-${p2(m)}-${p2(d)}`;
const utc = (k: DayKey) => {
  const [y, m, d] = k.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
export function addDays(k: DayKey, n: number): DayKey {
  const t = new Date(utc(k) + n * 86400000);
  return dayKey(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
export const daysBetween = (a: DayKey, b: DayKey) => Math.round((utc(b) - utc(a)) / 86400000);
export const todayKey = (now = useLab.getState().now): DayKey => dayKey(now.y, now.m, now.d);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (k: DayKey) => MONTHS[Number(k.slice(5, 7)) - 1];
/** "17 Oct", or "20 Oct 2027" when the day is not in the lab's current year. */
export const dayShort = (k: DayKey) =>
  `${Number(k.slice(8))} ${monthName(k)}${
    Number(k.slice(0, 4)) === useLab.getState().now.y ? '' : ` ${k.slice(0, 4)}`
  }`;
/** "17–20 Oct", or "31 Oct–2 Nov" across months */
export function rangeShort(a: DayKey, b: DayKey) {
  if (a === b) return dayShort(a);
  return a.slice(5, 7) === b.slice(5, 7)
    ? `${Number(a.slice(8))}–${dayShort(b)}`
    : `${dayShort(a)}–${dayShort(b)}`;
}
const d = (day: number, month = 10) => dayKey(2026, month, day);

// ── Catalogue: Adhyayans, Utsavs ─────────────────────────────────────────────
export type Shibir = {
  id: string;
  title: string;
  start: DayKey;
  end: DayKey;
  karta: string; // Swadhyay Karta
  location: string;
  price: number;
  spotsLeft: number; // 0 = full
  away?: boolean; // held away from the Research Centre
};
export const shibirs: Shibir[] = [
  {
    id: 'A-201',
    title: 'Atma Siddhi Shastra',
    start: d(24),
    end: d(26),
    karta: 'Br. Rajesh Mehta',
    location: 'Research Centre',
    price: 1500,
    spotsLeft: 42,
  },
  {
    id: 'A-202',
    title: 'Purushartha Siddhi',
    start: d(30),
    end: d(31),
    karta: 'Br. Nilesh Doshi',
    location: 'Research Centre',
    price: 1200,
    spotsLeft: 0,
  },
  {
    id: 'A-203',
    title: 'Bhakti Margadarshan',
    start: d(14, 11),
    end: d(16, 11),
    karta: 'Br. Hitesh Shah',
    location: 'Research Centre',
    price: 1800,
    spotsLeft: 7,
  },
  {
    id: 'A-204',
    title: 'Vachanamrut Study Camp',
    start: d(21, 11),
    end: d(23, 11),
    karta: 'Br. Mitesh Parekh',
    location: 'Pune',
    price: 900,
    spotsLeft: 30,
    away: true,
  },
  {
    id: 'A-205',
    title: 'Dhyan and Svadhyay',
    start: d(12, 12),
    end: d(14, 12),
    karta: 'Br. Rajesh Mehta',
    location: 'Research Centre',
    price: 1600,
    spotsLeft: 55,
  },
  // S9: a full shibir you are not on (the waitlist path), and one with few seats left.
  {
    id: 'A-206',
    title: 'Moksha Mala Swadhyay',
    start: d(5, 12),
    end: d(6, 12),
    karta: 'Br. Kalpesh Shah',
    location: 'Research Centre',
    price: 1000,
    spotsLeft: 0,
  },
  {
    id: 'A-207',
    title: 'Samadhi Shatak Shibir',
    start: d(19, 12),
    end: d(20, 12),
    karta: 'Br. Nilesh Doshi',
    location: 'Research Centre',
    price: 1200,
    spotsLeft: 3,
  },
];

export type UtsavPackage = {
  key: string;
  name: string;
  amount: number;
  /** The package's own days, when they are not the whole Utsav (utsav_packages_db has them). */
  start?: DayKey;
  end?: DayKey;
  /** Lab only: no room comes with it. The backend has this only in the package name. */
  noStay?: boolean;
  /** Lab only: this package has no seats left. The backend counts seats per Utsav. */
  full?: boolean;
};
export type UtsavInfo = {
  id: string;
  name: string;
  start: DayKey;
  end: DayKey;
  location: string;
  full?: boolean;
  away?: boolean;
  packages: UtsavPackage[];
  /**
   * The admin's setting for this Utsav: the sets of package keys one person may book together.
   * Unset: one package a person (the backend today). Needs a backend + staff panel change.
   */
  combos?: string[][];
};
export const utsavs: UtsavInfo[] = [
  {
    id: 'U-311',
    name: 'Diwali Utsav',
    start: d(31),
    end: d(2, 11),
    location: 'Research Centre',
    packages: [
      { key: 'day', name: 'Day', amount: 800 },
      { key: 'stay', name: 'Stay', amount: 2200 },
      { key: 'full', name: 'Full', amount: 3200 },
    ],
  },
  {
    id: 'U-312',
    name: 'Guru Purnima Utsav',
    start: d(5, 11),
    end: d(6, 11),
    location: 'Research Centre',
    full: true,
    packages: [
      { key: 'day', name: 'Day', amount: 700 },
      { key: 'full', name: 'Full', amount: 2400 },
    ],
  },
  {
    id: 'U-313',
    name: 'Satsang Utsav',
    start: d(28, 11),
    end: d(29, 11),
    location: 'Ahmedabad',
    away: true,
    packages: [{ key: 'full', name: 'Full', amount: 1000 }],
  },
  // S9: an open Utsav at the Research Centre that no one in the lab holds (the pay path).
  {
    id: 'U-314',
    name: 'Shrimad Jayanti Utsav',
    start: d(23, 11),
    end: d(25, 11),
    location: 'Research Centre',
    packages: [
      { key: 'day', name: 'Day', amount: 600 },
      { key: 'stay', name: 'Stay', amount: 1800 },
      { key: 'full', name: 'Full', amount: 2600 },
    ],
  },
  // Owner, 16 Oct: Paryushan as ONE Utsav with its four real packages (prod split it into two
  // Utsavs, 24 and 25, so that First 4 Days and Last Day could both be booked). The real 2026
  // days, one year on. The admin lets First 4 Days and Last Day go together; All 8 Days and
  // Last 4 Days already include the last day.
  {
    id: 'U-315',
    name: 'Paryushan Mahaparva',
    start: dayKey(2027, 9, 8),
    end: dayKey(2027, 9, 15),
    location: 'Research Centre',
    packages: [
      {
        key: 'all8',
        name: 'All 8 Days',
        amount: 12000,
        start: dayKey(2027, 9, 8),
        end: dayKey(2027, 9, 15),
      },
      {
        key: 'first4',
        name: 'First 4 Days',
        amount: 7000,
        start: dayKey(2027, 9, 8),
        end: dayKey(2027, 9, 11),
      },
      {
        key: 'last4',
        name: 'Last 4 Days',
        amount: 7000,
        start: dayKey(2027, 9, 12),
        end: dayKey(2027, 9, 15),
      },
      {
        key: 'lastday',
        name: 'Last Day (No Stay)',
        amount: 1000,
        start: dayKey(2027, 9, 15),
        end: dayKey(2027, 9, 15),
        noStay: true,
      },
    ],
    combos: [['first4', 'lastday']],
  },
];

/** S9: the real app's seva preferences (UtsavAttendeeFields). Optional. */
export const SEVA = [
  'Admin',
  'Logistics',
  'Kitchen',
  'Vitraag Vigyaan Bhavan',
  'Samadhi Sthal',
  'Unable to Volunteer',
];

// ── Raj Pravas: the real app's lists (src/constants/dropdowns.js) ────────────
export const RC = 'Research Centre';
export const OTHER_POINT = 'Other (enter location in comments)';
/** Pickup and drop points on a normal day. */
export const TRAVEL_POINTS = [
  RC,
  'Dadar (Swaminarayan Temple)',
  'Amar Mahal',
  'Airoli',
  'Vile Parle (Sahara Star)',
  'Airport Terminal 1',
  'Airport Terminal 2',
  'Railway Station (Bandra Terminus)',
  'Railway Station (LTT - Kurla Terminus)',
  'Railway Station (CSMT)',
  'Railway Station (Mumbai Central)',
  'Navi Mumbai Airport',
  OTHER_POINT,
];
/** Pickup and drop points on a day inside an Utsav at the Research Centre. */
export const UTSAV_POINTS = [
  RC,
  'Dadar (Pritam Da Dhaba)',
  'Amar Mahal',
  'Borivali (Indraprasth Shopping Centre)',
  'Mulund (Sarvoday Nagar)',
  'Vile Parle (Sahara Star)',
  'Airport Terminal 1',
  'Airport Terminal 2',
  'Railway Station (Bandra Terminus)',
  'Railway Station (Kurla Terminus)',
  'Railway Station (CSMT)',
  'Railway Station (Mumbai Central)',
  OTHER_POINT,
];
/** The Utsav at the Research Centre on this day (both ends count), if any. */
export const utsavOn = (k: DayKey) =>
  utsavs.find((u) => u.location === RC && u.start <= k && k <= u.end) ?? null;
export const travelPoints = (k?: DayKey) => (k && utsavOn(k) ? UTSAV_POINTS : TRAVEL_POINTS);
/** Luggage: sent as the values, joined with ", ". */
export const LUGGAGE: { key: string; text: string }[] = [
  { key: '1 Cabin Bag', text: '1 Cabin Bag' },
  { key: '2 Cabin Bags', text: '2 Cabin Bags' },
  { key: '1 Suitcase', text: '1 Suitcase' },
  { key: '2 Suitcases', text: '2 Suitcases' },
  { key: 'NONE', text: 'None' },
];

// ── Raj Sharan availability ──────────────────────────────────────────────────
/** Nights with no room left (the backend decides in the real app). Fri 23 and Sat 24 Oct. */
export const fullNights: DayKey[] = [d(23), d(24)];
export const isFullNight = (k: DayKey) => fullNights.includes(k);

// ── Mock bookings (Bookings tab) ─────────────────────────────────────────────
/** Pill: confirmed, waitlist, awaiting (rolling window), pending, cancelled, checked out. */
export type BStatus =
  'confirmed' | 'waitlist' | 'awaiting' | 'pending' | 'cancelled' | 'checkedout';
export type Pay = 'paid' | 'unpaid' | 'office' | 'none'; // office = cash pending: no deadline, pay online or at the office
export type BBase = {
  id: string;
  status: BStatus;
  pay: Pay;
  amount: number;
  bookedFor: string;
  bookedOn: DayKey;
  /** When it was booked in this session, on the lab clock (the 24 hours to pay count from it). */
  bookedAt?: LabState['now'];
  /** S10b: set when the member cancels a paid stay: the rupees that went to their credit. */
  credited?: number;
};
export type StayBooking = BBase & {
  type: 'stay' | 'flat';
  start: DayKey;
  end: DayKey;
  roomType: 'Non AC' | 'AC' | 'Day visit' | 'Flat';
  groundFloor: boolean;
  roomNo?: string; // shown only when paid and within 24h of check-in (see `showsRoomNumber`)
  holdReason?: string;
};
export type FoodDay = {
  date: DayKey;
  meals: string[];
  spice: string;
  highTea: string;
  person: string;
  /** S10b: meals the member cancelled (moved out of `meals`). */
  cancelled?: string[];
};
export type FoodBooking = BBase & { type: 'food'; days: FoodDay[] };
export type TravelBooking = BBase & {
  type: 'travel';
  date: DayKey;
  pickup: string;
  drop: string;
  luggage: string;
  arrival?: string;
  comments?: string;
  adminComments?: string;
  bus?: { name: string; departure: string; coordinator: string; phone: string };
};
export type AdhyayanBooking = BBase & { type: 'adhyayan'; shibirId: string };
export type UtsavBooking = BBase & { type: 'utsav'; utsavId: string; pkg: string };
export type MockBooking =
  StayBooking | FoodBooking | TravelBooking | AdhyayanBooking | UtsavBooking;

const me = member.full;
const B = { bookedFor: me, bookedOn: d(11) };
export const bookings: MockBooking[] = [
  // Raj Sharan (stays and flats)
  {
    ...B,
    id: 'S-1042',
    type: 'stay',
    status: 'pending',
    pay: 'unpaid',
    amount: 2100,
    start: d(17),
    end: d(20),
    roomType: 'Non AC',
    groundFloor: false,
    roomNo: 'C-118', // assigned, but hidden until paid and within 24h (S10a failure path)
  },
  {
    ...B,
    id: 'S-1043',
    type: 'stay',
    status: 'pending',
    pay: 'unpaid',
    amount: 3300,
    bookedFor: 'Kiran Patel', // you booked and pay; the Payments row S-1043 is this one
    start: d(17),
    end: d(20),
    roomType: 'AC',
    groundFloor: false,
    roomNo: 'B-207',
  },
  {
    ...B,
    id: 'S-1051',
    type: 'stay',
    status: 'confirmed',
    pay: 'paid',
    amount: 1100,
    bookedOn: d(10),
    start: d(13),
    end: d(14),
    roomType: 'AC',
    groundFloor: false,
    roomNo: 'B-204',
  },
  {
    ...B,
    id: 'S-1033',
    type: 'stay',
    status: 'confirmed',
    pay: 'paid',
    amount: 3300,
    bookedOn: d(5),
    start: d(26),
    end: d(29),
    roomType: 'AC',
    groundFloor: true,
  },
  {
    ...B,
    id: 'F-0207',
    type: 'flat',
    status: 'confirmed',
    pay: 'paid',
    amount: 1400,
    bookedFor: 'Meera Joshi',
    bookedOn: d(8),
    start: d(21),
    end: d(23),
    roomType: 'Flat',
    groundFloor: false,
    roomNo: 'Flat 12', // a flat number shows with no 24h delay
  },
  {
    ...B,
    id: 'S-1060',
    type: 'stay',
    status: 'awaiting',
    pay: 'none',
    amount: 0,
    bookedOn: d(12),
    start: d(2, 11),
    end: d(12, 11),
    roomType: 'Non AC',
    groundFloor: false,
    holdReason: 'More than 9 nights in 30 days. A coordinator will review it.',
  },
  {
    ...B,
    id: 'S-1019',
    type: 'stay',
    status: 'cancelled',
    pay: 'none',
    amount: 0,
    bookedOn: d(1),
    start: d(8),
    end: d(10),
    roomType: 'Non AC',
    groundFloor: false,
  },
  {
    ...B,
    id: 'S-0988',
    type: 'stay',
    status: 'checkedout',
    pay: 'paid',
    amount: 2100,
    bookedOn: d(20, 9),
    start: d(1),
    end: d(4),
    roomType: 'Non AC',
    groundFloor: false,
    roomNo: 'A-112',
  },
  // Raj Prasad (food)
  {
    ...B,
    id: 'P-3301',
    type: 'food',
    status: 'confirmed',
    pay: 'none',
    amount: 0,
    days: [
      {
        date: d(13),
        meals: ['Breakfast', 'Lunch', 'Dinner'],
        spice: 'Regular',
        highTea: 'None',
        person: me,
      },
      { date: d(14), meals: ['Lunch', 'Dinner'], spice: 'Non Spicy', highTea: 'Tea', person: me },
      { date: d(15), meals: ['Breakfast', 'Lunch'], spice: 'Regular', highTea: 'None', person: me },
    ],
  },
  {
    ...B,
    id: 'P-3303',
    type: 'food',
    status: 'confirmed',
    pay: 'none',
    amount: 0,
    days: [
      {
        date: d(17),
        meals: ['Breakfast', 'Lunch', 'Dinner'],
        spice: 'Regular',
        highTea: 'None',
        person: me,
      },
      {
        date: d(18),
        meals: ['Breakfast', 'Lunch', 'Dinner'],
        spice: 'Regular',
        highTea: 'None',
        person: me,
      },
      {
        date: d(19),
        meals: ['Breakfast', 'Lunch', 'Dinner'],
        spice: 'Regular',
        highTea: 'None',
        person: me,
      },
    ],
  },
  {
    ...B,
    // Meals you booked for a guest: the Food tab shows them under their own chip.
    id: 'P-3304',
    type: 'food',
    status: 'confirmed',
    pay: 'none',
    amount: 0,
    bookedFor: 'Kiran Patel',
    bookedOn: d(10),
    days: [
      {
        date: d(14),
        meals: ['Lunch', 'Dinner'],
        spice: 'Regular',
        highTea: 'None',
        person: 'Kiran Patel',
      },
      {
        date: d(15),
        meals: ['Breakfast', 'Lunch'],
        spice: 'Regular',
        highTea: 'None',
        person: 'Kiran Patel',
      },
    ],
  },
  {
    ...B,
    id: 'P-3302',
    type: 'food',
    status: 'confirmed',
    pay: 'none',
    amount: 0,
    bookedOn: d(10),
    // Today's meals: the 8 PM cutoff passed yesterday, so these cannot be cancelled.
    days: [
      { date: d(12), meals: ['Lunch', 'Dinner'], spice: 'Regular', highTea: 'Coffee', person: me },
    ],
  },
  {
    ...B,
    id: 'P-3290',
    type: 'food',
    status: 'checkedout',
    pay: 'none',
    amount: 0,
    bookedOn: d(30, 9),
    days: [
      {
        date: d(2),
        meals: ['Breakfast', 'Lunch', 'Dinner'],
        spice: 'Regular',
        highTea: 'None',
        person: me,
      },
    ],
  },
  // Raj Pravas (travel)
  {
    ...B,
    id: 'T-5101',
    type: 'travel',
    status: 'awaiting', // a new journey: awaiting confirmation, fare set later
    pay: 'none',
    amount: 0,
    date: d(17),
    pickup: 'Dadar (Swaminarayan Temple)', // Home's spotlight says "Bus from Mumbai"
    drop: 'Research Centre',
    luggage: '1 Suitcase',
  },
  {
    ...B,
    id: 'T-5102',
    type: 'travel',
    status: 'confirmed',
    pay: 'none',
    amount: 0,
    bookedOn: d(9),
    date: d(20),
    pickup: 'Research Centre',
    drop: 'Dadar (Swaminarayan Temple)',
    luggage: '2 Cabin Bags',
    adminComments: 'Seat on the 7 AM bus.',
    bus: {
      name: 'Mumbai morning bus',
      departure: '7:00 AM',
      coordinator: 'Kiran Patel',
      phone: '91234 56780',
    },
  },
  {
    ...B,
    id: 'T-5088',
    type: 'travel',
    status: 'checkedout',
    pay: 'none',
    amount: 0,
    bookedOn: d(25, 9),
    date: d(4),
    pickup: 'Bandra Terminus',
    drop: 'Research Centre',
    luggage: '1 Cabin Bag',
    arrival: '9:10 AM',
  },
  // Raj Adhyayan
  {
    ...B,
    id: 'AD-901',
    type: 'adhyayan',
    status: 'confirmed',
    pay: 'paid',
    amount: 1500,
    bookedOn: d(6),
    shibirId: 'A-201',
  },
  {
    ...B,
    id: 'AD-902',
    type: 'adhyayan',
    status: 'waitlist',
    pay: 'none',
    amount: 0,
    bookedOn: d(9),
    shibirId: 'A-202',
  },
  {
    ...B,
    id: 'AD-870',
    type: 'adhyayan',
    status: 'checkedout',
    pay: 'paid',
    amount: 1400,
    bookedOn: d(1, 9),
    shibirId: 'A-100',
  },
  // Raj Utsav
  {
    ...B,
    id: 'UB-311',
    type: 'utsav',
    status: 'confirmed',
    pay: 'paid',
    amount: 2200,
    bookedOn: d(5),
    utsavId: 'U-311',
    pkg: 'Stay',
  },
  {
    ...B,
    id: 'UB-312',
    type: 'utsav',
    status: 'confirmed',
    pay: 'paid',
    amount: 800,
    bookedFor: 'Asha Rao', // the guest on Home's "You + 1 guest"
    bookedOn: d(5),
    utsavId: 'U-311',
    pkg: 'Day',
  },
];

/** Room numbers show only once the stay is paid and check-in is within 24 hours. */
export function showsRoomNumber(b: StayBooking, now: LabState['now'] = useLab.getState().now) {
  const hoursLeft = daysBetween(todayKey(now), b.start) * 24 - now.h;
  return !!b.roomNo && b.pay === 'paid' && b.status === 'confirmed' && hoursLeft <= 24;
}

/** Cancelling a food day closes at 8 PM the day before. */
export function foodCancelOpen(date: DayKey, now: LabState['now'] = useLab.getState().now) {
  const dayBefore = addDays(date, -1);
  const t = todayKey(now);
  return t < dayBefore || (t === dayBefore && now.h < 20);
}

// ── Transactions, pending payments ───────────────────────────────────────────
export type TxStatus = 'Pending' | 'Completed' | 'Cancelled' | 'Failed' | 'Authorized' | 'Credited';
export type Tx = {
  id: string;
  category: 'Room' | 'Food' | 'Travel' | 'Adhyayan' | 'Utsav';
  title: string;
  date: DayKey;
  amount: number;
  status: TxStatus;
};
export const transactions: Tx[] = [
  {
    id: 'X-701',
    category: 'Room',
    title: 'Raj Sharan · 13–14 Oct',
    date: d(10),
    amount: 1100,
    status: 'Completed',
  },
  {
    id: 'X-702',
    category: 'Adhyayan',
    title: 'Atma Siddhi Shastra',
    date: d(6),
    amount: 1500,
    status: 'Completed',
  },
  {
    id: 'X-703',
    category: 'Utsav',
    title: 'Diwali Utsav · Stay',
    date: d(5),
    amount: 2200,
    status: 'Completed',
  },
  {
    id: 'X-704',
    category: 'Room',
    title: 'Raj Sharan · 17–20 Oct',
    date: d(11),
    amount: 2100,
    status: 'Pending',
  },
  {
    id: 'X-705',
    category: 'Travel',
    title: 'Raj Pravas · 4 Oct',
    date: d(3),
    amount: 0,
    status: 'Authorized',
  },
  {
    id: 'X-706',
    category: 'Room',
    title: 'Raj Sharan · 8–10 Oct',
    date: d(1),
    amount: 500,
    status: 'Credited',
  },
  {
    id: 'X-707',
    category: 'Food',
    title: 'Raj Prasad · 2 Oct',
    date: d(30, 9),
    amount: 360,
    status: 'Failed',
  },
  {
    id: 'X-708',
    category: 'Room',
    title: 'Raj Sharan · 1–4 Oct',
    date: d(20, 9),
    amount: 2100,
    status: 'Cancelled',
  },
];

export type PendingPay = {
  id: string;
  title: string;
  /** Whose it is, the way Review names people: "You", or the person it was booked for. */
  who: string;
  detail: string;
  amount: number;
  /**
   * S11: when it was booked, on the lab clock. The backend gives 24 hours from then
   * (MAX_APP_PAYMENT_DURATION_MINUTES). A cash pending charge has none.
   */
  createdAt?: LabState['now'];
  /** Cash pending: no deadline, and it can still be paid online or at the office. */
  office?: boolean;
  /** S9: the shibir a pending Adhyayan payment is for (it holds the seat). */
  shibirId?: string;
};
/**
 * S11: what the member owes as the payer (the backend lists items booked for others too). At the
 * lab's 12 Oct 10:00: S-1042 and S-1043 have 5h left (green), AD-903 has 1h 45m (orange, the last
 * 3 hours), S-1022 ran out 15 minutes ago (the 30-minute job has not cancelled it yet) and P-3310
 * is a waitlisted stay staff confirmed, with no deadline. ?now=2026-10-12T13:30 turns S-1042
 * orange and AD-903 expired.
 */
export const pendingPayments: PendingPay[] = [
  {
    id: 'S-1042',
    title: 'Raj Sharan · 17–20 Oct',
    who: 'You',
    detail: '3 nights · Non AC',
    amount: 2100,
    createdAt: { y: 2026, m: 10, d: 11, h: 15, min: 0 },
  },
  {
    id: 'S-1043',
    title: 'Raj Sharan · 17–20 Oct',
    who: 'Kiran Patel',
    detail: '3 nights · AC',
    amount: 3300,
    createdAt: { y: 2026, m: 10, d: 11, h: 15, min: 0 },
  },
  {
    id: 'AD-903',
    shibirId: 'A-203',
    title: 'Raj Adhyayan · Bhakti Margadarshan',
    who: 'You',
    detail: '14–16 Nov',
    amount: 1800,
    createdAt: { y: 2026, m: 10, d: 11, h: 11, min: 45 },
  },
  {
    id: 'S-1022',
    title: 'Raj Sharan · 27–29 Oct',
    who: 'You',
    detail: '2 nights · AC',
    amount: 2200,
    createdAt: { y: 2026, m: 10, d: 11, h: 9, min: 45 },
  },
  {
    id: 'P-3310',
    title: 'Raj Sharan · 2–4 Nov',
    who: 'You',
    detail: '2 nights · Non AC',
    amount: 1400,
    office: true,
  },
];

// ── Mumukshu lookup (two fake numbers resolve) ───────────────────────────────
export const mumukshus: Record<string, string> = {
  '9123456780': 'Kiran Patel',
  '9988776655': 'Meera Joshi',
};
export const lookupMumukshu = (digits: string) => mumukshus[digits.replace(/\D/g, '')] ?? null;
/**
 * The Utsavs each looked-up Mumukshu holds a live booking on (G2-fix1). The backend splits a stay
 * around an Utsav only for a person booked on it. Kiran is on none; Meera is on Diwali.
 */
const mumukshuUtsavs: Record<string, string[]> = { '9988776655': ['U-311'] };
export const mumukshuUtsavIds = (digits: string) => mumukshuUtsavs[digits.replace(/\D/g, '')] ?? [];
/** The gender on each looked-up Mumukshu's card: their room pool (S6-3). */
const mumukshuGenders: Record<string, 'M' | 'F'> = { '9123456780': 'M', '9988776655': 'F' };
export const mumukshuGender = (digits: string) =>
  mumukshuGenders[digits.replace(/\D/g, '')] ?? null;

/**
 * People the member booked with before: the Book tab's Who's coming list (S4e). Fake numbers.
 * The Mumukshu's number resolves in the lookup above; the guest is complete as a guest.
 */
export const savedPeople: {
  id: string;
  list: 'mumukshus' | 'guests';
  name: string;
  initials: string;
  phone: string;
  gender: 'M' | 'F';
  guestType: '' | 'Family';
  note: string;
}[] = [
  {
    id: 'saved-meera',
    list: 'mumukshus',
    name: 'Meera Joshi',
    initials: 'MJ',
    phone: '9988776655',
    gender: 'F',
    guestType: '',
    note: 'Mumukshu · Booked with you',
  },
  {
    id: 'saved-rohan',
    list: 'guests',
    name: 'Rohan Shah',
    initials: 'RS',
    phone: '9000000012',
    gender: 'M',
    guestType: 'Family',
    note: 'Guest · Family',
  },
];
