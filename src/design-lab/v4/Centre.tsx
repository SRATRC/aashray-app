// v4 centre services, S13: WiFi and Menu. Routes (src/app/design-lab/v4): wifi, wifi-sheet, menu.
// Opened from Home's "At the centre" cells.
//
// The backend decides, the lab only shows (aashray-backend controllers/wifi/wifi.controller.js,
// docs 09 §1, docs 05 "The daily menu"):
//  - A temporary code goes to a Mumukshu or a guest who is CHECKED IN to a room, a flat or an
//    Utsav stay that has not ended. Not checked in: 404 "user not checked in yet".
//  - One temporary code per checked-in stay (MAX_WIFI_PASS_LIMIT = 1), given at once, with no
//    staff approval. A second ask is refused (400). An empty pool is refused (404).
//  - A permanent code needs no check-in. A request goes to Pending until staff approve it; with
//    one Pending or Approved already, a new request is refused (400). The member's username is
//    made at once: first name + last name + last 4 of the card number + ph / pc / tb.
//  - Staff do not track a validity period or a data limit, so the page claims none.
//  - The menu has a text for breakfast, lunch and dinner per date, at fixed times. No high tea.
//    Dates with no menu are simply not published.
//  Lab switches: wifi ?checkedin=0|1 ?codes=0|1 ?perm=none|pending|approved ?pool=0|1 ; menu ?menu=none
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { FlowPage, weekdayShort } from './Flow';
import { Btn, Choice, CircleBtn, Ico, Txt, haptic, type IcoName } from './kit';
import { R, TONE, shadowCard, useLook } from './look';
import { addDays, dayShort, todayKey, useLab, member, type DayKey } from './mock';
import { nav } from './nav';

/* ───────────── lab params ───────────── */

/** True when the page was opened with any of these params: then the state starts from its defaults. */
function hasAny(p: Record<string, unknown>, keys: string[]) {
  return keys.some((k) => p[k] !== undefined);
}
const one = (v: unknown) => (Array.isArray(v) ? (v[0] as string) : (v as string | undefined));

/* ───────────── WiFi state ───────────── */

type Perm = 'none' | 'pending' | 'approved';
type Device = 'mobile' | 'laptop' | 'tablet';
const DEVICES: { key: Device; text: string; suffix: string }[] = [
  { key: 'mobile', text: 'Mobile', suffix: 'ph' },
  { key: 'laptop', text: 'Laptop', suffix: 'pc' },
  { key: 'tablet', text: 'Tablet', suffix: 'tb' },
];
/** Fake codes the staff uploaded; the backend hands them out in order. */
const POOL = ['Hx7Km2Qp', 'Tn4Wd9Zs', 'Pv8Lc3Rb'];
const PERM_CODE = 'Wf3nR8aZ';

type WifiState = {
  checkedIn: boolean;
  poolEmpty: boolean;
  codes: string[];
  perm: Perm;
  device: Device | null;
  copied: string;
  /** The last refusal the backend gave, shown under the temporary card. */
  error: string;
};
const WIFI_DEFAULTS: WifiState = {
  checkedIn: true,
  poolEmpty: false,
  codes: [],
  perm: 'none',
  device: null,
  copied: '',
  error: '',
};
const useWifi = create<WifiState>(() => WIFI_DEFAULTS);

/** first + last name + last 4 of the card + device suffix, as the backend builds it. */
function username(d: Device | null) {
  const parts = member.full.toLowerCase().split(/\s+/);
  const suffix = DEVICES.find((x) => x.key === d)?.suffix ?? 'ot';
  return `${parts[0]}${parts.length > 1 ? parts[parts.length - 1] : ''}${String(member.cardno).slice(-4)}${suffix}`;
}

function useWifiParams() {
  const params = useLocalSearchParams();
  const key = JSON.stringify(params);
  useEffect(() => {
    if (!hasAny(params, ['checkedin', 'codes', 'perm', 'pool'])) return;
    const next: WifiState = { ...WIFI_DEFAULTS };
    if (one(params.checkedin) !== undefined) next.checkedIn = one(params.checkedin) !== '0';
    if (one(params.codes) === '1') next.codes = [POOL[0]];
    const perm = one(params.perm);
    if (perm === 'pending' || perm === 'approved') {
      next.perm = perm;
      next.device = 'mobile';
    }
    if (one(params.pool) === '0') next.poolEmpty = true;
    useWifi.setState(next);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/* ───────────── pieces ───────────── */

function Card({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const L = useLook();
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
        padding: 20,
        gap: 16,
      }}>
      {children}
    </View>
  );
}

function Pill({ tone, text, testID }: { tone: keyof typeof TONE; text: string; testID?: string }) {
  return (
    <View
      testID={testID}
      accessibilityLabel={text}
      style={{
        height: 28,
        paddingHorizontal: 12,
        borderRadius: R.pill,
        backgroundColor: TONE[tone].bg,
        justifyContent: 'center',
      }}>
      <Txt v="caption" color={TONE[tone].ink} style={{ fontSize: 13, lineHeight: 17 }}>
        {text}
      </Txt>
    </View>
  );
}

function Label({ children }: { children: string }) {
  return (
    <Txt v="eyebrow" accessibilityRole="header" style={{ paddingHorizontal: 4 }}>
      {children}
    </Txt>
  );
}

/** One fact, label over value, so a long value never squeezes its label into a column. */
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Txt v="caption">{label}</Txt>
      <Txt v="body" selectable testID={`Fact ${label}`}>
        {value}
      </Txt>
    </View>
  );
}

/** The code, large and selectable (long-press picks it), with a Copy button that says Copied. */
function CodeBox({ code, id }: { code: string; id: string }) {
  const L = useLook();
  const copied = useWifi((s) => s.copied === code);
  return (
    <View style={{ gap: 12 }}>
      <View
        style={{
          backgroundColor: L.fill,
          borderRadius: R.input,
          borderCurve: 'continuous',
          paddingVertical: 18,
          paddingHorizontal: 16,
          alignItems: 'center',
        }}>
        <Txt
          testID={id}
          selectable
          v="title"
          style={{ fontSize: 30, lineHeight: 38, letterSpacing: 2, textAlign: 'center' }}>
          {code}
        </Txt>
      </View>
      <Btn
        text={copied ? 'Copied' : 'Copy code'}
        tone="quiet"
        icon={copied ? 'checkmark' : 'copy-outline'}
        onPress={() => {
          haptic.light();
          Clipboard.setStringAsync(code).catch(() => {});
          useWifi.setState({ copied: code });
        }}
      />
    </View>
  );
}

function IconNote({ icon, title, body }: { icon: IcoName; title: string; body: string }) {
  const L = useLook();
  return (
    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: L.fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Ico name={icon} size={22} color={L.ink2} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt v="headline">{title}</Txt>
        <Txt v="sub">{body}</Txt>
      </View>
    </View>
  );
}

/* ───────────── WiFi page ───────────── */

export function WifiPage() {
  useWifiParams();
  const L = useLook();
  const s = useWifi();
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const getCode = () => {
    if (busy) return;
    setBusy(true);
    haptic.light();
    // The backend answers at once; a short wait lets the button show it is working.
    timer.current = setTimeout(() => {
      const w = useWifi.getState();
      if (w.poolEmpty) {
        useWifi.setState({ error: 'No codes are free right now. Please try again later.' });
      } else {
        useWifi.setState({ codes: [...w.codes, POOL[w.codes.length % POOL.length]], error: '' });
        haptic.success();
      }
      setBusy(false);
    }, 700);
  };

  const hasCode = s.codes.length > 0;
  return (
    <FlowPage title="WiFi" testID="WiFi page">
      <View style={{ gap: 28 }}>
        <View style={{ gap: 10 }}>
          <Label>Code for this stay</Label>
          {!s.checkedIn ? (
            <Card testID="WiFi blocked">
              <IconNote
                icon="lock-closed-outline"
                title="You are not checked in yet"
                body="A code for your stay comes after you check in. Check in at the Research Centre office, then come back here."
              />
              <Btn text="Get a code" fix="Check in to get a code" />
            </Card>
          ) : hasCode ? (
            <Card testID="WiFi codes">
              <Txt v="sub">Use this code on one device only.</Txt>
              {s.codes.map((c, i) => (
                <CodeBox key={c} code={c} id={`WiFi code ${i + 1}`} />
              ))}
              <Btn text="Get a code" fix="One code per stay" />
            </Card>
          ) : (
            <Card testID="WiFi no code">
              <IconNote
                icon="wifi-outline"
                title="No code yet"
                body="You get one code for your stay, at once. It works on one device."
              />
              {s.error ? (
                <View
                  accessible
                  accessibilityLabel={s.error}
                  testID="WiFi error"
                  style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
                  <Ico name="alert-circle-outline" size={16} color={L.danger} />
                  <Txt v="caption" c="danger" style={{ flex: 1 }}>
                    {s.error}
                  </Txt>
                </View>
              ) : null}
              <Btn text="Get a code" busy={busy} busyText="Getting your code" onPress={getCode} />
            </Card>
          )}
        </View>

        <View style={{ gap: 10 }}>
          <Label>Permanent code</Label>
          <Card testID="WiFi permanent">
            {s.perm === 'none' ? (
              <>
                <IconNote
                  icon="infinite-outline"
                  title="For your own device"
                  body="Ask for a code that stays with you. Staff look at each request, so it is not given at once."
                />
                <Btn
                  text="Request a code"
                  tone="quiet"
                  onPress={() => nav.push('/design-lab/v4/wifi-sheet')}
                />
              </>
            ) : s.perm === 'pending' ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Txt v="headline" style={{ flex: 1 }}>
                    {DEVICES.find((d) => d.key === s.device)?.text ?? 'Device'} request
                  </Txt>
                  <Pill tone="wait" text="Pending" testID="WiFi request status" />
                </View>
                <Fact label="Username" value={username(s.device)} />
                <Txt v="sub">
                  Staff will look at it soon, usually within 7 to 10 days. We message you on
                  WhatsApp when it is approved.
                </Txt>
                <Btn text="Request a code" fix="Request pending" />
              </>
            ) : (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Txt v="headline" style={{ flex: 1 }}>
                    {DEVICES.find((d) => d.key === s.device)?.text ?? 'Device'} code
                  </Txt>
                  <Pill tone="ok" text="Approved" testID="WiFi request status" />
                </View>
                <CodeBox code={PERM_CODE} id="WiFi permanent code" />
                <Fact label="Username" value={username(s.device)} />
                <Fact label="Network" value="SRATRC" />
                <Txt v="caption">Approved on 10 Oct</Txt>
              </>
            )}
          </Card>
        </View>
      </View>
    </FlowPage>
  );
}

/** The permanent request: which device, then it goes to staff. A short choice, so a sheet. */
export function WifiRequestSheet() {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const [device, setDevice] = useState<Device | null>(null);
  const perm = useWifi((s) => s.perm);
  // The backend refuses a second request while one is Pending or Approved.
  const refused =
    perm === 'pending'
      ? 'You have a request waiting for staff. Please wait for their answer.'
      : perm === 'approved'
        ? 'You already have a permanent code.'
        : null;
  return (
    <View
      testID="WiFi request sheet"
      style={{
        paddingHorizontal: 24,
        paddingTop: 28,
        paddingBottom: process.env.EXPO_OS === 'ios' ? 8 : insets.bottom + 16,
        gap: 20,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Txt v="title" accessibilityRole="header" style={{ flex: 1 }}>
          Request a code
        </Txt>
        <CircleBtn icon="close" label="Close" onPress={() => nav.back()} />
      </View>
      <Choice
        label="Which device is it for?"
        options={DEVICES.map((d) => ({ key: d.key, text: d.text }))}
        value={device}
        onChange={setDevice}
      />
      <Txt v="sub" color={L.ink2}>
        A code works on one device. Staff look at the request and we message you on WhatsApp.
      </Txt>
      <Btn
        text="Send request"
        fix={refused ?? (device ? null : 'Choose a device')}
        onPress={() => {
          useWifi.setState({ perm: 'pending', device });
          haptic.success();
          nav.back();
        }}
      />
    </View>
  );
}

/* ───────────── Menu ───────────── */

type DayMenu = { breakfast: string; lunch: string; dinner: string };
/** The serving times. A booking's page shows them under each meal too. */
export const MEALS: { key: keyof DayMenu; label: string; time: string; icon: IcoName }[] = [
  { key: 'breakfast', label: 'Breakfast', time: '7:45 – 8:45 AM', icon: 'sunny-outline' },
  { key: 'lunch', label: 'Lunch', time: '12:00 – 1:00 PM', icon: 'restaurant-outline' },
  { key: 'dinner', label: 'Dinner', time: '5:45 – 6:45 PM', icon: 'moon-outline' },
];
/** Fake dishes, by day offset from today. A day with no entry has no published menu. */
const MENU: Record<number, DayMenu> = {
  0: {
    breakfast: 'Poha, mint chutney, seasonal fruit, tea',
    lunch: 'Dal, mixed vegetable, jeera rice, phulka, kadhi, salad',
    dinner: 'Khichdi, kadhi, papad, buttermilk',
  },
  1: {
    breakfast: 'Idli, sambar, coconut chutney, tea',
    lunch: 'Rajma, bhindi masala, rice, phulka, curd',
    dinner: 'Vegetable pulao, raita, papad, buttermilk',
  },
  2: {
    breakfast: 'Thepla, pickle, curd, tea',
    lunch: 'Chole, aloo gobi, rice, puri, salad',
    dinner: 'Moong dal soup, bhakri, sev tamatar',
  },
  4: {
    breakfast: 'Upma, coconut chutney, banana, tea',
    lunch: 'Dal tadka, paneer curry, jeera rice, phulka',
    dinner: 'Pav bhaji, pulao, buttermilk',
  },
  5: {
    breakfast: 'Aloo paratha, curd, pickle, tea',
    lunch: 'Sambar, beans poriyal, rice, rasam, papad',
    dinner: 'Khichdi, kadhi, roasted papad',
  },
};
/** The dishes of one meal, `offset` days from today; null when that day has no published menu. */
export function dishesOn(offset: number, meal: string) {
  const m = MEALS.find((x) => x.label === meal);
  return m ? (MENU[offset]?.[m.key] ?? null) : null;
}
const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const weekdayName = (k: DayKey) =>
  WEEKDAY_NAMES[new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8))).getUTCDay()];

function DayCard({ k, offset, menu }: { k: DayKey; offset: number; menu?: DayMenu }) {
  const L = useLook();
  const today = offset === 0;
  const name = today ? 'Today' : offset === 1 ? 'Tomorrow' : weekdayName(k);
  return (
    <View
      testID={today ? 'Menu today' : `Menu day ${k}`}
      accessibilityLabel={`${name}, ${dayShort(k)}${menu ? '' : ', no menu yet'}`}
      accessible={false}
      style={{
        backgroundColor: today ? L.accentTint : L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: today ? undefined : shadowCard,
        paddingTop: 18,
        paddingHorizontal: 20,
        paddingBottom: menu ? 6 : 18,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Txt
          v="headline"
          color={today ? L.accent : undefined}
          style={{ flex: 1 }}
          testID={`Menu day name ${k}`}>
          {name}
        </Txt>
        <Txt v="caption" color={today ? L.ink : undefined}>
          {weekdayShort(k)}
        </Txt>
      </View>
      {menu ? (
        MEALS.map((m, i) => (
          <View
            key={m.key}
            testID={`Menu ${k} ${m.label}`}
            style={{
              paddingVertical: 14,
              gap: 4,
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: today ? L.brandDark : L.hair,
              marginTop: i === 0 ? 4 : 0,
            }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ico name={m.icon} size={16} color={L.ink2} />
              <Txt v="caption" style={{ fontFamily: L.sansMedium }}>
                {m.label}
              </Txt>
              <Txt v="caption" c="ink3">
                {m.time}
              </Txt>
            </View>
            <Txt v="body">{menu[m.key]}</Txt>
          </View>
        ))
      ) : (
        <View
          testID={`Menu empty ${k}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10 }}>
          <Ico name="time-outline" size={18} color={L.ink3} />
          <Txt v="sub" c="ink3">
            Menu not published yet
          </Txt>
        </View>
      )}
    </View>
  );
}

export function MenuPage() {
  const L = useLook();
  const params = useLocalSearchParams();
  const none = one(params.menu) === 'none';
  const now = useLab((s) => s.now);
  const t0 = todayKey(now);
  const days = Array.from({ length: 7 }, (_, i) => ({ k: addDays(t0, i), i }));
  return (
    <FlowPage title="Menu" testID="Menu page">
      {none ? (
        <View
          testID="Menu empty week"
          style={{ alignItems: 'center', gap: 12, paddingTop: 48, paddingHorizontal: 16 }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: L.fill,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Ico name="restaurant-outline" size={32} color={L.ink2} />
          </View>
          <Txt v="headline" center>
            No menu available
          </Txt>
          <Txt v="sub" center>
            The kitchen has not published a menu yet. Check again later.
          </Txt>
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          {days.map(({ k, i }) => (
            <DayCard key={k} k={k} offset={i} menu={MENU[i]} />
          ))}
        </View>
      )}
    </FlowPage>
  );
}
