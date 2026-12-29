// v4 Profile tab (S12). The tab, Profile details, Transaction history, and the sheets: About
// credits, Reset password, Sign out. Routes (src/app/design-lab/v4): (tabs)/profile,
// profile/details, profile/transactions, profile/credits-sheet, profile/password-sheet,
// profile/signout-sheet.
//
// The backend decides, the lab only shows:
//  - Credit: 1 credit = ₹1; tracked per category (stay and flat, travel, food, Utsav); no Adhyayan
//    row in the profile (docs 08). A member cancelling a paid stay, flat or meal gets credit; a
//    paid Adhyayan, Utsav or travel booking gets none (docs 08 table). Never refundable.
//  - The Stay credit shown = the lab's stay credit + what cancels in the Bookings tab added
//    (`credited` on the cancelled booking, S10b).
//  - Profile details are the real form's fields (components/ProfileForm.tsx). Its PIN rule is
//    4 to 8 letters, digits, spaces or dashes, for every country.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { dayLabel, FlowPage, useFlowScroll } from './Flow';
import { TabPage } from './Tabs';
import { rupees } from './booking';
import { allBookings, useMyBookings } from './bookingsStore';
import { Btn, Choice, CircleBtn, Field, Ico, Press, Txt, haptic, type IcoName } from './kit';
import { R, TONE, useLook } from './look';
import { applyLabParams, GOOD_PASSWORD, member, transactions, useLab, useSession } from './mock';
import type { Tx } from './mock';
import { nav } from './nav';

/* ───────────── state ───────────── */

/** One short line shown at the top of the tab after a task finishes, then gone. */
const useNotice = create<{ text: string; at: number }>(() => ({ text: '', at: 0 }));

/** "Aarav Shah" → "Aarav Mehta Shah"; "Aarav" → "Aarav Mehta". Every member, as the real app does. */
function withMehta(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return `${parts[0]} Mehta`;
  return [...parts.slice(0, -1), 'Mehta', parts[parts.length - 1]].join(' ');
}

export const showNotice = (text: string) => useNotice.setState({ text, at: Date.now() });

type Details = {
  name: string;
  dob: string;
  gender: 'M' | 'F';
  phone: string;
  email: string;
  idType: string;
  idNo: string;
  centre: string;
  address: string;
  country: string;
  state: string;
  city: string;
  pin: string;
};
const useDetails = create<Details>(() => ({
  name: member.full,
  dob: '14/03/1985',
  gender: 'M',
  phone: '9876543210',
  email: member.email,
  idType: 'Aadhaar',
  idNo: '1234 5678 9012',
  centre: 'Mumbai',
  address: '12 Sample Road, Andheri East',
  country: 'India',
  state: 'Maharashtra',
  city: 'Mumbai',
  pin: '400069',
}));

/** What this session's cancels put into the member's credit (the Bookings tab writes it). */
function useCancelCredit() {
  const patch = useMyBookings((s) => s.patch);
  return Object.values(patch).reduce((n, p) => n + (p.credited ?? 0), 0);
}

/* ───────────── small parts ───────────── */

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

function RowItem({
  icon,
  text,
  onPress,
  first,
  danger,
}: {
  icon: IcoName;
  text: string;
  onPress: () => void;
  first?: boolean;
  danger?: boolean;
}) {
  const L = useLook();
  const ink = danger ? TONE.bad.ink : L.ink;
  return (
    <Press
      label={text}
      onPress={onPress}
      scaleTo={0.99}
      style={{
        minHeight: 56,
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: L.hair,
      }}>
      <Ico name={icon} size={22} color={danger ? TONE.bad.ink : L.ink2} />
      <Txt v="body" color={ink} style={{ flex: 1 }}>
        {text}
      </Txt>
      {danger ? null : <Ico name="chevron-forward" size={18} color={L.ink3} />}
    </Press>
  );
}

function NoticeBar() {
  const L = useLook();
  const { text, at } = useNotice();
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(() => useNotice.setState({ text: '' }), 5000);
    return () => clearTimeout(t);
  }, [text, at]);
  if (!text) return null;
  return (
    <View
      testID="Profile notice"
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
      <Ico name="checkmark-circle" size={22} color={TONE.ok.ink} />
      <Txt v="sub" color={TONE.ok.ink} style={{ flex: 1, fontFamily: L.sansMedium }}>
        {text}
      </Txt>
    </View>
  );
}

/* ───────────── the tab ───────────── */

const CREDITS: { key: 'stay' | 'travel' | 'food' | 'utsav'; label: string }[] = [
  { key: 'stay', label: 'Stay' },
  { key: 'travel', label: 'Travel' },
  { key: 'food', label: 'Food' },
  { key: 'utsav', label: 'Utsav' },
];

export function ProfileTab() {
  const L = useLook();
  const params = useLocalSearchParams();
  const key = JSON.stringify(params);
  useEffect(() => applyLabParams(params), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = useDetails((s) => s.name);
  const sessionName = useSession((s) => s.name);
  const stayBase = useLab((s) => s.stayCredit);
  const cancelled = useCancelCredit();
  const amounts = {
    stay: stayBase + cancelled,
    travel: member.credits.travel,
    food: member.credits.food,
    utsav: member.credits.utsav,
  };
  const own = sessionName && name === member.full ? sessionName : name;
  // The real app's Profile (formatNameWithMehta): Mehta before the last name, after a lone name.
  // The photo's initials stay the member's own ("AS", not "AM").
  const shown = withMehta(own);
  const initials =
    own
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || member.initials;
  return (
    <TabPage title="Profile">
      <NoticeBar />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            backgroundColor: L.avatar,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Txt v="headline" color={L.avatarInk} style={{ fontSize: 22 }}>
            {initials}
          </Txt>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt testID="Profile name" v="headline" numberOfLines={1}>
            {shown}
          </Txt>
          <Txt testID="Profile card number" v="sub">{`Card ${member.cardno}`}</Txt>
        </View>
      </View>

      <Card testID="Credits card">
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingLeft: 20,
            paddingRight: 8,
            paddingVertical: 8,
            gap: 12,
          }}>
          <Txt v="headline" style={{ flex: 1 }}>
            Your credits
          </Txt>
          <CircleBtn
            icon="information-circle-outline"
            label="About credits"
            onPress={() => nav.push('/design-lab/v4/profile/credits-sheet')}
          />
        </View>
        {CREDITS.map((c) => {
          const v = amounts[c.key];
          return (
            <View
              key={c.key}
              testID={`Credit ${c.label}`}
              accessible
              accessibilityLabel={`${c.label} credit, ${rupees(v)}`}
              style={{
                minHeight: 52,
                paddingHorizontal: 20,
                flexDirection: 'row',
                alignItems: 'center',
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: L.hair,
              }}>
              <Txt v="body" style={{ flex: 1 }}>
                {c.label}
              </Txt>
              <Txt
                testID={`Credit ${c.label} amount`}
                v="body"
                c={v > 0 ? 'ink' : 'ink3'}
                style={{ fontFamily: L.sansMedium, fontVariant: ['tabular-nums'] }}>
                {rupees(v)}
              </Txt>
            </View>
          );
        })}
      </Card>

      <Card testID="Profile rows">
        <RowItem
          first
          icon="person-outline"
          text="Profile details"
          onPress={() => nav.push('/design-lab/v4/profile/details')}
        />
        <RowItem
          icon="receipt-outline"
          text="Transaction history"
          onPress={() => nav.push('/design-lab/v4/profile/transactions')}
        />
        <RowItem
          icon="lock-closed-outline"
          text="Reset password"
          onPress={() => nav.push('/design-lab/v4/profile/password-sheet')}
        />
      </Card>
      <Card>
        <RowItem
          first
          danger
          icon="log-out-outline"
          text="Sign out"
          onPress={() => nav.push('/design-lab/v4/profile/signout-sheet')}
        />
      </Card>
    </TabPage>
  );
}

/* ───────────── Profile details ───────────── */

const digitsOnly = (s: string) => s.replace(/\D/g, '');

/** The first problem with each field, or none. The PIN rule follows the real form. */
function problems(d: Details): Partial<Record<keyof Details, string>> {
  const e: Partial<Record<keyof Details, string>> = {};
  if (!d.name.trim()) e.name = 'Enter your name.';
  if (digitsOnly(d.phone).length !== 10) e.phone = 'Enter a 10-digit phone number.';
  if (!/^\S+@\S+\.\S+$/.test(d.email.trim())) e.email = 'Enter a valid email address.';
  const pin = d.pin.trim();
  if (!/^[A-Za-z0-9\s-]{4,8}$/.test(pin)) e.pin = 'Enter a valid PIN or postal code.';
  return e;
}

export function ProfileDetails() {
  const [d, setD] = useState<Details>(() => ({ ...useDetails.getState() }));
  const [tried, setTried] = useState(0);
  const [done, setDone] = useState(false);
  const err = tried ? problems(d) : {};
  const set = <K extends keyof Details>(k: K, v: Details[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    setDone(false);
  };
  const save = () => {
    Keyboard.dismiss();
    setTried((n) => n + 1);
    if (Object.keys(problems(d)).length) {
      haptic.warn();
      setDone(false);
      return;
    }
    useDetails.setState({ ...d, name: d.name.trim(), pin: d.pin.trim() });
    haptic.success();
    setDone(true);
  };
  return (
    <FlowPage
      title="Profile details"
      testID="Profile details page"
      primary={{ text: 'Save details', onPress: save }}>
      <DetailsForm d={d} set={set} err={err} tried={tried} done={done} />
    </FlowPage>
  );
}

function DetailsForm({
  d,
  set,
  err,
  tried,
  done,
}: {
  d: Details;
  set: <K extends keyof Details>(k: K, v: Details[K]) => void;
  err: Partial<Record<keyof Details, string>>;
  tried: number;
  done: boolean;
}) {
  const { reveal } = useFlowScroll();
  const spots = useRef<Partial<Record<keyof Details, ComponentRef<typeof View> | null>>>({});
  // After a Save that finds a problem, bring the first one into view.
  useEffect(() => {
    if (!tried) return;
    const first = (['name', 'phone', 'email', 'pin'] as const).find((k) => err[k]);
    if (first) reveal(spots.current[first] ?? null);
  }, [tried]); // eslint-disable-line react-hooks/exhaustive-deps
  const spot = (k: keyof Details) => (n: ComponentRef<typeof View> | null) => {
    spots.current[k] = n;
  };
  return (
    <View style={{ gap: 16 }} testID="Profile details form">
      {done ? (
        <View
          testID="Details saved"
          accessible
          accessibilityLabel="Details saved"
          style={{
            flexDirection: 'row',
            gap: 12,
            alignItems: 'center',
            backgroundColor: TONE.ok.bg,
            borderRadius: R.card,
            borderCurve: 'continuous',
            padding: 16,
          }}>
          <Ico name="checkmark-circle" size={22} color={TONE.ok.ink} />
          <Txt v="sub" color={TONE.ok.ink} style={{ flex: 1 }}>
            Your details are saved.
          </Txt>
        </View>
      ) : null}
      <View ref={spot('name')} collapsable={false}>
        <Field
          label="Name"
          value={d.name}
          onChangeText={(t) => set('name', t)}
          autoCapitalize="words"
          error={err.name}
        />
      </View>
      <Field label="Date of birth" value={d.dob} onChangeText={(t) => set('dob', t)} />
      <Choice
        label="Gender"
        options={[
          { key: 'M', text: 'Male' },
          { key: 'F', text: 'Female' },
        ]}
        value={d.gender}
        onChange={(k) => set('gender', k)}
      />
      <View ref={spot('phone')} collapsable={false}>
        <Field
          label="Phone number"
          value={d.phone}
          onChangeText={(t) => set('phone', digitsOnly(t).slice(0, 10))}
          keyboardType="number-pad"
          prefix="+91"
          maxLength={10}
          error={err.phone}
        />
      </View>
      <View ref={spot('email')} collapsable={false}>
        <Field
          label="Email"
          value={d.email}
          onChangeText={(t) => set('email', t)}
          keyboardType="email-address"
          autoCapitalize="none"
          error={err.email}
        />
      </View>
      <Field label="ID type" value={d.idType} onChangeText={(t) => set('idType', t)} />
      <Field label="ID number" value={d.idNo} onChangeText={(t) => set('idNo', t)} />
      <Field label="Centre" value={d.centre} onChangeText={(t) => set('centre', t)} />
      <Field label="Address" value={d.address} onChangeText={(t) => set('address', t)} />
      <Field label="Country" value={d.country} onChangeText={(t) => set('country', t)} />
      <Field label="State" value={d.state} onChangeText={(t) => set('state', t)} />
      <Field label="City" value={d.city} onChangeText={(t) => set('city', t)} />
      <View ref={spot('pin')} collapsable={false}>
        <Field
          label="PIN code"
          value={d.pin}
          onChangeText={(t) => set('pin', t)}
          autoCapitalize="characters"
          error={err.pin}
        />
      </View>
    </View>
  );
}

/* ───────────── Transaction history ───────────── */

const CAT_ICON: Record<Tx['category'], IcoName> = {
  Room: 'bed-outline',
  Food: 'restaurant-outline',
  Travel: 'bus-outline',
  Adhyayan: 'book-outline',
  Utsav: 'sparkles-outline',
};

const TX_TONE: Record<Tx['status'], 'ok' | 'wait' | 'bad'> = {
  Completed: 'ok',
  Credited: 'ok',
  Pending: 'wait',
  Authorized: 'wait',
  Failed: 'bad',
  Cancelled: 'bad',
};

function TxRow({ t, first }: { t: Tx; first: boolean }) {
  const L = useLook();
  const tone = TONE[TX_TONE[t.status]];
  const credit = t.status === 'Credited';
  // G4-fix2 nit 10: nothing was charged, so there is no payment to authorize; the amount says it.
  const free = t.amount === 0;
  const amount = credit ? `+${rupees(t.amount)}` : t.amount > 0 ? rupees(t.amount) : 'No charge';
  return (
    <View
      testID={`Transaction ${t.id}`}
      accessible
      accessibilityLabel={free ? `${t.title}, ${amount}` : `${t.title}, ${t.status}, ${amount}`}
      style={{
        minHeight: 72,
        paddingHorizontal: 20,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: L.hair,
      }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: L.fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Ico name={CAT_ICON[t.category]} size={20} color={L.ink2} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt v="body" numberOfLines={1}>
          {t.title}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {free ? null : (
            <View
              testID={`Tx status ${t.id}`}
              accessibilityLabel={t.status}
              style={{
                height: 24,
                paddingHorizontal: 10,
                borderRadius: R.pill,
                backgroundColor: tone.bg,
                justifyContent: 'center',
              }}>
              <Txt v="caption" color={tone.ink} style={{ fontSize: 12, lineHeight: 16 }}>
                {t.status}
              </Txt>
            </View>
          )}
          <Txt v="caption">{dayLabel(t.date)}</Txt>
        </View>
      </View>
      <Txt
        testID={`Tx amount ${t.id}`}
        v="body"
        color={credit ? TONE.ok.ink : undefined}
        style={{ fontFamily: L.sansMedium, fontVariant: ['tabular-nums'] }}>
        {amount}
      </Txt>
    </View>
  );
}

export function Transactions() {
  const added = useMyBookings((s) => s.added);
  const patch = useMyBookings((s) => s.patch);
  const today = useLab((s) => s.now);
  const p2 = (n: number) => String(n).padStart(2, '0');
  // A paid stay cancelled in this session shows here as a credit (S10b wrote `credited`).
  const fresh: Tx[] = allBookings(added, patch)
    .filter((b) => b.id in patch && b.credited)
    .map((b) => ({
      id: `C-${b.id}`,
      category: 'Room' as const,
      title: `Raj Sharan · ${b.type === 'stay' || b.type === 'flat' ? `${dayLabel(b.start)}` : b.id}`,
      date: `${today.y}-${p2(today.m)}-${p2(today.d)}`,
      amount: b.credited ?? 0,
      status: 'Credited' as const,
    }));
  const list = [...fresh, ...transactions];
  return (
    <FlowPage title="Transaction history" testID="Transactions page">
      <View style={{ gap: 16 }}>
        <Card testID="Transaction list">
          {list.map((t, i) => (
            <TxRow key={t.id} t={t} first={i === 0} />
          ))}
        </Card>
      </View>
    </FlowPage>
  );
}

/* ───────────── sheets ───────────── */

function SheetFrame({
  testID,
  title,
  children,
}: {
  testID: string;
  title: string;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={testID}
      style={{
        paddingHorizontal: 24,
        paddingTop: 28,
        paddingBottom: process.env.EXPO_OS === 'ios' ? 8 : insets.bottom + 16,
        gap: 20,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Txt v="title" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Txt>
        <CircleBtn icon="close" label="Close" onPress={() => nav.back()} />
      </View>
      {children}
    </View>
  );
}

function Block({ head, body }: { head: string; body: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Txt v="headline">{head}</Txt>
      <Txt v="sub">{body}</Txt>
    </View>
  );
}

export function CreditsSheet() {
  const L = useLook();
  return (
    <SheetFrame testID="Credits sheet" title="About credits">
      <Block head="Value" body="1 credit = ₹1." />
      <Block
        head="How you get credit"
        body="You get credit when you cancel a stay, flat or meal booking you have paid for. Cancelling a paid Adhyayan, Utsav or travel booking gives no credit."
      />
      <Block
        head="How credit is used"
        body="Credit is applied by itself the next time you book something of the same kind. Stay credit covers stays and flats. You never have to choose it."
      />
      <View
        style={{
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: L.hair,
          paddingTop: 16,
        }}>
        <Txt testID="Credits rule" v="sub" color={L.accent}>
          Credit is not refundable, not transferable, and cannot be changed into cash.
        </Txt>
      </View>
      <Btn text="Got it" tone="quiet" onPress={() => nav.back()} />
    </SheetFrame>
  );
}

/** A password box with sign-in's eye button, so the member can check what they typed. */
function PasswordBox({
  label,
  what,
  placeholder,
  value,
  onChangeText,
  isNew,
  error,
}: {
  label: string;
  /** What the eye's spoken label names, e.g. "new password". */
  what: string;
  placeholder: string;
  value: string;
  onChangeText: (t: string) => void;
  isNew?: boolean;
  error?: string;
}) {
  const L = useLook();
  const [show, setShow] = useState(false);
  return (
    <Field
      label={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      secureTextEntry={!show}
      autoCapitalize="none"
      textContentType={isNew ? 'newPassword' : 'password'}
      autoComplete={isNew ? 'new-password' : 'current-password'}
      error={error}
      right={
        <Press
          label={`${show ? 'Hide' : 'Show'} ${what}`}
          testID={`Eye ${label}`}
          hitSlop={12}
          scaleTo={1}
          onPress={() => setShow((s) => !s)}>
          <Ico name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={L.ink2} />
        </Press>
      }
    />
  );
}

export function PasswordSheet() {
  // G3-nits 6: on Android a full-height form sheet measures wider than the window, which clipped
  // the Update pill and the fields on the right; fix the width to the window.
  const win = useWindowDimensions();
  const L = useLook();
  const insets = useSafeAreaInsets();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [errs, setErrs] = useState<{ cur?: string; again?: string }>({});
  const can = !!cur.trim() && !!next.trim() && !!again.trim();
  const update = () => {
    const e: { cur?: string; again?: string } = {};
    // The backend trims both passwords before it checks them, so the lab does the same.
    if (cur.trim() !== GOOD_PASSWORD) e.cur = 'That is not your current password.';
    if (next.trim() !== again.trim()) e.again = 'The new passwords do not match.';
    setErrs(e);
    if (e.cur || e.again) {
      haptic.warn();
      return;
    }
    haptic.success();
    Keyboard.dismiss();
    showNotice('Password updated.');
    nav.back();
  };
  return (
    <View
      testID="Password sheet"
      collapsable={false}
      style={[{ flex: 1 }, Platform.OS === 'android' ? { width: win.width } : null]}>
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
        <CircleBtn icon="close" label="Close" size={40} onPress={() => nav.back()} />
        <Txt
          v="headline"
          accessibilityRole="header"
          numberOfLines={1}
          style={{ flex: 1, fontSize: 19, lineHeight: 24 }}>
          Reset password
        </Txt>
        <Press
          label="Update"
          hint={can ? undefined : 'Fill in all three fields.'}
          disabled={!can}
          onPress={can ? update : undefined}
          hitSlop={4}
          style={{
            height: 40,
            paddingHorizontal: 18,
            borderRadius: R.pill,
            borderCurve: 'continuous',
            backgroundColor: can ? L.ink : L.fill,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Txt v="button" color={can ? '#FFFFFF' : L.ink3}>
            Update
          </Txt>
        </Press>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 8,
          paddingBottom: insets.bottom + 24,
          gap: 16,
        }}>
        <PasswordBox
          label="Current password"
          what="current password"
          placeholder="Your password"
          value={cur}
          onChangeText={(t) => {
            setCur(t);
            setErrs((x) => ({ ...x, cur: undefined }));
          }}
          error={errs.cur}
        />
        <PasswordBox
          label="New password"
          what="new password"
          placeholder="Choose a new password"
          isNew
          value={next}
          onChangeText={(t) => {
            setNext(t);
            setErrs((x) => ({ ...x, again: undefined }));
          }}
        />
        <PasswordBox
          label="Confirm new password"
          what="confirmed password"
          placeholder="Type it again"
          isNew
          value={again}
          onChangeText={(t) => {
            setAgain(t);
            setErrs((x) => ({ ...x, again: undefined }));
          }}
          error={errs.again}
        />
      </ScrollView>
    </View>
  );
}

export function SignOutSheet() {
  const done = useRef(false);
  const out = () => {
    if (done.current) return;
    // One lock for both steps: the sheet closes and the tabs under it become the sign in
    // screen, so back has nowhere to go but out of the app.
    if (nav.finish('/design-lab/v4/entry')) {
      done.current = true;
      useSession.setState({ name: undefined });
    }
  };
  return (
    <SheetFrame testID="Sign out sheet" title="Sign out?">
      <Txt v="sub">You will need your phone number and password to sign in again.</Txt>
      <View style={{ gap: 10 }}>
        <Btn text="Yes, sign out" tone="ink" onPress={out} />
        <Btn text="Stay signed in" tone="quiet" onPress={() => nav.back()} />
      </View>
    </SheetFrame>
  );
}
