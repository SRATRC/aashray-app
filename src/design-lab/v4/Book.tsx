// v4 Book tab: a blush hero like Home, one Raj Sharan card riding up into it, small tiles for
// the other services, and the real upcoming Adhyayans and Utsavs as dated cards. Each flow is
// a pushed page that asks one question per step (see Flow.tsx).
// ?owner=0 hides Flat · ?status=guest hides Raj Pravas.
// S4e: the tab route now shows BookHub's BookTab (v2). This v1 BookTab is left unrouted.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { DateCalendar, FlowHead, FlowPage, rangeCaption, weekdayRange, weekdayShort } from './Flow';
import { HeroPage } from './Hero';
import { PRICE, nightsOf, rupees, stayDatesFix, useDraft } from './booking';
import { FlatRoute, FoodRoute, TravelRoute } from './flows/Flat';
import { ReviewPage } from './flows/Review';
import { StayParty } from './flows/Stay';
import { Btn, Choice, Ico, LinkBtn, ObjectSlot, Press, Txt, type IcoName } from './kit';
import { R, shadowCard, useLook } from './look';
import {
  applyLabParams,
  bookTiles,
  bookings,
  dayShort,
  daysBetween,
  member,
  shibirs,
  todayKey,
  useLab,
  utsavs,
  visibleTiles,
  type BookingType,
  type DayKey,
} from './mock';
import { nav, useNav } from './nav';

/* ───────────── the tab ───────────── */

export function BookTab() {
  const router = useNav();
  const params = useLocalSearchParams();
  const key = JSON.stringify(params);
  useEffect(() => applyLabParams(params), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const owner = useLab((s) => s.isFlatOwner);
  const status = useLab((s) => s.resStatus);
  const today = todayKey(useLab((s) => s.now));
  const { width } = useWindowDimensions();

  // The card and the rails stand for Raj Sharan, Raj Adhyayan and Raj Utsav.
  const tiles = visibleTiles(owner, status).filter(
    (t) => t.key !== 'stay' && t.key !== 'adhyayan' && t.key !== 'utsav'
  );
  const half = (width - 48 - 12) / 2;
  const nextShibirs = shibirs.filter((s) => daysBetween(today, s.end) >= 0);
  const nextUtsavs = utsavs.filter((u) => daysBetween(today, u.end) >= 0);
  const names = nextUtsavs.map((u) => u.name.replace(/ Utsav$/, ''));
  const utsavLine =
    names.length > 2
      ? `${names[0]}, ${names[1]} and more`
      : names.length === 2
        ? `${names[0]} and ${names[1]}`
        : 'Book a place at the next Utsav';

  return (
    <HeroPage
      testID="Book page"
      still
      hero={
        <View style={{ gap: 4 }}>
          <Txt v="display" c="onBrand" accessibilityRole="header">
            Book
          </Txt>
          <Txt v="sub" c="onBrand2">
            Stays, meals and more at the Research Centre
          </Txt>
        </View>
      }
      lead={<SharanCard />}>
      <View style={{ marginHorizontal: 24, flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {tiles.map((t, i) => (
          <Tile
            key={t.key}
            icon={t.icon}
            title={t.title}
            hint={t.hint}
            width={tiles.length % 2 === 1 && i === tiles.length - 1 ? undefined : half}
            onPress={() => router.push(`/design-lab/v4/book/${t.key}`)}
          />
        ))}
      </View>

      {/* A rail with nothing to show goes away, heading and all. */}
      {nextShibirs.length > 0 ? (
        <Rail
          title="Raj Adhyayan"
          caption="Join a study programme"
          onSeeAll={() => router.push('/design-lab/v4/book/adhyayan')}>
          {nextShibirs.map((s) => {
            const st = statusOf(s.id, s.spotsLeft === 0, s.spotsLeft);
            return (
              <RailCard
                key={s.id}
                title={s.title}
                when={weekdayRange(s.start, s.end)}
                caption={`${s.karta} · ${s.location}`}
                price={rupees(s.price)}
                pill={st.pill}
                onPress={() =>
                  router.push(
                    st.bookingId
                      ? `/design-lab/v4/booking/${st.bookingId}`
                      : `/design-lab/v4/book/adhyayan?id=${s.id}`
                  )
                }
              />
            );
          })}
        </Rail>
      ) : null}

      {nextUtsavs.length > 0 ? (
        <Rail
          title="Raj Utsav"
          caption={utsavLine}
          onSeeAll={() => router.push('/design-lab/v4/book/utsav')}>
          {nextUtsavs.map((u) => {
            const st = statusOf(u.id, !!u.full);
            const n = u.packages.length;
            return (
              <RailCard
                key={u.id}
                title={u.name}
                when={weekdayRange(u.start, u.end)}
                caption={`${u.location} · ${n} package${n === 1 ? '' : 's'}`}
                price={`From ${rupees(Math.min(...u.packages.map((p) => p.amount)))}`}
                pill={st.pill}
                onPress={() =>
                  router.push(
                    st.bookingId
                      ? `/design-lab/v4/booking/${st.bookingId}`
                      : `/design-lab/v4/book/utsav?id=${u.id}`
                  )
                }
              />
            );
          })}
        </Rail>
      ) : null}
    </HeroPage>
  );
}

/** The one stay card. Only its button acts: a card that is also a button hides what to press. */
function SharanCard() {
  const L = useLook();
  const router = useNav();
  return (
    <View
      testID="Raj Sharan card"
      style={{
        marginHorizontal: 24,
        padding: 20,
        gap: 16,
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="title" accessibilityRole="header" style={{ fontSize: 24, lineHeight: 30 }}>
            Raj Sharan
          </Txt>
          <Txt v="sub">A room for your dates</Txt>
        </View>
        <ObjectSlot icon="bed-outline" size={56} bg={L.brand} color={L.ink} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <FactPill icon="pricetag-outline" text={`From ${rupees(PRICE.nightNonAc)} a night`} />
        {member.credits.stay > 0 ? (
          <FactPill icon="wallet-outline" text={`${rupees(member.credits.stay)} credit`} />
        ) : null}
      </View>
      <Btn text="Choose dates" onPress={() => router.push('/design-lab/v4/book/stay')} />
    </View>
  );
}

function FactPill({ icon, text }: { icon: IcoName; text: string }) {
  const L = useLook();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 32,
        paddingHorizontal: 12,
        borderRadius: R.pill,
        backgroundColor: L.fill,
      }}>
      <Ico name={icon} size={15} color={L.ink2} />
      <Txt v="caption" c="ink">
        {text}
      </Txt>
    </View>
  );
}

/** Half width, or the full row (`width` unset) for an odd one at the end. */
function Tile({
  icon,
  title,
  hint,
  width,
  onPress,
}: {
  icon: IcoName;
  title: string;
  hint: string;
  width?: number;
  onPress: () => void;
}) {
  const L = useLook();
  const wide = width === undefined;
  return (
    <Press
      label={title}
      onPress={onPress}
      style={[
        {
          width: wide ? '100%' : width,
          minHeight: wide ? 72 : 128,
          padding: 16,
          gap: wide ? 14 : 10,
          flexDirection: wide ? 'row' : 'column',
          alignItems: wide ? 'center' : 'flex-start',
          backgroundColor: L.card,
          borderRadius: R.tile,
          borderCurve: 'continuous',
        },
        { boxShadow: shadowCard },
      ]}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: L.brand,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Ico name={icon} size={20} color={L.ink} />
      </View>
      <View style={{ flex: wide ? 1 : undefined, gap: 2 }}>
        <Txt v="headline">{title}</Txt>
        <Txt v="caption" numberOfLines={2}>
          {hint}
        </Txt>
      </View>
    </Press>
  );
}

function Rail({
  title,
  caption,
  onSeeAll,
  children,
}: {
  title: string;
  caption: string;
  onSeeAll: () => void;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ paddingHorizontal: 24 }}>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt v="title" accessibilityRole="header" style={{ fontSize: 24, lineHeight: 30 }}>
            {title}
          </Txt>
          {/* The link's own padding would pull its text in from the cards' edge. */}
          <View style={{ marginRight: -4 }}>
            <LinkBtn text="See all" label={`See all ${title}`} onPress={onSeeAll} />
          </View>
        </View>
        <Txt v="sub">{caption}</Txt>
      </View>
      <ScrollView
        testID={`${title} rail`}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={284}
        decelerationRate="fast"
        // Room for the cards' shadow (8 down, 24 blur), which the scroll view would clip.
        style={{ marginTop: -12, marginBottom: -32 }}
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingTop: 12,
          paddingBottom: 32,
          gap: 12,
        }}>
        {children}
      </ScrollView>
    </View>
  );
}

type Pill = { icon: IcoName; text: string };

/** What the member already has for an item, or how full it is. Never red, never coral. */
function statusOf(
  id: string,
  full: boolean,
  spotsLeft?: number
): { pill?: Pill; bookingId?: string } {
  const b = bookings.find(
    (x) =>
      ((x.type === 'adhyayan' && x.shibirId === id) || (x.type === 'utsav' && x.utsavId === id)) &&
      (x.status === 'confirmed' || x.status === 'waitlist')
  );
  if (b?.status === 'confirmed')
    return { pill: { icon: 'checkmark-circle', text: 'Confirmed' }, bookingId: b.id };
  if (b?.status === 'waitlist')
    return { pill: { icon: 'time-outline', text: 'Waitlisted' }, bookingId: b.id };
  if (full) return { pill: { icon: 'time-outline', text: 'Waitlist only' } };
  if (spotsLeft !== undefined && spotsLeft <= 10)
    return {
      pill: { icon: 'people-outline', text: `${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} left` },
    };
  return {};
}

function RailCard({
  title,
  when,
  caption,
  price,
  pill,
  onPress,
}: {
  title: string;
  when: string;
  caption: string;
  price: string;
  pill?: Pill;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      label={title}
      onPress={onPress}
      style={[
        {
          width: 272,
          height: 184,
          padding: 20,
          justifyContent: 'space-between',
          backgroundColor: L.card,
          borderRadius: R.card,
          borderCurve: 'continuous',
        },
        { boxShadow: shadowCard },
      ]}>
      <View style={{ gap: 4 }}>
        <Txt v="eyebrow">{when}</Txt>
        <Txt v="title" numberOfLines={2} style={{ fontSize: 24, lineHeight: 30 }}>
          {title}
        </Txt>
        <Txt v="caption" numberOfLines={1}>
          {caption}
        </Txt>
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}>
        <Txt v="headline" style={{ fontVariant: ['tabular-nums'] }}>
          {price}
        </Txt>
        {pill ? <StatusPill {...pill} /> : null}
      </View>
    </Press>
  );
}

function StatusPill({ icon, text }: Pill) {
  const L = useLook();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 30,
        paddingHorizontal: 12,
        borderRadius: R.pill,
        backgroundColor: L.fill,
      }}>
      <Ico name={icon} size={15} color={L.ink2} />
      <Txt v="caption" color={L.ink2} style={{ fontFamily: L.sansMedium }}>
        {text}
      </Txt>
    </View>
  );
}

/* ───────────── the flows ───────────── */

const FLOW_NAME: Partial<Record<BookingType, string>> = {
  stay: 'Raj Sharan',
  adhyayan: 'Raj Adhyayan',
  utsav: 'Raj Utsav',
};
const STEPS = {
  stay: ['When are you staying?', 'Who is staying?', 'Add to your stay', 'Review booking'],
  day: ['Which day are you visiting?', 'Who is visiting?', 'Add to your visit', 'Review booking'],
  adhyayan: ['Choose a shibir', 'Who is coming?', 'Add-ons', 'Review booking'],
  utsav: ['Choose an Utsav', 'Who is coming?', 'Add-ons', 'Review booking'],
};

/**
 * The pushed flow for one booking type. Raj Sharan starts at its dates; ?step=2 is who is
 * staying; 3 and 4 are placeholders. A rail card opens Raj Adhyayan or Raj Utsav at step 2
 * with `?id=`. Types the lab has not built open the placeholder.
 */
export function BookFlow() {
  const { type, id, step, ...rest } = useLocalSearchParams<{
    type: string;
    id?: string;
    step?: string;
  }>();
  const key = JSON.stringify(rest);
  useEffect(() => applyLabParams(rest), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // The Book tab's Review (S6): charges, add-ons and pay.
  if (type === 'review') return <ReviewPage />;
  const t = bookTiles.find((x) => x.key === type);
  if (!t) return <NotFound what="booking" testID="Booking not found page" />;
  // S7: My flat and meals live on the Book tab; their old links land there. S8: travel too.
  if (t.key === 'flat') return <FlatRoute />;
  if (t.key === 'food') return <FoodRoute />;
  if (t.key === 'travel') return <TravelRoute />;
  if (t.key === 'stay') {
    const n = Number(step) || 1;
    if (n === 1) return <StayDates />;
    return n === 2 ? <StayPartyStep /> : <StepStub type="stay" n={n} />;
  }
  if (t.key === 'adhyayan' || t.key === 'utsav') {
    if (id) {
      const known =
        t.key === 'adhyayan' ? shibirs.some((x) => x.id === id) : utsavs.some((x) => x.id === id);
      if (!known) return <NotFound what={t.key === 'adhyayan' ? 'shibir' : 'Utsav'} />;
      return <StepStub type={t.key} id={id} n={Number(step) || 2} />;
    }
  }
  return <Unbuilt type={t.key} />;
}

const nights = (a: DayKey, b: DayKey) => {
  const n = nightsOf(a, b);
  return `${n} night${n === 1 ? '' : 's'}`;
};
/** What the bar says about the stay's dates, once one is picked. */
function staySummary(mode: 'dates' | 'day', start?: DayKey, end?: DayKey) {
  if (!start) return null;
  if (mode === 'day') return { left: weekdayShort(start), leftSub: 'Day visit' };
  if (!end)
    return { left: weekdayShort(start), leftSub: 'Check-in', label: rangeCaption(start, end) };
  return {
    left: `${dayShort(start)} → ${dayShort(end)}`,
    leftSub: nights(start, end),
    label: rangeCaption(start, end),
  };
}

/** Raj Sharan, step 1: the dates. One list of month cards; the bar says what is picked. */
function StayDates() {
  const router = useNav();
  const begin = useDraft((s) => s.begin);
  const set = useDraft((s) => s.set);
  const start = useDraft((s) => s.start);
  const end = useDraft((s) => s.end);
  const mode = useDraft((s) => s.mode);
  useEffect(() => {
    begin('stay');
  }, [begin]);
  const now = useLab((s) => s.now);
  const day = mode === 'day';
  const today = todayKey(now);
  // Missing dates keep their prompts; a date that is picked but wrong (past, reversed,
  // malformed, e.g. after the lab clock moves) gets the validator's fix.
  const fix = day
    ? !start
      ? 'Pick your visit day'
      : stayDatesFix(true, start, undefined, today)
    : !start
      ? 'Pick a check-in date'
      : !end
        ? 'Now pick a check-out date'
        : stayDatesFix(false, start, end, today);
  return (
    <FlowPage
      testID="Stay dates page"
      title={STEPS[day ? 'day' : 'stay'][0]}
      flow="Raj Sharan"
      step={{ total: 4, at: 0 }}
      ownScroll
      summary={staySummary(mode, start, end)}
      primary={{
        text: 'Continue',
        fix,
        onPress: () =>
          router.push({
            pathname: '/design-lab/v4/book/[type]',
            params: { type: 'stay', step: '2' },
          }),
      }}>
      <DateCalendar
        mode={day ? 'single' : 'range'}
        min={today}
        start={start}
        end={day ? undefined : end}
        onChange={(s, e) => set({ start: s, end: e })}
        header={
          <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 16, gap: 24 }}>
            <FlowHead flow="Raj Sharan" title={STEPS[day ? 'day' : 'stay'][0]} />
            <Choice
              options={[
                { key: 'dates', text: 'Select dates' },
                { key: 'day', text: 'One day visit' },
              ]}
              value={mode}
              // A day visit keeps the check-in as its day and drops the check-out.
              onChange={(k) => set(k === 'day' ? { mode: k, end: undefined } : { mode: k })}
            />
            {day ? (
              <View style={{ flexDirection: 'row' }}>
                <DateField id="Visit day field" label="Visit day" value={start} active />
              </View>
            ) : (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                {/* The field the next tap fills is lifted. Keyed by it: Android keeps a view's
                    old shadow and corners when only its style changes. */}
                <DateField
                  key={!start || end ? 'in on' : 'in'}
                  id="Check-in field"
                  label="Check-in"
                  value={start}
                  active={!start || !!end}
                />
                <DateField
                  key={start && !end ? 'out on' : 'out'}
                  id="Check-out field"
                  label="Check-out"
                  value={end}
                  active={!!start && !end}
                />
              </View>
            )}
          </View>
        }
      />
    </FlowPage>
  );
}

/** Raj Sharan, step 2: who is staying, under step 1's dates. */
function StayPartyStep() {
  const mode = useDraft((s) => s.mode);
  const start = useDraft((s) => s.start);
  const end = useDraft((s) => s.end);
  const day = mode === 'day';
  return (
    <StayParty
      title={STEPS[day ? 'day' : 'stay'][1]}
      dates={staySummary(mode, start, day ? undefined : end)}
    />
  );
}

/** Display only: what is picked, and which one the next tap fills. */
function DateField({
  id,
  label,
  value,
  active,
}: {
  id: string;
  label: string;
  value?: DayKey;
  active: boolean;
}) {
  const L = useLook();
  return (
    <View
      testID={id}
      accessible
      accessibilityLabel={`${label}, ${value ? weekdayShort(value) : 'not picked'}`}
      style={[
        {
          flex: 1,
          height: 64,
          paddingHorizontal: 16,
          justifyContent: 'center',
          gap: 2,
          borderRadius: R.input,
          borderCurve: 'continuous',
          backgroundColor: active ? L.card : L.fill,
        },
        active ? { boxShadow: shadowCard } : null,
      ]}>
      <Txt v="caption">{label}</Txt>
      <Txt v="headline" c={value ? 'ink' : 'ink3'}>
        {value ? weekdayShort(value) : 'Add date'}
      </Txt>
    </View>
  );
}

/**
 * A later step that is not in the lab yet: the right question, the dashes, and what the
 * member picked so far. Continue walks on to the next placeholder; review has no action.
 */
function StepStub({
  type,
  n,
  id,
}: {
  type: 'stay' | 'adhyayan' | 'utsav';
  n: number;
  id?: string;
}) {
  const L = useLook();
  const router = useNav();
  const begin = useDraft((s) => s.begin);
  const set = useDraft((s) => s.set);
  const start = useDraft((s) => s.start);
  const end = useDraft((s) => s.end);
  const mode = useDraft((s) => s.mode);
  const shibir = type === 'adhyayan' ? shibirs.find((s) => s.id === id) : undefined;
  const utsav = type === 'utsav' ? utsavs.find((u) => u.id === id) : undefined;
  useEffect(() => {
    begin(type);
    if (type === 'adhyayan' && id) set({ shibirId: id });
    if (type === 'utsav' && id) set({ utsavId: id });
  }, [type, id, begin, set]);

  const item = shibir
    ? {
        title: shibir.title,
        when: weekdayRange(shibir.start, shibir.end),
        caption: `${shibir.karta} · ${shibir.location}`,
        away: !!shibir.away,
        full: shibir.spotsLeft === 0,
      }
    : utsav
      ? {
          title: utsav.name,
          when: weekdayRange(utsav.start, utsav.end),
          caption: utsav.location,
          away: !!utsav.away,
          full: !!utsav.full,
        }
      : null;
  // Away from the Research Centre there are no add-ons.
  const titles = (type === 'stay' ? STEPS[mode === 'day' ? 'day' : 'stay'] : STEPS[type]).filter(
    (s) => !(item?.away && s === 'Add-ons')
  );
  const at = Math.min(Math.max(n, 1), titles.length) - 1;
  const last = at === titles.length - 1;
  const summary =
    type === 'stay'
      ? staySummary(mode, start, mode === 'day' ? undefined : end)
      : item
        ? { left: item.title, leftSub: item.when }
        : null;
  const icon = bookTiles.find((x) => x.key === type)!.icon;

  return (
    <FlowPage
      testID="Step page"
      title={titles[at]}
      flow={FLOW_NAME[type]}
      step={{ total: titles.length, at }}
      summary={summary}
      note={item?.full ? `${item.title} is full. You can join the waitlist.` : null}
      primary={
        last
          ? undefined
          : {
              text: 'Continue',
              onPress: () =>
                router.push({
                  pathname: '/design-lab/v4/book/[type]',
                  params: { type, step: String(at + 2), ...(id ? { id } : {}) },
                }),
            }
      }>
      {item ? (
        <View
          testID="Picked item"
          style={{
            backgroundColor: L.card,
            borderRadius: R.card,
            borderCurve: 'continuous',
            boxShadow: shadowCard,
            padding: 20,
            gap: 4,
          }}>
          <Txt v="eyebrow">{item.when}</Txt>
          <Txt v="title" style={{ fontSize: 24, lineHeight: 30 }}>
            {item.title}
          </Txt>
          <Txt v="caption">{item.caption}</Txt>
        </View>
      ) : null}
      <View style={{ alignItems: 'center', gap: 16, paddingTop: item ? 8 : 48 }}>
        <ObjectSlot icon={icon} bg={L.brand} color={L.ink} />
        <Txt v="sub" center>
          This step isn&apos;t in the lab yet.
        </Txt>
      </View>
    </FlowPage>
  );
}

/** An id or type that does not exist: one object, two lines, one way out. No Continue. */
function NotFound({ what, testID }: { what: string; testID?: string }) {
  const L = useLook();
  return (
    <FlowPage testID={testID ?? 'Not found page'} title="Not found">
      <View style={{ alignItems: 'center', gap: 16, paddingTop: 48 }}>
        <ObjectSlot icon="search-outline" bg={L.brand} color={L.ink} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Txt v="headline" center>
            {`We can't find that ${what}`}
          </Txt>
          <Txt v="sub" center>
            It may have been removed, or the link is wrong.
          </Txt>
        </View>
        <LinkBtn text="Back to Book" onPress={backToBook} />
      </View>
    </FlowPage>
  );
}

/** Back when there is a page to go back to; a link that opened here goes to the Book tab. */
const backToBook = () => (nav.canGoBack() ? nav.back() : nav.replace('/design-lab/v4/book'));

/** A type the lab has not built: one object, two lines, one way out. */
function Unbuilt({ type, title }: { type: BookingType; title?: string }) {
  const L = useLook();
  const router = useNav();
  const t = bookTiles.find((x) => x.key === type)!;
  return (
    <FlowPage title={title ?? t.title}>
      <View style={{ alignItems: 'center', gap: 16, paddingTop: 48 }}>
        <ObjectSlot icon={t.icon} bg={L.brand} color={L.ink} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Txt v="headline" center>
            {t.hint}
          </Txt>
          <Txt v="sub" center>
            This booking isn&apos;t in the lab yet.
          </Txt>
        </View>
        <LinkBtn text="Back to Book" onPress={() => router.back()} />
      </View>
    </FlowPage>
  );
}

/** A booking the member already has (from a rail card). Its page comes with the Bookings tab. */
export function BookingStub() {
  const L = useLook();
  const router = useNav();
  const { id } = useLocalSearchParams<{ id: string }>();
  const b = bookings.find((x) => x.id === id);
  const shibir = b?.type === 'adhyayan' ? shibirs.find((s) => s.id === b.shibirId) : undefined;
  const utsav = b?.type === 'utsav' ? utsavs.find((u) => u.id === b.utsavId) : undefined;
  const title = shibir?.title ?? utsav?.name ?? 'Booking';
  const when = shibir
    ? weekdayRange(shibir.start, shibir.end)
    : utsav
      ? weekdayRange(utsav.start, utsav.end)
      : '';
  const status =
    b?.status === 'waitlist' ? 'Waitlisted' : b?.status === 'confirmed' ? 'Confirmed' : '';
  const icon = bookTiles.find((x) => x.key === b?.type)?.icon ?? 'calendar-outline';
  if (!b) return <NotFound what="booking" testID="Booking detail page" />;
  return (
    <FlowPage
      testID="Booking detail page"
      title={title}
      flow={b ? FLOW_NAME[b.type as BookingType] : undefined}
      caption={[status, when].filter(Boolean).join(' · ')}>
      <View style={{ alignItems: 'center', gap: 16, paddingTop: 48 }}>
        <ObjectSlot icon={icon} bg={L.brand} color={L.ink} />
        <Txt v="sub" center>
          This booking&apos;s page isn&apos;t in the lab yet.
        </Txt>
        <LinkBtn text="Back to Book" onPress={() => router.back()} />
      </View>
    </FlowPage>
  );
}
