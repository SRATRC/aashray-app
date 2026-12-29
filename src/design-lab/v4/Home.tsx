// Home: brand hero (greeting + money owed) → today's thought with Guruji riding the hero
// edge, first, where the old app had its banner → next-up cards (none when nothing is
// booked) → at the centre → follow us. The tab bar is the system's (see the (tabs) layout);
// the member card is its own tab.
// ?show=empty|loading|error. Default has a pending payment. Lab only: ?scroll=<y> opens
// scrolled, ?quote=<n>|long picks the thought.
import { useIsFocused, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useLayoutEffect, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  FadeIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Backdrop, SOFT } from './Backdrop';
import { QuickAddChip, quickAdd, resetQuickAdds, useQuickAdded } from './QuickAdd';
import { CardFab, FAB_SPACE } from './Tabs';
import { setHidden } from './bookingsStore';
import { Btn, Ico, ObjectSlot, Press, Txt, haptic, type IcoName, Bars } from './kit';
import { R, shadowCard, useLook } from './look';
import {
  LONGEST_QUOTE,
  centreLinks,
  member,
  pending,
  useSession,
  socials,
  todaysThought,
  upcoming,
  type Upcoming,
} from './mock';
import { nav } from './nav';

type HomeState = 'default' | 'empty' | 'loading' | 'error';

const CARD_H = 236; // spotlight card and its skeleton share one height
export const RIDE = 84; // how far the thought card rides up into the hero
// The hero fades into the page from inside its last row down to its bottom edge.
export const FADE = RIDE + 24 + 56;
// Eased at both ends so neither shows a line, and solid page colour for the last few points.
export const FADE_STOPS: [number, number][] = [
  [0, 0],
  [0.14, 0.06],
  [0.29, 0.22],
  [0.43, 0.43],
  [0.57, 0.65],
  [0.71, 0.84],
  [0.86, 0.97],
  [0.95, 1],
  [1, 1],
];

export default function Home() {
  const p = useLocalSearchParams<{
    show?: string;
    scroll?: string;
    name?: string;
    quote?: string;
    meals?: string;
  }>();
  // `?meals=0` starts the one-tap offer over each time it opens, so it can be shown again
  // without reloading the app.
  useLayoutEffect(() => {
    if (p.meals === '0') resetQuickAdds();
  }, [p.meals]);
  return (
    <HomeScreen
      key={`${p.show}-${p.scroll}-${p.name}-${p.quote}-${p.meals}`}
      start={(p.show as HomeState) || 'default'}
      scrollTo={Number(p.scroll) || 0}
      name={p.name}
      offerMeals={p.meals === '0'}
      quote={p.quote === 'long' ? LONGEST_QUOTE : p.quote ? Number(p.quote) : undefined}
    />
  );
}

function HomeScreen({
  start,
  scrollTo,
  name,
  quote,
  offerMeals,
}: {
  start: HomeState;
  scrollTo: number;
  /** Set when arriving from sign-up, so the greeting is the new member's. */
  name?: string;
  quote?: number;
  /** Lab switch `?meals=0`: the next stay has no meals yet, so its chip offers them in one tap. */
  offerMeals?: boolean;
}) {
  const L = useLook();
  // The card tab shows whoever signed in.
  useEffect(() => {
    useSession.setState({ name });
  }, [name]);
  const first = name ? name.split(' ')[0] : member.first;
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [state, setState] = useState<HomeState>(start);
  const [heroH, setHeroH] = useState(380);
  const focused = useIsFocused();

  // Once the hero scrolls away, a page-coloured strip covers the status bar. The status
  // text is dark throughout: the blush hero is light too.
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.set(e.contentOffset.y);
  });
  const edge = heroH - insets.top - 24;
  const scrim = useAnimatedStyle(() => ({
    opacity: interpolate(y.get(), [edge - 40, edge], [0, 1], 'clamp'),
  }));

  const showPending = state === 'default';

  const ref = useAnimatedRef<Animated.ScrollView>();
  useEffect(() => {
    if (!scrollTo) return;
    const t = setTimeout(() => ref.current?.scrollTo({ y: scrollTo, animated: false }), 400);
    return () => clearTimeout(t);
  }, [scrollTo, ref]);

  return (
    <View style={{ flex: 1, backgroundColor: L.bg }}>
      {/* The scroll view comes first: the system tab bar tracks the first one it finds, to
          minimise on scroll and to scroll to the top when Home is tapped again. */}
      <Animated.ScrollView
        testID="Home page"
        ref={ref}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1 }}>
        {/* Brand colour above the top so a pull-down never shows a white gap. */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -winH,
            left: 0,
            right: 0,
            height: winH * 1.5,
            backgroundColor: SOFT.brand,
          }}
        />
        {/* ── hero ── */}
        <View
          onLayout={(e) => setHeroH(e.nativeEvent.layout.height)}
          style={{
            paddingTop: insets.top + 20,
            paddingHorizontal: 24,
            paddingBottom: RIDE + 24,
            gap: 24,
            overflow: 'hidden',
          }}>
          <View style={StyleSheet.absoluteFill}>
            <Backdrop soft />
            <HeroFade />
          </View>
          {/* The community's greeting is the headline (owner, 20 Oct). It breaks at its natural
              pause into two lines of about the same length, and the name finishes the second
              line in Regular and the softer ink. One text, so a long name shrinks both lines
              together and they stay the same size. */}
          <Txt
            v="greeting"
            c="onBrand"
            accessibilityRole="header"
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.75}>
            {first ? 'Jai Sadgurudev\nVandan, ' : 'Jai Sadgurudev\nVandan'}
            {first ? (
              <Txt v="greeting" c="onBrand2" style={{ fontFamily: L.sans }}>
                {first}
              </Txt>
            ) : null}
          </Txt>
          {showPending ? <PendingRow /> : null}
        </View>

        {/* ── page ── */}
        <View
          style={{
            flexGrow: 1,
            backgroundColor: L.bg,
            // iOS: the system tab bar floats over the page. Android: it sits below it, and the
            // card button floats over the page's end.
            paddingBottom: Platform.OS === 'ios' ? insets.bottom + 80 : 32 + FAB_SPACE,
            gap: 36,
          }}>
          <View style={{ marginTop: -RIDE }}>
            <ThoughtCard pick={quote} />
          </View>

          {/* Nothing booked: no section at all. The Book tab is where booking starts. Loading
              and error keep it, because then we do not know yet. */}
          {state !== 'empty' ? (
            <Section title="Coming up">
              {state === 'loading' ? <SpotlightSkeleton /> : null}
              {state === 'error' ? (
                <ErrorCard
                  onRetry={async () => {
                    await new Promise((r) => setTimeout(r, 900));
                    setState('default');
                  }}
                />
              ) : null}
              {state === 'default' ? <Spotlight offerMeals={offerMeals} /> : null}
            </Section>
          ) : null}

          <Section title="At the centre">
            <View
              style={{
                marginHorizontal: 24,
                backgroundColor: L.card,
                borderRadius: R.card,
                borderCurve: 'continuous',
                boxShadow: shadowCard,
                paddingVertical: 8,
                flexDirection: 'row',
                flexWrap: 'wrap',
              }}>
              {centreLinks.map((c) => (
                <CentreCell
                  key={c.key}
                  icon={c.icon}
                  label={c.label}
                  badge={c.key === 'payments' && showPending ? 1 : 0}
                  // S11: Payments. S13: WiFi and Menu.
                  to={CENTRE_TO[c.key]}
                />
              ))}
            </View>
          </Section>

          <Section title="Follow us" quiet>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              // Room for the circles' shadow, which the scroll view would clip.
              style={{ marginVertical: -12 }}
              contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 12, gap: 4 }}>
              {socials.map((s) => (
                <Press
                  key={s.key}
                  label={s.label}
                  style={{ alignItems: 'center', gap: 8, width: 80 }}>
                  <View
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 26,
                      backgroundColor: L.card,
                      boxShadow: shadowCard,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Ico name={s.icon} size={24} color={s.color ?? L.ink} />
                  </View>
                  <Txt v="caption" numberOfLines={1} center style={{ fontSize: 12 }}>
                    {s.label}
                  </Txt>
                </Press>
              ))}
            </ScrollView>
          </Section>
        </View>
      </Animated.ScrollView>

      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: insets.top,
            backgroundColor: L.bg,
          },
          scrim,
        ]}
      />
      <CardFab />
      {/* Only the tab on screen sets the status bar. */}
      {focused ? <Bars style="dark" /> : null}
    </View>
  );
}

/** Brand colour melting into the page, so the hero has no hard edge behind the thought card. */
export function HeroFade() {
  const L = useLook();
  return (
    <Svg
      pointerEvents="none"
      width="100%"
      height={FADE}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <Defs>
        <LinearGradient id="heroFade" x1="0" y1="0" x2="0" y2="1">
          {FADE_STOPS.map(([at, a]) => (
            <Stop key={at} offset={at} stopColor={L.bg} stopOpacity={a} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#heroFade)" />
    </Svg>
  );
}

/* ───────────── hero: money owed ───────────── */

function PendingRow() {
  const L = useLook();
  return (
    <Animated.View
      entering={FadeIn.duration(260)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        paddingLeft: 16,
        borderRadius: R.card,
        borderCurve: 'continuous',
        backgroundColor: L.glass,
      }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="headline" c="onBrand" style={{ fontVariant: ['tabular-nums'] }}>
          {pending.amount} to pay
        </Txt>
        <Txt v="caption" c="onBrand2">
          For {pending.for}
        </Txt>
      </View>
      <Press
        label="Pay"
        onPress={() => {
          haptic.light();
          // S11: Pending payments, with this payment ticked.
          nav.push({ pathname: '/design-lab/v4/pending-payments', params: { pick: pending.id } });
        }}
        style={{
          height: 44,
          paddingHorizontal: 22,
          borderRadius: R.pill,
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Txt v="button" color={L.brandInk} style={{ fontSize: 16 }}>
          Pay
        </Txt>
      </Press>
    </Animated.View>
  );
}

/* ───────────── next up ───────────── */

function useCardWidth() {
  const { width } = useWindowDimensions();
  return width - 48;
}

function Spotlight({ offerMeals }: { offerMeals?: boolean }) {
  const cardW = useCardWidth();
  const [at, setAt] = useState(0);
  const L = useLook();
  return (
    <View style={{ gap: 14 }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardW + 12}
        decelerationRate="fast"
        disableIntervalMomentum
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / (cardW + 12));
          if (i !== at) haptic.select();
          setAt(i);
        }}
        // Room for the cards' shadow (8 down, 24 blur), which the scroll view would clip.
        style={{ marginTop: -12, marginBottom: -32 }}
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingTop: 12,
          paddingBottom: 32,
          gap: 12,
        }}>
        {upcoming.map((u) => (
          <SpotlightCard
            key={u.id}
            u={u}
            width={cardW}
            offerMeals={offerMeals && u.kind === 'Stay'}
          />
        ))}
      </ScrollView>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 24,
        }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {upcoming.map((u, i) => (
            <View
              key={u.id}
              style={{
                width: i === at ? 18 : 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: i === at ? L.ink : L.hair,
              }}
            />
          ))}
        </View>
        <Press
          label="All bookings"
          onPress={() => nav.tab('/design-lab/v4/bookings')}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Txt v="sub" style={{ fontFamily: L.sansMedium }} c="ink">
            All bookings
          </Txt>
          <Ico name="chevron-forward" size={16} color={L.ink} />
        </Press>
      </View>
    </View>
  );
}

function SpotlightCard({
  u,
  width,
  offerMeals,
}: {
  u: Upcoming;
  width: number;
  offerMeals?: boolean;
}) {
  const L = useLook();
  const pay = u.status === 'Pay to confirm';
  const mealsKey = `${u.booking}:meals`;
  const mealsAdded = useQuickAdded((s) => !!s.done[mealsKey]);
  // The switch is real inside the lab: until the tap, the stay's meals are in no list (the stay
  // page, Bookings › Food); the tap books them. Without the switch this changes nothing.
  useEffect(() => {
    if (u.mealsBooking) setHidden(u.mealsBooking, !!offerMeals && !mealsAdded);
  }, [u.mealsBooking, offerMeals, mealsAdded]);
  // An extra's chip. `offer` is the one-tap state: tinted, a plus in place of the icon.
  const chip = (x: Upcoming['extras'][number], offer = false) => (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 32,
        paddingHorizontal: 12,
        borderRadius: R.pill,
        backgroundColor: offer ? L.accentTint : L.fill,
      }}>
      <Ico name={offer ? 'add' : x.icon} size={15} color={offer ? L.accent : L.ink2} />
      {/* One weight in both states: the chip keeps its width, so its neighbours never move. */}
      <Txt v="caption" color={offer ? L.accent : L.ink}>
        {x.text}
      </Txt>
    </View>
  );
  return (
    <Press
      label={`${u.kind} ${u.hero}`}
      onPress={() => nav.push(`/design-lab/v4/booking/${u.booking}`)}
      style={{
        width,
        height: CARD_H,
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
        padding: 20,
        justifyContent: 'space-between',
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Txt v="eyebrow" c="ink2">
            {u.when}
          </Txt>
          <Txt v="hero" numberOfLines={1} adjustsFontSizeToFit>
            {u.hero}
          </Txt>
          <Txt v="sub">{u.line}</Txt>
        </View>
        <ObjectSlot icon={u.icon} size={64} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {u.extras.map((x) =>
          offerMeals && x.icon === 'restaurant-outline' ? (
            <QuickAddChip
              key={x.text}
              done={mealsAdded}
              onAdd={() => quickAdd(mealsKey)}
              label={`Add meals to this stay, ${x.text}`}
              doneLabel={`${x.text}, booked`}
              filled={
                <Txt v="caption" color={L.accentInk}>
                  {x.text}
                </Txt>
              }>
              {(done) => chip(x, !done)}
            </QuickAddChip>
          ) : (
            <View key={x.text}>{chip(x)}</View>
          )
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            height: 30,
            paddingHorizontal: 12,
            borderRadius: R.pill,
            backgroundColor: pay ? L.accentTint : L.fill,
          }}>
          <Ico
            name={pay ? 'time-outline' : 'checkmark-circle'}
            size={15}
            color={pay ? L.accent : L.ink2}
          />
          <Txt v="caption" color={pay ? L.accent : L.ink2} style={{ fontFamily: L.sansMedium }}>
            {u.status}
          </Txt>
        </View>
        <Ico name="chevron-forward" size={18} color={L.ink3} />
      </View>
    </Press>
  );
}

function usePulse() {
  const still = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    o.set(withRepeat(withTiming(0.45, { duration: 800 }), -1, true));
  }, [still, o]);
  return useAnimatedStyle(() => ({ opacity: o.get() }));
}

function SpotlightSkeleton() {
  const L = useLook();
  const cardW = useCardWidth();
  const pulse = usePulse();
  const bar = (w: number, h: number) => (
    <View style={{ width: w, height: h, borderRadius: h / 2, backgroundColor: L.fill }} />
  );
  return (
    <View style={{ paddingHorizontal: 24 }} accessibilityLabel="Loading your bookings">
      <View
        style={{
          width: cardW,
          height: CARD_H,
          backgroundColor: L.card,
          borderRadius: R.card,
          borderCurve: 'continuous',
          boxShadow: shadowCard,
          padding: 20,
        }}>
        <Animated.View style={[{ flex: 1, justifyContent: 'space-between' }, pulse]}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1, gap: 12 }}>
              {bar(120, 12)}
              {bar(190, 36)}
              {bar(140, 14)}
            </View>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: L.fill }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {bar(96, 32)}
            {bar(132, 32)}
          </View>
          {bar(110, 30)}
        </Animated.View>
      </View>
    </View>
  );
}

function CardShell({ children }: { children: React.ReactNode }) {
  const L = useLook();
  return (
    <Animated.View
      entering={FadeIn.duration(260)}
      style={{
        marginHorizontal: 24,
        minHeight: CARD_H,
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
        padding: 24,
        gap: 20,
        justifyContent: 'center',
      }}>
      {children}
    </Animated.View>
  );
}

function ErrorCard({ onRetry }: { onRetry: () => Promise<void> }) {
  const L = useLook();
  const [busy, setBusy] = useState(false);
  return (
    <CardShell>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <ObjectSlot icon="cloud-offline-outline" size={64} bg={L.fill} color={L.ink2} />
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="headline">Couldn&apos;t load your bookings</Txt>
          <Txt v="sub">Check your connection. Your bookings are safe.</Txt>
        </View>
      </View>
      <Btn
        text="Try again"
        icon="refresh"
        tone="ink"
        busy={busy}
        busyText="Loading…"
        onPress={async () => {
          setBusy(true);
          await onRetry();
        }}
      />
    </CardShell>
  );
}

/* ───────────── sections ───────────── */

function Section({
  title,
  quiet,
  children,
}: {
  title: string;
  quiet?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={{ gap: 14 }}>
      <View style={{ paddingHorizontal: 24 }}>
        {quiet ? <Txt v="eyebrow">{title}</Txt> : <Txt v="section">{title}</Txt>}
      </View>
      {children}
    </View>
  );
}

const CENTRE_TO: Record<string, Href | undefined> = {
  payments: '/design-lab/v4/pending-payments',
  wifi: '/design-lab/v4/wifi',
  menu: '/design-lab/v4/menu',
  maintenance: '/design-lab/v4/maintenance',
  support: '/design-lab/v4/support',
  contact: '/design-lab/v4/contact',
};

function CentreCell({
  icon,
  label,
  badge,
  to,
}: {
  icon: IcoName;
  label: string;
  badge: number;
  to?: Href;
}) {
  const L = useLook();
  return (
    <Press
      label={label}
      onPress={() => {
        haptic.light();
        if (to) nav.push(to);
      }}
      style={{ width: '33.333%', alignItems: 'center', gap: 8, paddingVertical: 14 }}>
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          backgroundColor: L.fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Ico name={icon} size={23} color={L.ink} />
        {badge ? (
          <View
            accessibilityLabel={`${badge} to pay`}
            style={{
              position: 'absolute',
              top: -2,
              right: -4,
              minWidth: 20,
              height: 20,
              borderRadius: 10,
              paddingHorizontal: 5,
              backgroundColor: L.accent,
              borderWidth: 2,
              borderColor: L.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Txt
              v="caption"
              color={L.accentInk}
              style={{ fontSize: 11, lineHeight: 13, fontFamily: L.sansBold }}>
              {badge}
            </Txt>
          </View>
        ) : null}
      </View>
      <Txt v="caption" c="ink" style={{ fontFamily: L.sansMedium }}>
        {label}
      </Txt>
    </Press>
  );
}

/** The old banner's proportions, so the card keeps its size and nothing below it moves. */
const CARD_RATIO = 428 / 680;
// The owner's cut-out of Guruji: see-through background, robe faded out on the right.
const GURUJI = require('./assets/guruji-cutout.png');
const GURUJI_RATIO = 767 / 840;
// Full colour at his head, gone before the card edge, eased so it shows no ring.
const GLOW_STOPS: [number, number][] = [
  [0, 1],
  [0.3, 0.9],
  [0.55, 0.55],
  [0.75, 0.22],
  [0.9, 0.06],
  [1, 0],
];

/** Guruji on the left, the day's thought beside him, on a backdrop in the app's colour. */
function ThoughtCard({ pick }: { pick?: number }) {
  const L = useLook();
  const { width: winW } = useWindowDimensions();
  const w = winW - 48;
  const h = Math.round(w * CARD_RATIO);
  // Pinned bottom-left: on a long quote the card grows upward and he stays put.
  const ph = Math.round(h * 0.84);
  const pw = Math.round(ph * GURUJI_RATIO);
  const px = -10;
  // The glow sits on his head and moves with the photo, not with the card.
  const rx = pw * 0.85;
  const ry = ph * 0.8;
  const t = todaysThought(pick);
  return (
    <View
      accessible
      accessibilityLabel={`Today's thought. ${t.quote}. ${t.author}`}
      style={{
        marginHorizontal: 24,
        backgroundColor: L.photoBase,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
      }}>
      <View
        style={{
          minHeight: h,
          borderRadius: R.card,
          borderCurve: 'continuous',
          overflow: 'hidden',
          justifyContent: 'center',
        }}>
        <Svg
          pointerEvents="none"
          width={rx * 2}
          height={ry * 2}
          style={{ position: 'absolute', left: px + pw * 0.5 - rx, bottom: ph * 0.7 - ry }}>
          <Defs>
            <RadialGradient id="gurujiGlow" cx="50%" cy="50%" r="50%">
              {GLOW_STOPS.map(([at, a]) => (
                <Stop key={at} offset={at} stopColor={L.photoGlow} stopOpacity={a} />
              ))}
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#gurujiGlow)" />
        </Svg>
        <Image
          testID="Guruji photo"
          source={GURUJI}
          style={{ position: 'absolute', left: px, bottom: 0, width: pw, height: ph }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
        <View
          style={{
            marginLeft: Math.round(w * 0.47),
            paddingRight: 18,
            paddingVertical: 20,
            gap: 8,
          }}>
          {/* Gujarati: the Latin fonts have no Gujarati glyphs, so let the system face draw it. */}
          <Txt v="body" style={{ fontFamily: undefined, fontSize: 15, lineHeight: 24 }}>
            {t.quote}
          </Txt>
          <Txt v="caption" style={{ fontFamily: L.sansMedium }}>
            ~ {t.author}
          </Txt>
        </View>
      </View>
    </View>
  );
}
