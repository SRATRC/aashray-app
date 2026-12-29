// S11: Pending payments. What the member owes as the payer, with the time left to pay each one.
// Pick some (or Select all), see the summary, then Pay ₹X: one order for the picked items.
// Opens from Home's Pay (that payment ticked), the Payments cell, and Payment Failed's Try again.
//
// Backend (aashray-backend main): the window is 24 hours from booking
// (config/constants.js MAX_APP_PAYMENT_DURATION_MINUTES). A job every 30 minutes cancels what is
// still unpaid after it (cron.js). An expired item refuses an order (400 "One or more payments
// have expired", transactions.helper.js). /razorpay/payv2 sums the picked bookings into one order
// (payment.controller.js). Credit is taken off when the booking is made, so these amounts are
// already after credit. A cash pending charge (staff made it, or the payer is registered outside
// India) has no deadline, and the member can still pay it online (PAYABLE_TRANSACTION_STATUSES),
// so it is a row like the others with a "No deadline" chip (owner, 20 Oct).
// An item past its 24 hours cannot be paid, so it is not a row: one quiet line says how many ran
// out, until the 30-minute job cancels them.
// Lab: ?now= moves the clock (the chips do not tick), ?payfail=1 makes Pay fail, ?show=empty
// shows the empty state, ?pick=<id> opens with that payment ticked.
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { create } from 'zustand';

import { Tick } from './BookHub';
import { FlowPage } from './Flow';
import { rupees } from './booking';
import { ResultFrame, heldOf, mockPay, useBooked } from './flows/Review';
import { Group } from './flows/SheetParts';
import { Btn, LinkBtn, ObjectSlot, Press, Txt, haptic } from './kit';
import { R, useLook } from './look';
import { applyLabParams, pendingPayments, useLab, type LabState, type PendingPay } from './mock';
import { nav } from './nav';
import { PayChip as Chip, chipWord, leftFrom } from './payTime';

type Clock = LabState['now'];
type Row = Omit<PendingPay, 'shibirId'>;

const PAY_MS = 1600; // as Review

/**
 * S11: what is ticked and what was paid. In memory only: a cold start clears it. `last` is what
 * the last Pay sent, for the result screen.
 */
const usePay = create<{
  picked: string[];
  paid: string[];
  last: { rows: Row[]; total: number } | null;
  /** A failed Pay keeps the ticks for Try again: the page leaving for the result must not clear them. */
  keep: boolean;
}>(() => ({ picked: [], paid: [], last: null, keep: false }));

// Outside the component: the compiler does not let a component write to module state.
const countPay = () => {
  mockPay.started++;
};

/** Minutes left to pay, or null for a charge with no deadline (cash pending). */
const minutesLeft = (r: Row, now: Clock) => leftFrom(r.createdAt, now);

const rowStyle = (first?: boolean) =>
  ({
    minHeight: 76,
    paddingHorizontal: 20,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
  }) as const;

/** A payment you can pick: a checkbox row, the tick on the right like Who's coming. */
function PickPay({
  r,
  min,
  on,
  first,
  onPress,
}: {
  r: Row;
  min: number | null;
  on: boolean;
  first?: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      testID={`Payment ${r.id}`}
      label={`${r.title}, ${r.who}, ${r.detail}, ${rupees(r.amount)}, ${chipWord(min)}`}
      role="checkbox"
      selected={on}
      scaleTo={0.99}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={[rowStyle(first), { borderTopColor: L.hair }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt v="body" style={{ fontFamily: L.sansMedium }}>
          {r.title}
        </Txt>
        <Txt v="caption">{`${r.who} · ${r.detail}`}</Txt>
        <View style={{ height: 2 }} />
        <Chip id={r.id} min={min} />
      </View>
      <Txt v="body" style={{ fontFamily: L.sansMedium, fontVariant: ['tabular-nums'] }}>
        {rupees(r.amount)}
      </Txt>
      <Tick on={on} />
    </Press>
  );
}

/** Route: /design-lab/v4/pending-payments[?show=empty][&pick=<id>][&now=…][&payfail=1] */
export function PaymentsPage() {
  const L = useLook();
  const params = useLocalSearchParams<{ show?: string; pick?: string }>();
  const key = JSON.stringify(params);
  const navigation = useNavigation();
  const now = useLab((s) => s.now);
  const snap = useBooked((s) => s.snap);
  const picked = usePay((s) => s.picked);
  const paid = usePay((s) => s.paid);
  const [busy, setBusy] = useState(false);
  // While Pay runs and the result fades in, the list stays as it was when Pay was tapped.
  const [frozen, setFrozen] = useState<string[] | null>(null);
  const paying = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const held = heldOf(snap);
  const gone = frozen ?? paid;
  const all: Row[] = [...(held ? [held] : []), ...pendingPayments].filter(
    (r) => !gone.includes(r.id)
  );
  const left = (r: Row) => minutesLeft(r, now);
  const ranOut = (r: Row) => (left(r) ?? 1) <= 0;
  const valid = all.filter((r) => !ranOut(r));
  const expired = all.filter(ranOut);
  const chosen = valid.filter((r) => picked.includes(r.id));
  const total = chosen.reduce((a, r) => a + r.amount, 0);
  const allOn = valid.length > 0 && chosen.length === valid.length;
  const empty = params.show === 'empty' || all.length === 0;

  // Lab params first (the clock decides what can be picked), then the payment to open ticked.
  useEffect(() => {
    applyLabParams(params);
    const id = params.pick;
    if (!id) return;
    const t = useLab.getState().now;
    const s = usePay.getState();
    const rows: Row[] = [...(held ? [held] : []), ...pendingPayments];
    const row = rows.find((r) => r.id === id);
    if (row && (minutesLeft(row, t) ?? 1) > 0 && !s.paid.includes(id)) {
      if (!s.picked.includes(id)) usePay.setState({ picked: [...s.picked, id] });
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // While paying: no swipe back, and the hardware back does nothing (as Review).
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !busy });
    if (!busy) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [busy, navigation]);
  useEffect(() => {
    const t = timer;
    return () => {
      clearTimeout(t.current);
      // Leaving the page clears the ticks, so the next visit starts empty, unless Pay failed
      // and Try again comes next.
      const s = usePay.getState();
      usePay.setState(s.keep ? { keep: false } : { picked: [] });
    };
  }, []);

  const toggle = (id: string) => {
    const p = usePay.getState().picked;
    usePay.setState({ picked: p.includes(id) ? p.filter((x) => x !== id) : [...p, id] });
  };
  const selectAll = () => {
    haptic.select();
    const ids = valid.map((r) => r.id);
    const p = usePay.getState().picked;
    usePay.setState({
      picked: allOn ? p.filter((x) => !ids.includes(x)) : [...new Set([...p, ...ids])],
    });
  };
  const pay = () => {
    if (paying.current || !chosen.length || !nav.hold()) return;
    paying.current = true;
    countPay();
    const fail = useLab.getState().payFail;
    usePay.setState({ last: { rows: chosen, total }, keep: fail });
    setFrozen(paid);
    setBusy(true);
    haptic.light();
    timer.current = setTimeout(() => {
      if (!fail) {
        const s = usePay.getState();
        const ids = chosen.map((r) => r.id);
        usePay.setState({
          paid: [...s.paid, ...ids],
          picked: s.picked.filter((x) => !ids.includes(x)),
        });
      }
      // The result replaces this page: back from it never comes here again.
      nav.land(`/design-lab/v4/result?kind=${fail ? 'failed' : 'confirmed'}&from=payments`);
    }, PAY_MS);
  };

  if (empty) {
    return (
      <FlowPage
        title="Pending payments"
        onBack={() => nav.back()}
        primary={{ text: 'Go to Book', onPress: () => nav.dismissTo('/design-lab/v4/book') }}>
        <View testID="Nothing to pay" style={{ alignItems: 'center', gap: 14, paddingTop: 40 }}>
          <ObjectSlot icon="checkmark-done-outline" />
          <Txt v="headline" center accessibilityRole="header">
            Nothing to pay
          </Txt>
          <Txt v="sub" center>
            You are all paid up.
          </Txt>
        </View>
      </FlowPage>
    );
  }

  return (
    <FlowPage
      title="Pending payments"
      onBack={() => nav.back()}
      backOff={busy}
      primary={{
        text: chosen.length ? `Pay ${rupees(total)}` : 'Pay',
        fix: chosen.length ? null : valid.length ? 'Choose what to pay' : 'Nothing to pay here',
        busy,
        busyText: 'Paying…',
        onPress: pay,
      }}>
      {all.length ? (
        <Group title="To pay" testID="To pay">
          {valid.length ? (
            <Press
              testID="Select all"
              label="Select all"
              role="checkbox"
              selected={allOn}
              scaleTo={0.99}
              onPress={selectAll}
              style={{
                minHeight: 56,
                paddingHorizontal: 20,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
              }}>
              <Txt v="body" style={{ flex: 1, fontFamily: L.sansMedium }}>
                Select all
              </Txt>
              <Tick on={allOn} />
            </Press>
          ) : null}
          {valid.map((r) => (
            <PickPay
              key={r.id}
              r={r}
              min={left(r)}
              on={picked.includes(r.id)}
              onPress={() => toggle(r.id)}
            />
          ))}
          {expired.length ? (
            <Txt
              testID="Ran out"
              v="caption"
              style={{
                paddingHorizontal: 20,
                paddingVertical: 14,
                borderTopWidth: valid.length ? StyleSheet.hairlineWidth : 0,
                borderTopColor: L.hair,
              }}>
              {/* Owner, 23 Oct: not "ran out of time": unpaid in time is cancelled. */}
              {`${expired.length} ${expired.length === 1 ? 'booking' : 'bookings'} cancelled, not paid in time · ${rupees(expired.reduce((a, r) => a + r.amount, 0))}`}
            </Txt>
          ) : null}
        </Group>
      ) : null}
      {chosen.length ? (
        <Group title="Payment summary" testID="Payment summary">
          {chosen.map((r, i) => (
            <View
              key={r.id}
              testID={`Summary ${r.id}`}
              accessible
              accessibilityLabel={`${r.title}, ${r.who}, ${rupees(r.amount)}`}
              style={{
                minHeight: 56,
                paddingHorizontal: 20,
                paddingVertical: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                borderTopColor: L.hair,
              }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="sub" c="ink">
                  {r.title}
                </Txt>
                <Txt v="caption">{r.who}</Txt>
              </View>
              <Txt v="sub" c="ink" style={{ fontVariant: ['tabular-nums'] }}>
                {rupees(r.amount)}
              </Txt>
            </View>
          ))}
          <View
            testID="Payment total"
            accessible
            accessibilityLabel={`Total, ${rupees(total)}`}
            style={{
              minHeight: 56,
              paddingHorizontal: 20,
              flexDirection: 'row',
              alignItems: 'center',
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: L.hair,
              backgroundColor: L.fill,
            }}>
            <Txt v="headline" style={{ flex: 1 }}>
              {`Total · ${chosen.length} ${chosen.length === 1 ? 'payment' : 'payments'}`}
            </Txt>
            <Txt v="headline" style={{ fontVariant: ['tabular-nums'] }}>
              {rupees(total)}
            </Txt>
          </View>
        </Group>
      ) : null}
    </FlowPage>
  );
}

/**
 * The result of Pay on this page: Booking Confirmed or Payment Failed, in Review's layout. It
 * replaced Pending payments, so back goes to the page under it (Home). A failure keeps the
 * picks: Try again opens the list with them still ticked.
 * Route: /design-lab/v4/result?kind=confirmed|failed&from=payments
 */
export function PaymentsResult({ failed }: { failed: boolean }) {
  const L = useLook();
  const last = usePay((s) => s.last);
  useEffect(() => {
    if (failed) haptic.warn();
    else haptic.success();
  }, [failed]);
  const card = last ? (
    <View
      testID="Paid items"
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        paddingVertical: 8,
      }}>
      {last.rows.map((r) => (
        <View
          key={r.id}
          accessible
          accessibilityLabel={`${r.title}, ${r.who}, ${rupees(r.amount)}`}
          style={{ paddingHorizontal: 20, paddingVertical: 8, flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="sub" c="ink">
              {r.title}
            </Txt>
            <Txt v="caption">{r.who}</Txt>
          </View>
          <Txt v="sub" c="ink" style={{ fontVariant: ['tabular-nums'] }}>
            {rupees(r.amount)}
          </Txt>
        </View>
      ))}
      <View
        style={{
          height: StyleSheet.hairlineWidth,
          backgroundColor: L.hair,
          marginHorizontal: 20,
          marginVertical: 6,
        }}
      />
      <Txt
        testID="Booked money"
        v="body"
        style={{
          paddingHorizontal: 20,
          paddingVertical: 6,
          fontFamily: L.sansMedium,
          fontVariant: ['tabular-nums'],
        }}>
        {failed ? `${rupees(last.total)} not paid` : `Paid ${rupees(last.total)}`}
      </Txt>
    </View>
  ) : null;
  if (failed) {
    return (
      <ResultFrame
        testID="Payment Failed page"
        icon="alert-circle-outline"
        tint={L.ink2}
        title="Payment failed"
        body="We couldn't take your payment. Nothing was charged. Your bookings stay held until their time to pay runs out."
        close={() => {
          usePay.setState({ picked: [] });
          nav.dismissTo('/design-lab/v4/home');
        }}
        card={card}
        actions={
          <>
            <Btn text="Try again" onPress={() => nav.replace('/design-lab/v4/pending-payments')} />
            <Btn
              text="Contact support"
              tone="quiet"
              onPress={() => nav.push('/design-lab/v4/support')}
            />
          </>
        }
      />
    );
  }
  return (
    <ResultFrame
      testID="Booking Confirmed page"
      settle
      icon="checkmark-circle-outline"
      tint={L.accent}
      title="Booking confirmed"
      body="We have your payment. These bookings are confirmed."
      card={card}
      actions={
        <>
          <Btn text="View booking" onPress={() => nav.dismissTo('/design-lab/v4/bookings')} />
          <View style={{ alignItems: 'center' }}>
            <LinkBtn text="Back to Home" onPress={() => nav.dismissTo('/design-lab/v4/home')} />
          </View>
        </>
      }
    />
  );
}
