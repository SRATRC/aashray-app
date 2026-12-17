// v4 flow parts shared by every booking flow: the pushed page with its bottom bar, and the
// date calendar (a vertical list of month cards).
import { FlashList } from '@shopify/flash-list';
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type ComponentRef,
} from 'react';
import { StyleSheet, View } from 'react-native';
import {
  KeyboardAwareScrollView,
  KeyboardStickyView,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bars, Btn, Dashes, Ico, LinkBtn, Press, Txt, haptic } from './kit';
import { R, shadowCard, useLook } from './look';
import { dayKey, dayShort, daysBetween, todayKey, useLab, type DayKey } from './mock';
import { useNav } from './nav';

/** What the bar says is picked. Right is for money, once a step knows it. */
export type FlowSummary = {
  left: string;
  leftSub?: string;
  right?: string;
  rightSub?: string;
  /** What a screen reader reads for the row. Defaults to the parts in order. */
  label?: string;
};

/** Flow name over the step's question, and an optional fact under it. */
export function FlowHead({
  flow,
  title,
  caption,
}: {
  flow?: string;
  title: string;
  caption?: string;
}) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ gap: 4 }}>
        {flow ? <Txt v="caption">{flow}</Txt> : null}
        <Txt v="title" accessibilityRole="header">
          {title}
        </Txt>
      </View>
      {caption ? <Txt v="sub">{caption}</Txt> : null}
    </View>
  );
}

/** A rule the member broke, under the thing it is about: a red line icon and a caption. */
export function RuleLine({ text }: { text: string }) {
  const L = useLook();
  return (
    <View
      accessible
      accessibilityLabel={text}
      style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start', paddingHorizontal: 4 }}>
      <Ico name="alert-circle-outline" size={16} color={L.danger} />
      <Txt v="caption" c="danger" style={{ flex: 1 }}>
        {text}
      </Txt>
    </View>
  );
}

/** Lets a step's content ask its page to scroll something into view (a card that opened). */
const FlowScroll = createContext<{ reveal: (node: ComponentRef<typeof View> | null) => void }>({
  reveal: () => {},
});
export const useFlowScroll = () => useContext(FlowScroll);

/**
 * A pushed full screen above the tabs: Back and the step dashes, the step's question, the
 * content, and a white bar at the bottom. The bar says what is picked (`summary`), then the
 * one action. With `fix`, the action greys, says the fix, and does nothing.
 * `ownScroll`: the step brings its own scroller (and its own FlowHead); the page gives it the
 * space between the header and the bar.
 *
 * Keyboard: the bar rides on top of the keyboard (its home-indicator padding tucks behind
 * it, so the button sits 12 above the keys), and the scroller keeps the focused field 24
 * above the bar. Nothing is resized, so nothing jumps.
 */
export function FlowPage({
  title,
  flow,
  caption,
  step,
  testID,
  ownScroll,
  children,
  summary,
  primary,
  secondary,
  note,
  noteID,
  onBack,
  backOff,
  compact,
}: {
  title: string;
  flow?: string;
  caption?: string;
  step?: { total: number; at: number };
  /** Defaults to "<title> page". */
  testID?: string;
  ownScroll?: boolean;
  children?: ReactNode;
  summary?: FlowSummary | null;
  primary?: {
    text: string;
    fix?: string | null;
    busy?: boolean;
    busyText?: string;
    onPress?: () => void;
  };
  /** A link under the primary, or alone. `color` tints it (red for Cancel). */
  secondary?: { text: string; onPress: () => void; color?: string };
  /** Words, or a small visual (the time-left chip) in their place. */
  note?: ReactNode;
  /** The note's testID, when a check reads it. */
  noteID?: string;
  onBack?: () => void;
  /** Back greys and has no handler (a payment is running). */
  backOff?: boolean;
  /**
   * S6-3: a native nav bar instead of the big title (Review). The title and `caption` sit in the
   * bar: centred under a round back button on iOS (Expedia "Secure booking", Vivino checkout),
   * left-aligned after an arrow on Android (Material small top app bar). A hairline shows under
   * it once the content scrolls. `flow` is not shown.
   */
  compact?: boolean;
}) {
  const L = useLook();
  const router = useNav();
  const insets = useSafeAreaInsets();
  const bar = !!(primary || summary || note || secondary);
  // A bar with no button of its own (a lone Cancel link) sits on the page colour: a white band
  // around a link reads as an empty panel. Its hairline shows only while the content runs on
  // under it, like a native toolbar at the scroll edge.
  const bare = bar && !primary && !summary;
  const [under, setUnder] = useState(false);
  const edge = useRef({ y: 0, view: 0, content: 0 });
  const measure = (k?: 'y' | 'view' | 'content', v?: number) => {
    if (k) edge.current[k] = v ?? 0;
    const e = edge.current;
    setUnder(e.content - e.y - e.view > 2);
  };
  // The bar ends at the home indicator (or the gesture bar). A link at the bottom already has
  // 12 of its own 44-pt target under its text, so it gets no extra 12 (S6-3 item 9).
  const base = Math.max(insets.bottom, 12);
  const padB = secondary ? base : base + 12;
  // Under the keyboard the inset padding tucks behind the keys: 12 shows under the last control.
  const tuck = base;
  const [barH, setBarH] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const frame = useRef<ComponentRef<typeof View>>(null);
  const body = useRef<ComponentRef<typeof View>>(null);
  const scroll = useRef<KeyboardAwareScrollViewRef>(null);
  // Scrolls the least that shows all of `node` (its top wins when it is taller than the view).
  const reveal = (node: ComponentRef<typeof View> | null) =>
    setTimeout(() => {
      const f = frame.current;
      const b = body.current;
      if (!node || !f || !b) return;
      f.measureInWindow((_fx, fy, _fw, fh) =>
        b.measureInWindow((_bx, by) =>
          node.measureInWindow((_nx, ny, _nw, nh) => {
            const top = fy + 12;
            const bottom = fy + fh - 24;
            let delta = 0;
            if (ny < top) delta = ny - top;
            else if (ny + nh > bottom) delta = Math.min(ny + nh - bottom, ny - top);
            if (Math.abs(delta) < 2) return;
            const y0 = fy + 8 - by; // the body starts 8 into the content
            scroll.current?.scrollTo({ y: Math.max(0, y0 + delta), animated: true });
          })
        )
      );
    }, 60);
  return (
    <View testID={testID ?? `${title} page`} style={{ flex: 1, backgroundColor: L.bg }}>
      <Bars style="dark" />
      <View style={{ flex: 1 }}>
        {compact ? (
          <NavBar
            title={title}
            sub={caption}
            onBack={onBack ?? (() => router.back())}
            backOff={backOff}
            line={scrolled}
          />
        ) : (
          <View
            style={{
              paddingTop: insets.top + 8,
              paddingHorizontal: 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              // Android: a solid page-colour band, so scrolled content does not show through.
              backgroundColor: L.bg,
              zIndex: 1,
              ...(process.env.EXPO_OS === 'android' ? { paddingBottom: 8 } : null),
            }}>
            <Press
              label="Back"
              onPress={onBack ?? (() => router.back())}
              disabled={backOff}
              hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44 }}>
              <Ico name="chevron-back" size={22} color={backOff ? L.ink3 : L.ink} />
              <Txt v="headline" c={backOff ? 'ink3' : undefined}>
                Back
              </Txt>
            </Press>
            <View style={{ flex: 1, alignItems: 'flex-end', paddingRight: 8 }}>
              {step ? <Dashes total={step.total} at={step.at} /> : null}
            </View>
          </View>
        )}
        {ownScroll ? (
          <View style={{ flex: 1 }}>{children}</View>
        ) : (
          <View ref={frame} style={{ flex: 1 }}>
            <KeyboardAwareScrollView
              ref={scroll}
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24 }}
              // The bar's visible part over the keyboard, and 24 more.
              bottomOffset={Math.max(0, barH - tuck) + 24}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
              // Only a change of the value re-renders: React skips setting the same state.
              onScroll={
                compact || bare
                  ? (e) => {
                      const y = e.nativeEvent.contentOffset.y;
                      if (compact) setScrolled(y > 2);
                      if (bare) measure('y', y);
                    }
                  : undefined
              }
              onLayout={bare ? (e) => measure('view', e.nativeEvent.layout.height) : undefined}
              onContentSizeChange={bare ? (_w, h) => measure('content', h) : undefined}>
              <View ref={body} style={{ gap: 24 }}>
                {compact ? null : <FlowHead flow={flow} title={title} caption={caption} />}
                <FlowScroll value={{ reveal }}>{children}</FlowScroll>
              </View>
            </KeyboardAwareScrollView>
          </View>
        )}
        {bar ? (
          <KeyboardStickyView offset={{ closed: 0, opened: tuck }} style={{ zIndex: 1 }}>
            <View
              testID="Flow bar"
              onLayout={(e) => setBarH(Math.round(e.nativeEvent.layout.height))}
              style={{
                paddingHorizontal: 24,
                paddingTop: 12,
                paddingBottom: padB,
                gap: 12,
                backgroundColor: bare ? L.bg : L.card,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: bare && !under ? 'transparent' : L.hair,
              }}>
              {note ? (
                typeof note === 'string' ? (
                  <Txt testID={noteID} v="caption" center>
                    {note}
                  </Txt>
                ) : (
                  note
                )
              ) : null}
              {summary ? <SummaryRow {...summary} /> : null}
              {primary ? (
                <Btn
                  text={primary.text}
                  fix={primary.fix}
                  busy={primary.busy}
                  busyText={primary.busyText}
                  // A blocked button has no handler at all, not only a disabled one.
                  onPress={primary.fix ? undefined : primary.onPress}
                />
              ) : null}
              {secondary ? (
                <View style={{ alignItems: 'center' }}>
                  <LinkBtn
                    text={secondary.text}
                    onPress={secondary.onPress}
                    color={secondary.color}
                  />
                </View>
              ) : null}
            </View>
          </KeyboardStickyView>
        ) : null}
      </View>
    </View>
  );
}

/**
 * The compact nav bar (S6-3 item 1). iOS: a 44-pt round back button, the title centred over one
 * line of facts, an empty 44 on the right so the title stays centred. Android: the Material
 * small top app bar, an arrow in a 48-dp target and the title left-aligned after it.
 */
function NavBar({
  title,
  sub,
  onBack,
  backOff,
  line,
}: {
  title: string;
  sub?: string;
  onBack: () => void;
  backOff?: boolean;
  line: boolean;
}) {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const ios = process.env.EXPO_OS === 'ios';
  const ink = backOff ? L.ink3 : L.ink;
  return (
    <View
      testID="Nav bar"
      style={{
        paddingTop: insets.top + (ios ? 4 : 8),
        paddingBottom: 8,
        paddingHorizontal: ios ? 16 : 4,
        minHeight: insets.top + 60,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: L.bg,
        borderBottomWidth: StyleSheet.hairlineWidth,
        // A colour swap, not a border that comes and goes: the bar never changes height.
        borderBottomColor: line ? L.hair : L.bg,
      }}>
      <Press
        label="Back"
        onPress={onBack}
        disabled={backOff}
        scaleTo={0.94}
        style={{
          width: ios ? 44 : 48,
          height: ios ? 44 : 48,
          borderRadius: ios ? 22 : 24,
          backgroundColor: ios ? L.fill : undefined,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Ico name={ios ? 'chevron-back' : 'arrow-back'} size={ios ? 22 : 24} color={ink} />
      </Press>
      <View
        style={{
          flex: 1,
          alignItems: ios ? 'center' : 'flex-start',
          paddingHorizontal: ios ? 8 : 12,
        }}>
        <Txt
          v="headline"
          accessibilityRole="header"
          numberOfLines={1}
          style={ios ? undefined : { fontSize: 20, lineHeight: 26 }}>
          {title}
        </Txt>
        {sub ? (
          <Txt v="caption" numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
            {sub}
          </Txt>
        ) : null}
      </View>
      {ios ? <View style={{ width: 44 }} /> : null}
    </View>
  );
}

function SummaryRow({ left, leftSub, right, rightSub, label }: FlowSummary) {
  return (
    <View
      testID="Summary"
      accessible
      accessibilityLabel={label ?? [left, leftSub, right, rightSub].filter(Boolean).join(', ')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="headline" numberOfLines={1}>
          {left}
        </Txt>
        {leftSub ? <Txt v="caption">{leftSub}</Txt> : null}
      </View>
      {right ? (
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Txt v="headline" style={{ fontVariant: ['tabular-nums'] }}>
            {right}
          </Txt>
          {rightSub ? <Txt v="caption">{rightSub}</Txt> : null}
        </View>
      ) : null}
    </View>
  );
}

/* ───────────── dates ───────────── */

const MONTHS = [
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
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const monthOf = (k: DayKey) => k.slice(0, 7);
const shiftMonth = (m: string, by: number) => {
  const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + by;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
const weekday = (k: DayKey) =>
  new Date(
    Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8)))
  ).getUTCDay();

/** " 2027" for a day outside the lab's current year, else "". The year is never left out of a
 * date that could be read as this year's. */
const yearOf = (k: DayKey) => {
  const y = Number(k.slice(0, 4));
  return y === useLab.getState().now.y ? '' : ` ${y}`;
};
/** "17 October", or "20 October 2027" in another year: the label a screen reader and the replay read. */
export const dayLabel = (k: DayKey) =>
  `${Number(k.slice(8))} ${MONTHS[Number(k.slice(5, 7)) - 1]}${yearOf(k)}`;
/** "Sat 17 Oct", or "Wed 20 Oct 2027" in another year. */
export const weekdayShort = (k: DayKey) =>
  `${WEEKDAYS[weekday(k)]} ${Number(k.slice(8))} ${MONTHS[Number(k.slice(5, 7)) - 1].slice(0, 3)}${yearOf(k)}`;
/** "Sat 24 – Mon 26 Oct", or "Sat 31 Oct – Mon 2 Nov" across months. */
export function weekdayRange(a: DayKey, b: DayKey) {
  if (a === b) return weekdayShort(a);
  if (monthOf(a) === monthOf(b))
    return `${WEEKDAYS[weekday(a)]} ${Number(a.slice(8))} – ${weekdayShort(b)}`;
  return `${weekdayShort(a)} – ${weekdayShort(b)}`;
}

type Row = { kind: 'week' } | { kind: 'month'; month: string };

/**
 * The months as one vertical list of cards under a pinned weekday row. `range`: the first tap
 * sets the start, a later day sets the end, a tap on a full range starts over. `single`: one
 * day. Days before `min` cannot be picked. `header` scrolls away above the weekday row.
 * Opens at the start's month, or at `min`'s.
 */
export function DateCalendar({
  mode,
  min,
  months = 13,
  start,
  end,
  onChange,
  sameDayEnd,
  header,
}: {
  mode: 'range' | 'single';
  min: DayKey;
  /** How many month cards, from `min`'s month on. */
  months?: number;
  start?: DayKey;
  end?: DayKey;
  onChange: (start?: DayKey, end?: DayKey) => void;
  /** Range only: tapping the start again makes a one-day range (food). */
  sameDayEnd?: boolean;
  header?: ReactElement;
}) {
  const today = todayKey(useLab((s) => s.now));
  const first = monthOf(min);
  const data: Row[] = [
    { kind: 'week' },
    ...Array.from({ length: months }, (_, i) => ({
      kind: 'month' as const,
      month: shiftMonth(first, i),
    })),
  ];
  // Opens where the start is. Measured once, at mount: nothing scrolls by itself after that.
  const at = start ? data.findIndex((r) => r.kind === 'month' && r.month === monthOf(start)) : -1;

  const pick = (k: DayKey): [DayKey | undefined, DayKey | undefined] => {
    if (mode === 'single') return [k, undefined];
    if (!start || end) return [k, undefined];
    if (daysBetween(start, k) > 0) return [start, k];
    if (k === start && sameDayEnd) return [start, start];
    return [k, undefined];
  };
  const choose = (k: DayKey) => {
    const [s, e] = pick(k);
    if (s === start && e === end) return; // the check-in again: nothing changes
    haptic.select();
    onChange(s, e);
  };

  return (
    <View testID="Calendar" style={{ flex: 1 }}>
      <FlashList
        data={data}
        extraData={`${start}|${end}|${mode}|${min}|${today}`}
        keyExtractor={(r) => (r.kind === 'week' ? 'week' : r.month)}
        getItemType={(r) => r.kind}
        stickyHeaderIndices={[0]}
        initialScrollIndex={at > 1 ? at : undefined}
        initialScrollIndexParams={at > 1 ? { viewOffset: -40 } : undefined}
        // Draw every month at mount. A row FlashList has not measured counts as 200 high (the
        // weekday row is 32), and opening at a later month leaves those rows unmeasured: back
        // at the top, the fix-up left a blank gap above the head.
        drawDistance={months * 400}
        ListHeaderComponent={header}
        ListFooterComponent={<View style={{ height: 12 }} />}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) =>
          item.kind === 'week' ? (
            <WeekRow />
          ) : (
            <MonthCard
              month={item.month}
              mode={mode}
              min={min}
              today={today}
              start={start}
              end={end}
              onPick={choose}
            />
          )
        }
      />
    </View>
  );
}

function WeekRow() {
  const L = useLook();
  return (
    <View
      testID="Weekdays"
      // One label, not seven letters read one by one.
      accessible
      accessibilityLabel="Sunday to Saturday"
      style={{
        height: 32,
        paddingHorizontal: 40,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: L.bg,
      }}>
      {WEEK.map((w, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center' }}>
          <Txt v="caption" c="ink3">
            {w}
          </Txt>
        </View>
      ))}
    </View>
  );
}

type Band = { shape: 'full' | 'left' | 'right'; roundL: boolean; roundR: boolean } | null;

function MonthCard({
  month,
  mode,
  min,
  today,
  start,
  end,
  onPick,
}: {
  month: string;
  mode: 'range' | 'single';
  min: DayKey;
  today: DayKey;
  start?: DayKey;
  end?: DayKey;
  onPick: (k: DayKey) => void;
}) {
  const L = useLook();
  const [y, m] = month.split('-').map(Number);
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (DayKey | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: count }, (_, i) => dayKey(y, m, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const ranged = mode === 'range' && !!start && !!end && start !== end;

  // The strip runs unbroken between the two circles. It ends round only where a row or the
  // month card stops, and never sticks out past an end circle.
  const bandOf = (k: DayKey, di: number): Band => {
    if (!ranged) return null;
    const d = Number(k.slice(8));
    if (k === start)
      return di < 6 && d < count ? { shape: 'right', roundL: false, roundR: false } : null;
    if (k === end) return di > 0 && d > 1 ? { shape: 'left', roundL: false, roundR: false } : null;
    if (daysBetween(start!, k) > 0 && daysBetween(k, end!) > 0)
      return { shape: 'full', roundL: di === 0 || d === 1, roundR: di === 6 || d === count };
    return null;
  };
  const valueOf = (k: DayKey) => {
    if (mode === 'single') return k === start ? 'Visit day' : undefined;
    if (k === start) return 'Check-in';
    if (end && k === end) return 'Check-out';
    if (ranged && daysBetween(start!, k) > 0 && daysBetween(k, end!) > 0) return 'In your stay';
    return undefined;
  };

  return (
    <View style={{ paddingHorizontal: 24, paddingBottom: 12 }}>
      <View
        testID={`${MONTHS[m - 1]} ${y} card`}
        style={{
          backgroundColor: L.card,
          borderRadius: R.card,
          borderCurve: 'continuous',
          boxShadow: shadowCard,
          padding: 16,
          gap: 8,
        }}>
        <Txt v="headline" accessibilityRole="header" style={{ paddingHorizontal: 4 }}>
          {`${MONTHS[m - 1]} ${y}`}
        </Txt>
        <View>
          {weeks.map((wk, wi) => (
            <View key={wi} style={{ flexDirection: 'row' }}>
              {wk.map((k, di) =>
                k ? (
                  <Day
                    key={k}
                    k={k}
                    past={daysBetween(min, k) < 0}
                    today={k === today}
                    dark={k === start || (mode === 'range' && !!end && k === end)}
                    band={bandOf(k, di)}
                    value={valueOf(k)}
                    onPick={onPick}
                  />
                ) : (
                  <View key={`b${di}`} style={{ flex: 1, height: 48 }} />
                )
              )}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function Day({
  k,
  past,
  today,
  dark,
  band,
  value,
  onPick,
}: {
  k: DayKey;
  past: boolean;
  today: boolean;
  dark: boolean;
  band: Band;
  value?: string;
  onPick: (k: DayKey) => void;
}) {
  const L = useLook();
  const label = dayLabel(k);
  return (
    <View style={{ flex: 1, height: 48 }}>
      {band ? (
        <View
          // Keyed by shape: Android keeps a view's old corners when only its radius changes.
          key={`${band.shape}${band.roundL ? 'L' : ''}${band.roundR ? 'R' : ''}`}
          testID={`band ${label}`}
          style={{
            position: 'absolute',
            top: 4,
            bottom: 4,
            left: band.shape === 'right' ? '50%' : 0,
            right: band.shape === 'left' ? '50%' : 0,
            backgroundColor: L.brand,
            borderTopLeftRadius: band.roundL ? 20 : 0,
            borderBottomLeftRadius: band.roundL ? 20 : 0,
            borderTopRightRadius: band.roundR ? 20 : 0,
            borderBottomRightRadius: band.roundR ? 20 : 0,
          }}
        />
      ) : null}
      <Press
        label={label}
        value={value}
        selected={dark}
        onPress={past ? undefined : () => onPick(k)}
        disabled={past}
        scaleTo={0.92}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          {dark ? (
            <View
              style={{
                position: 'absolute',
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: L.ink,
              }}
            />
          ) : null}
          <Txt
            v="body"
            color={dark ? '#FFFFFF' : past ? L.ink3 : L.ink}
            style={[
              { opacity: past ? 0.5 : 1, fontVariant: ['tabular-nums'] },
              today ? { fontFamily: L.sansMedium } : null,
            ]}>
            {String(Number(k.slice(8)))}
          </Txt>
        </View>
      </Press>
    </View>
  );
}

/** "17 Oct → 20 Oct · 3 nights" for a range, or the prompt for what is missing. */
export function rangeCaption(start?: DayKey, end?: DayKey, unit: 'night' | 'day' = 'night') {
  const short = dayShort;
  if (!start) return 'Pick a check-in date.';
  if (!end) return `${short(start)} → pick a check-out date`;
  const n = daysBetween(start, end);
  return `${short(start)} → ${short(end)} · ${n} ${unit}${n === 1 ? '' : 's'}`;
}
