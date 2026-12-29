// v4 date calendar (S4e). One month at a time, as in the iOS and Android system pickers and in
// Bookmory (oth_3gs64), TravelSpend (onb_g4vzc) and Labyrinthos (oth_5ij62): the month's name,
// previous and next arrows, and a horizontal swipe between months. The grid has the month's own
// weeks (five for October 2026, six for January 2027), and its height follows the swipe from one
// month to the next (owner, 20 Oct: six rows always left a blank week above the caption).
// Nothing scrolls up and down.
// The band between check-in and check-out never breaks: at a row end or the month's end it runs
// to the grid edge and fades out, and the next row or the next month fades it back in.
// The calendar only draws and reports taps. The booking rules live with the caller.
import { useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedRef,
  useAnimatedStyle,
  useReducedMotion,
  useScrollOffset,
  useSharedValue,
} from 'react-native-reanimated';

import { dayLabel } from './Flow';
import { Ico, Press, Txt, haptic } from './kit';
import { useLook } from './look';
import { dayKey, daysBetween, todayKey, useLab, type DayKey } from './mock';

/** Room on each side of the grid. The band's fade runs into it, so it is the fade's length. */
export const GUTTER = 16;
const CELL_H = 44;
const RING = 40; // the check-in / check-out circle
const INSET = (CELL_H - RING) / 2; // the band is as tall as the circle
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
const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const shiftMonth = (m: string, by: number) => {
  const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + by;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
const titleOf = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
/** The weeks a month spans, "2026-10" → 5. */
const rowsOf = (m: string) => {
  const y = Number(m.slice(0, 4));
  const mo = Number(m.slice(5, 7));
  const lead = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return Math.ceil((lead + count) / 7);
};
/** "#FFE4DE" → "rgba(255,228,222,0)": the same colour, see-through, for the fade's far end. */
const clear = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},0)`;
};

export type CalendarProps = {
  mode: 'range' | 'single';
  /** The first day that can be picked. The first page is its month. */
  min: DayKey;
  months?: number;
  start?: DayKey;
  end?: DayKey;
  /** Struck through: no room that night (meals: closed). Still tappable, so the caller can say why. */
  isFull?: (k: DayKey) => boolean;
  /** A dot under the day: an Utsav the member attends. */
  isDot?: (k: DayKey) => boolean;
  onPick: (k: DayKey) => void;
  /** S7: what a day is called. Unset keeps the Stay words. */
  words?: DayWords;
  testID?: string;
};

/**
 * The words a screen reader hears for a picked day. `closed` names a day from today on that can't
 * be picked yet (S7 meals: tomorrow after 11 AM); unset, every day before `min` is "Past".
 */
export type DayWords = {
  start: string;
  end: string;
  within: string;
  closed?: string;
  /** What a struck day is called (unset: "Full"). Meals: "No meals". */
  full?: string;
  /** S8: the picked day's name in single mode (unset: "Visit day"). */
  single?: string;
};
const STAY_WORDS: DayWords = { start: 'Check-in', end: 'Check-out', within: 'In your stay' };

/**
 * Opens on the start's month, or on `min`'s. The arrows and a swipe move one month; the arrows
 * grey out at the window's ends. Only the shown month and its two neighbours are drawn.
 */
export function RangeCalendar({
  mode,
  min,
  months = 13,
  start,
  end,
  isFull,
  isDot,
  onPick,
  words = STAY_WORDS,
  testID = 'Stay calendar',
}: CalendarProps) {
  const L = useLook();
  const reduce = useReducedMotion();
  const today = todayKey(useLab((s) => s.now));
  const data = Array.from({ length: months }, (_, i) => shiftMonth(min.slice(0, 7), i));
  const [page, setPage] = useState(() => {
    const at = start ? data.indexOf(start.slice(0, 7)) : -1;
    return at > 0 ? at : 0;
  });
  const [w, setW] = useState(0);
  const pager = useAnimatedRef<Animated.ScrollView>();
  // The pager's height runs between the months' heights as it scrolls, on the UI thread.
  const offset = useSharedValue(0);
  useScrollOffset(pager, offset);
  const heights = data.map((m) => rowsOf(m) * CELL_H);
  const pages = data.map((_, i) => i);
  const gridStyle = useAnimatedStyle(() =>
    w <= 0 || months < 2
      ? { height: heights[page] }
      : {
          height: interpolate(offset.get() / w, pages, heights, Extrapolation.CLAMP),
        }
  );
  // The page an arrow asked for. Until the scroll lands there, the pages it passes are ignored.
  const target = useRef<number | null>(null);

  // Put the pager on the shown month once its width is known, and again if the width changes.
  // Android clamps a scroll past the content its native view holds, and the months appear in the
  // same commit as the width. So once the content is wide enough, the pager is placed again on
  // the next frame, after the native view has it (`placed`). Without this a month after the
  // first opened on a blank page.
  const placed = useRef(false);
  useLayoutEffect(() => {
    placed.current = false;
    if (w <= 0) return;
    offset.set(page * w);
    pager.current?.scrollTo({ x: page * w, animated: false });
  }, [w]); // eslint-disable-line react-hooks/exhaustive-deps
  const place = (contentW: number) => {
    if (placed.current || w <= 0 || contentW < (page + 1) * w - 1) return;
    placed.current = true;
    const x = page * w;
    requestAnimationFrame(() => pager.current?.scrollTo({ x, animated: false }));
  };

  const go = (to: number) => {
    if (to < 0 || to >= months || to === page) return;
    haptic.select();
    target.current = to;
    setPage(to);
    pager.current?.scrollTo({ x: to * w, animated: !reduce });
  };
  // A page counts only when the scroll rests exactly on it, not while it passes by.
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (w <= 0) return;
    const x = e.nativeEvent.contentOffset.x;
    const i = Math.round(x / w);
    if (Math.abs(x - i * w) > 1 || i < 0 || i >= months) return;
    if (target.current !== null) {
      if (i !== target.current) return;
      target.current = null;
    }
    if (i !== page) setPage(i);
  };

  return (
    <View testID={testID}>
      <View
        style={{
          height: 44,
          paddingLeft: GUTTER + 6,
          paddingRight: GUTTER - 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}>
        <Txt
          testID="Month title"
          v="headline"
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={{ flex: 1 }}>
          {titleOf(data[page])}
        </Txt>
        <Arrow dir="back" disabled={page === 0} onPress={() => go(page - 1)} />
        <Arrow dir="forward" disabled={page === months - 1} onPress={() => go(page + 1)} />
      </View>
      <WeekRow />
      <Animated.ScrollView
        ref={pager}
        testID="Month pager"
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        // A month is swiped as a whole: a fling never carries past the next one.
        disableIntervalMomentum
        scrollEventThrottle={16}
        // The exact width, not a rounded one. Android pages by the native width (1017 px is
        // 387.43 pt), so 387-wide months drift 0.43 pt a page from where a swipe rests. By
        // January the rest was more than 1 pt off, `settle` never took it, and the title stayed
        // on December.
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        onContentSizeChange={place}
        onScrollBeginDrag={() => {
          target.current = null;
        }}
        onScroll={settle}
        onMomentumScrollEnd={settle}
        style={gridStyle}>
        {w > 0
          ? data.map((m, i) =>
              Math.abs(i - page) <= 1 ? (
                <View
                  key={m}
                  // Only the shown month is read out; the neighbours are there for the swipe.
                  importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'}
                  accessibilityElementsHidden={i !== page}
                  style={{ width: w, height: heights[i] }}>
                  <Month
                    month={m}
                    mode={mode}
                    min={min}
                    today={today}
                    start={start}
                    end={end}
                    isFull={isFull}
                    isDot={isDot}
                    onPick={onPick}
                    words={words}
                  />
                </View>
              ) : (
                <View key={m} style={{ width: w, height: heights[i] }} />
              )
            )
          : null}
      </Animated.ScrollView>
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: L.hair }} />
    </View>
  );
}

function Arrow({
  dir,
  disabled,
  onPress,
}: {
  dir: 'back' | 'forward';
  disabled: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      label={dir === 'back' ? 'Previous month' : 'Next month'}
      disabled={disabled}
      onPress={onPress}
      scaleTo={0.9}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ico
        name={dir === 'back' ? 'chevron-back' : 'chevron-forward'}
        size={22}
        color={disabled ? L.hair : L.ink}
      />
    </Press>
  );
}

function WeekRow() {
  return (
    <View
      testID="Weekdays"
      // One label, not seven letters read one by one.
      accessible
      accessibilityLabel="Sunday to Saturday"
      style={{ height: 24, paddingHorizontal: GUTTER, flexDirection: 'row', alignItems: 'center' }}>
      {WEEK.map((d, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center' }}>
          <Txt v="caption" c="ink3">
            {d}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** The part of the band a cell draws: from its centre or its edge, and the fades past it. */
type Band = { from: 'mid' | 'edge'; to: 'mid' | 'edge'; fadeIn: boolean; fadeOut: boolean };

function Month({
  month,
  mode,
  min,
  today,
  start,
  end,
  isFull,
  isDot,
  onPick,
  words = STAY_WORDS,
}: Omit<CalendarProps, 'months' | 'testID'> & { month: string; today: DayKey }) {
  const [y, m] = month.split('-').map(Number);
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const first = dayKey(y, m, 1);
  const last = dayKey(y, m, count);
  const lastCell = lead + count - 1;
  const lastRow = Math.floor(lastCell / 7);
  const ranged = mode === 'range' && !!start && !!end && start < end;
  const name = `${MONTHS[m - 1]} ${y}`;

  const bandOf = (i: number, k: DayKey | null): Band | null => {
    if (!ranged) return null;
    const col = i % 7;
    let from: Band['from'] = 'edge';
    let to: Band['to'] = 'edge';
    if (k) {
      if (k < start! || k > end!) return null;
      if (k === start) from = 'mid';
      if (k === end) to = 'mid';
    } else if (i < lead) {
      // Before the 1st: the stay came in from last month.
      if (!(start! < first && first <= end!)) return null;
    } else if (Math.floor(i / 7) === lastRow) {
      // After the last day, on its row: the stay goes on into next month.
      if (!(start! <= last && last < end!)) return null;
    } else return null; // a wholly empty row is never banded
    return { from, to, fadeIn: from === 'edge' && col === 0, fadeOut: to === 'edge' && col === 6 };
  };
  const valueOf = (k: DayKey, full: boolean, dot: boolean, past: boolean) => {
    const v: string[] = [];
    if (mode === 'single' && k === start) v.push(words.single ?? 'Visit day');
    if (mode === 'range' && k === start) v.push(words.start);
    if (mode === 'range' && end && k === end) v.push(words.end);
    if (ranged && k > start! && k < end!) v.push(words.within);
    if (full) v.push(words.full ?? 'Full');
    if (dot) v.push('Utsav you attend');
    if (past) v.push(words.closed && k >= today ? words.closed : 'Past');
    return v.length ? v.join(', ') : undefined;
  };

  return (
    <View testID={`month ${name}`} style={{ paddingHorizontal: GUTTER }}>
      {Array.from({ length: lastRow + 1 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {Array.from({ length: 7 }, (_, c) => {
            const i = r * 7 + c;
            const d = i - lead + 1;
            const k = d >= 1 && d <= count ? dayKey(y, m, d) : null;
            const band = bandOf(i, k);
            if (!k) {
              return (
                <View key={i} style={{ flex: 1, height: CELL_H }}>
                  {band ? <Span band={band} id={`${name} cell ${i}`} /> : null}
                </View>
              );
            }
            const past = daysBetween(min, k) < 0;
            const full = !past && !!isFull?.(k);
            const dot = !!isDot?.(k);
            return (
              <Day
                key={i}
                k={k}
                past={past}
                today={k === today}
                full={full}
                dot={dot}
                dark={k === start || (mode === 'range' && !!end && k === end)}
                band={band}
                value={valueOf(k, full, dot, past)}
                onPick={onPick}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** One cell's piece of the band, with its fade into the gutter at a row's ends. */
function Span({ band, id }: { band: Band; id: string }) {
  const L = useLook();
  const fade = (side: 'in' | 'out') =>
    `linear-gradient(to ${side === 'out' ? 'right' : 'left'}, ${L.brand}, ${clear(L.brand)})`;
  return (
    <>
      <View
        testID={`span ${id}`}
        style={{
          position: 'absolute',
          top: INSET,
          bottom: INSET,
          left: band.from === 'mid' ? '50%' : 0,
          // One pixel past the cell's edge. Seven cells in a fractional width do not always
          // round edge to edge, and a 1 px gap showed as a white seam in the band (Android,
          // between the blank cells after 31 December). The overlap is the same colour.
          right: band.to === 'mid' ? '50%' : -StyleSheet.hairlineWidth,
          backgroundColor: L.brand,
        }}
      />
      {band.fadeOut ? (
        <View
          testID={`fade out ${id}`}
          style={{
            position: 'absolute',
            top: INSET,
            bottom: INSET,
            left: '100%',
            width: GUTTER,
            experimental_backgroundImage: fade('out'),
          }}
        />
      ) : null}
      {band.fadeIn ? (
        <View
          testID={`fade in ${id}`}
          style={{
            position: 'absolute',
            top: INSET,
            bottom: INSET,
            right: '100%',
            width: GUTTER,
            experimental_backgroundImage: fade('in'),
          }}
        />
      ) : null}
    </>
  );
}

function Day({
  k,
  past,
  today,
  full,
  dot,
  dark,
  band,
  value,
  onPick,
}: {
  k: DayKey;
  past: boolean;
  today: boolean;
  full: boolean;
  dot: boolean;
  dark: boolean;
  band: Band | null;
  value?: string;
  onPick: (k: DayKey) => void;
}) {
  const L = useLook();
  const label = dayLabel(k);
  return (
    <View style={{ flex: 1, height: CELL_H }}>
      {band ? <Span band={band} id={label} /> : null}
      <Press
        label={label}
        value={value}
        selected={dark}
        onPress={past ? undefined : () => onPick(k)}
        disabled={past}
        scaleTo={0.92}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center' }}>
          {dark ? (
            <View
              style={{
                position: 'absolute',
                width: RING,
                height: RING,
                borderRadius: RING / 2,
                backgroundColor: L.ink,
              }}
            />
          ) : null}
          <Txt
            v="body"
            color={dark ? '#FFFFFF' : past || full ? L.ink3 : L.ink}
            style={[
              { opacity: past ? 0.5 : 1, fontVariant: ['tabular-nums'] },
              full ? { textDecorationLine: 'line-through' } : null,
              today ? { fontFamily: L.sansMedium } : null,
            ]}>
            {String(Number(k.slice(8)))}
          </Txt>
          {dot ? (
            <View
              style={{
                position: 'absolute',
                bottom: 4,
                width: 4,
                height: 4,
                borderRadius: 2,
                backgroundColor: dark ? '#FFFFFF' : L.ink2,
              }}
            />
          ) : null}
        </View>
      </Press>
    </View>
  );
}
