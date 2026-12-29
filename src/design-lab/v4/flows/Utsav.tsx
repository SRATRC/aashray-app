// Raj Utsav, the Book tab's Utsav category (S9). The same page as the other categories: cards
// where one is open at a time (Utsav, Who's coming, Package), and the white bar with one action.
// - Utsav: the upcoming Utsavs with place, "Starting from ₹…" and how many packages (FetchUpcoming
//   sends the packages with amounts and no seats-left number: utsavBooking.controller.js L32-61;
//   docs §07 L256, L262).
// - Package: one choice for everyone (package, arriving by car with the car number, seva
//   preference), and "Each person" rows that change one person only (the backend takes them per
//   person: utsavBooking.helper.js L105-108). The car number is 10 characters, uppercase (docs §07
//   L263; the backend has no check, the rule is the app's).
// - A full Utsav: Join waitlist at ₹0, straight to Request Received (helper L64-148: no seats →
//   waiting). Anyone already on this Utsav blocks the whole booking, named (L258-285).
// - Review: at the Research Centre with the travel add-on and the Utsav callout; away, none.
// - Packages that go together (owner, 16 Oct: Paryushan): where the admin allows it on this Utsav
//   (`combos`), the packages are tick boxes; one that cannot join the picks is greyed with the
//   reason and the fix. The person pays for each. Needs a backend + staff panel change: the
//   backend takes one package a person (utsav_boking.model.js L46).
// Refs: research/v4-design/S9-refs.md.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';

import {
  BarBtn,
  BookBar,
  COLLAPSE_MS,
  StayCard,
  SwitchRow,
  Tick,
  WhoList,
  partyShortFix,
  peopleWord,
  whoValue,
} from '../BookHub';
import { weekdayRange } from '../Flow';
import {
  CAR_NUMBER_NOTE,
  attendees,
  carNumberOf,
  combines,
  holdOf,
  labMember,
  newUtsavPick,
  packageBlock,
  packagesWord,
  personLabel,
  picked,
  quote,
  rupees,
  useDraft,
  utsavPickOf,
  utsavProblem,
  validate,
  type UtsavChoice,
  type UtsavPick,
  ruleFor,
} from '../booking';
import { Field, Ico, Press, Txt, haptic } from '../kit';
import { useLook } from '../look';
import { SEVA, daysBetween, rangeShort, todayKey, useLab, utsavs, type UtsavInfo } from '../mock';
import { nav } from '../nav';
import { bookNow } from './Review';
import { Group, PickRow } from './SheetParts';
import { ActBtn } from './Travel';

type CardKey = 'utsav' | 'who' | 'package';

const keysOf = (x: UtsavPick) => [...x.pkgs].sort().join('+');
const samePick = (a: UtsavPick, b: UtsavPick) =>
  keysOf(a) === keysOf(b) && a.byCar === b.byCar && a.carNo === b.carNo && a.seva === b.seva;
/** Own choices kept only while they differ from everyone's. */
function tidy(shared: UtsavPick, per: Record<string, UtsavPick>): UtsavChoice {
  const kept = Object.fromEntries(Object.entries(per).filter(([, x]) => !samePick(x, shared)));
  return Object.keys(kept).length ? { shared, per: kept } : { shared };
}
const fromPrice = (u: UtsavInfo) => Math.min(...u.packages.map((k) => k.amount));
/** "Your package", "Kiran Patel’s package". */
const packageOf = (name: string) => (name === 'You' ? 'Your package' : `${name}’s package`);
/** What the car number still needs, as the member types it. */
export const carNote = (x: UtsavPick) =>
  x.byCar === 'yes' && x.carNo.length > 0 && x.carNo.length !== 10
    ? `${x.carNo.length} of 10 characters. ${CAR_NUMBER_NOTE}`
    : null;

export function UtsavBody({ guest }: { guest: boolean }) {
  const draft = useDraft();
  const { begin, set } = draft;
  useEffect(() => {
    const was = useDraft.getState().type;
    begin('utsav');
    if (was !== 'utsav') set({ start: undefined, end: undefined, utsavId: undefined });
    const s = useDraft.getState();
    if (!s.party) set({ party: { self: true } });
    if (!s.utsav) set({ utsav: { shared: newUtsavPick() } });
  }, [begin, set]);
  // With Guest status you book only for yourself (as on the other categories).
  useEffect(() => {
    const s = useDraft.getState();
    if (guest && (s.mumukshus.length || s.guests.length)) set({ mumukshus: [], guests: [] });
  }, [guest, set]);
  const now = useLab((s) => s.now);
  const credit = useLab((s) => s.stayCredit);
  const status = useLab((s) => s.resStatus);
  const today = todayKey(now);
  const list = utsavs.filter((u) => daysBetween(today, u.end) >= 0);

  const mine = draft.type === 'utsav';
  const u = mine ? list.find((x) => x.id === draft.utsavId) : undefined;
  const choice: UtsavChoice = (mine && draft.utsav) || { shared: newUtsavPick() };

  const [open, setOpen] = useState<CardKey | null>('utsav');
  const [step, setStep] = useState<string | null>(null);
  const [barH, setBarH] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const packageY = useRef(0);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopClosing = () => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
  };
  useEffect(() => stopClosing, []);
  const openCard = (k: CardKey) => {
    if (open === k) return;
    stopClosing();
    setStep(null);
    setOpen(k);
    if (k === 'utsav') scroll.current?.scrollTo({ y: 0, animated: false });
  };
  // One tap is the Utsav: its dates become the booking's; a package it does not have is cleared.
  const onPick = (x: UtsavInfo) => {
    if (closing.current) return;
    haptic.select();
    // Packages it does not have are dropped; two it does not let go together keep the first.
    const keep = (p: UtsavPick) => {
      const has = picked(x, p.pkgs).map((k) => k.key);
      return { ...p, pkgs: combines(x, has) ? has : has.slice(0, 1) };
    };
    const c = useDraft.getState().utsav ?? { shared: newUtsavPick() };
    const per = Object.fromEntries(Object.entries(c.per ?? {}).map(([id, p]) => [id, keep(p)]));
    set({
      utsavId: x.id,
      start: x.start,
      end: x.end,
      addons: {},
      utsav: tidy(keep(c.shared), per),
    });
    closing.current = setTimeout(() => {
      closing.current = null;
      setOpen('who');
    }, COLLAPSE_MS);
  };

  const people = attendees(draft);
  const multi = people.length > 1;
  const others = [...draft.mumukshus, ...draft.guests].map((p) => p.name.trim() || 'New guest');
  const onIt = draft.party?.self ?? true;
  const nobody = !onIt && others.length === 0;
  const isOwn = (id: string) => multi && !!choice.per?.[id];
  const pickOf = (id: string) => {
    const p = people.find((x) => x.id === id);
    return p ? utsavPickOf({ ...draft, utsav: choice }, p) : choice.shared;
  };
  const who = { ...labMember(credit), resStatus: status };
  const q = quote(mine ? draft : { ...draft, utsavId: undefined }, who);
  const blocked = mine && u ? validate('utsav', draft, now) : 'Choose an Utsav to continue.';
  const bad = mine && u ? utsavProblem(draft) : null;
  const badLine = bad ? ruleFor(bad.who, bad.rule) : null;
  const shortFix = !u
    ? 'Choose an Utsav'
    : nobody
      ? "Choose who's coming"
      : !blocked
        ? null
        : blocked === badLine
          ? bad?.rule === CAR_NUMBER_NOTE
            ? 'Check car number'
            : 'Choose a package'
          : (partyShortFix(draft) ?? "Edit who's coming");
  const waitAll = !blocked && q.waitlisted;
  // A full package among the picks: that one waits at no charge, the rest is paid (as seats on
  // Raj Adhyayan). Named: whose, and which package.
  const waitLine =
    !blocked && !waitAll && q.partWaitlisted
      ? q.lines.find((l) => l.section === 'utsav' && l.verdict === 'waitlist')
      : undefined;
  const waitWords = waitLine?.label.split(' · ') ?? [];
  const note =
    u && blocked && !nobody
      ? blocked
      : waitAll
        ? 'This Utsav is full. You can still book: you join the waitlist, and nothing is charged.'
        : waitLine
          ? `${waitWords[waitWords.length - 1]} is full for ${waitWords[0] === 'You' ? 'you' : waitWords[0]}. It joins the waitlist at no charge; the rest is paid now.`
          : undefined;
  // As on Raj Adhyayan: no placeholder price (owner, 20 Oct), only a real total.
  const total = !u || blocked ? '' : rupees(q.total);
  const sub = `${u ? rangeShort(u.start, u.end) : 'Choose an Utsav'} · ${people.length ? peopleWord(people.length) : 'No one yet'}`;

  // The person open in the Package card, if they are still on the booking.
  const stepIdx = step && multi ? people.findIndex((p) => p.id === step) : -1;
  const stepPerson = stepIdx >= 0 ? people[stepIdx] : null;
  useEffect(() => {
    if (!stepPerson) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(null);
      return true;
    });
    return () => sub.remove();
  }, [stepPerson]);
  const showStep = (id: string | null) => {
    setStep(id);
    scroll.current?.scrollTo({ y: Math.max(0, packageY.current - 8), animated: true });
  };
  const setShared = (x: UtsavPick) => set({ utsav: tidy(x, choice.per ?? {}) });
  const setOwn = (id: string, x: UtsavPick) => {
    const { [id]: _drop, ...rest } = choice.per ?? {};
    set({ utsav: tidy(choice.shared, samePick(x, choice.shared) ? rest : { ...rest, [id]: x }) });
  };

  const solo = people[0] ? personLabel(draft, people[0], 0) : 'You';
  const title = stepPerson
    ? packageOf(personLabel(draft, stepPerson, stepIdx))
    : multi
      ? 'Package for everyone'
      : packageOf(solo);
  const value =
    multi && choice.per
      ? 'Varies by person'
      : u && choice.shared.pkgs.length
        ? packagesWord(u, choice.shared.pkgs)
        : 'Choose a package';

  return (
    <View testID="Utsav body" style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        testID="Utsav scroll"
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingTop: 10,
          gap: 8,
          paddingBottom: barH + 12,
        }}>
        <StayCard
          id="Which Utsav"
          value={u ? u.name : 'Choose an Utsav'}
          open={open === 'utsav'}
          onOpen={() => openCard('utsav')}>
          <View testID="Utsav list" style={{ paddingBottom: 8 }}>
            {list.map((x, i) => (
              <UtsavRow
                key={x.id}
                u={x}
                on={u?.id === x.id}
                booked={!!holdOf(draft, draft.self, 'utsav', x.id)}
                first={i === 0}
                onPress={() => onPick(x)}
              />
            ))}
          </View>
        </StayCard>
        <StayCard
          id="Who's coming"
          title="Who's coming?"
          value={whoValue(onIt, others)}
          open={open === 'who'}
          onOpen={() => openCard('who')}>
          <WhoList
            guest={guest}
            onAddSomeone={() => nav.push('/design-lab/v4/add-someone')}
            onEdit={(id) => nav.push({ pathname: '/design-lab/v4/add-someone', params: { id } })}
          />
        </StayCard>
        <View onLayout={(e) => (packageY.current = e.nativeEvent.layout.y)}>
          <StayCard
            id="Package"
            title={title}
            value={value}
            open={open === 'package'}
            onOpen={() => openCard('package')}>
            {!u ? (
              <Txt v="sub" style={{ paddingHorizontal: 20, paddingBottom: 16 }}>
                Choose an Utsav first.
              </Txt>
            ) : stepPerson ? (
              <View testID="Own package" style={{ paddingBottom: 16, gap: 14 }}>
                <View
                  style={{ paddingHorizontal: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <ActBtn
                    icon="chevron-back"
                    text="Back to everyone"
                    onPress={() => showStep(null)}
                  />
                  {isOwn(stepPerson.id) ? (
                    <ActBtn
                      icon="arrow-undo-outline"
                      text="Same as everyone"
                      onPress={() => setOwn(stepPerson.id, choice.shared)}
                    />
                  ) : null}
                </View>
                <Txt testID="Own package note" v="caption" style={{ paddingHorizontal: 20 }}>
                  {isOwn(stepPerson.id)
                    ? 'Only this person differs. The others keep the shared choice.'
                    : 'Same as everyone. Change anything here for this person only.'}
                </Txt>
                <UtsavForm
                  key={stepPerson.id}
                  u={u}
                  pick={pickOf(stepPerson.id)}
                  onChange={(x) => setOwn(stepPerson.id, x)}
                />
              </View>
            ) : (
              <View style={{ paddingBottom: 16, gap: 16 }}>
                {multi ? (
                  <Txt v="caption" style={{ paddingHorizontal: 20 }}>
                    For everyone. Change one person below.
                  </Txt>
                ) : null}
                <UtsavForm u={u} pick={choice.shared} onChange={setShared} />
                {multi ? (
                  <View testID="Each person">
                    <Txt v="caption" style={{ paddingHorizontal: 20, paddingBottom: 2 }}>
                      Each person
                    </Txt>
                    {people.map((p, i) => (
                      <PersonRow
                        key={p.id}
                        name={personLabel(draft, p, i)}
                        u={u}
                        pick={pickOf(p.id)}
                        own={isOwn(p.id)}
                        rule={bad && bad.id === p.id ? bad.rule : null}
                        first={i === 0}
                        onPress={() => showStep(p.id)}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            )}
          </StayCard>
        </View>
      </ScrollView>
      <BookBar total={total} sub={sub} note={note} muted={!!blocked} onHeight={setBarH}>
        {waitAll ? (
          <BarBtn
            text="Join waitlist"
            fix={null}
            onPress={() => {
              if (!nav.hold()) return;
              bookNow(q);
              nav.pushHeld('/design-lab/v4/result?kind=received');
            }}
          />
        ) : (
          <BarBtn
            text="Review"
            shown={shortFix}
            fix={blocked}
            onPress={() =>
              nav.push({ pathname: '/design-lab/v4/book/[type]', params: { type: 'review' } })
            }
          />
        )}
      </BookBar>
    </View>
  );
}

/** One Utsav: name, dates and place, "Starting from" and the packages; a tick when picked. */
function UtsavRow({
  u,
  on,
  booked,
  first,
  onPress,
}: {
  u: UtsavInfo;
  on: boolean;
  booked: boolean;
  first: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  const dates = weekdayRange(u.start, u.end);
  const n = u.packages.length;
  const price = `Starting from ${rupees(fromPrice(u))} · ${n} ${n === 1 ? 'package' : 'packages'}`;
  const status = booked ? 'You are booked' : u.full ? 'Waitlist only' : null;
  return (
    <Press
      testID={u.name}
      label={[u.name, dates, u.location, price, status].filter(Boolean).join(', ')}
      role="radio"
      selected={on}
      scaleTo={0.99}
      onPress={onPress}
      style={{
        minHeight: 60,
        paddingHorizontal: 20,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: L.hair,
      }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="body" style={{ fontFamily: L.sansMedium }}>
          {u.name}
        </Txt>
        <Txt v="caption">
          {dates} · {u.location}
        </Txt>
        <Txt v="caption">{price}</Txt>
        {status ? (
          <Txt testID={`${u.name} status`} v="caption" c="ink" style={{ fontFamily: L.sansMedium }}>
            {status}
          </Txt>
        ) : null}
      </View>
      <Tick on={on} radio />
    </Press>
  );
}

/** The package, arriving by car and the seva preference, for everyone or one person. */
function UtsavForm({
  u,
  pick,
  onChange,
}: {
  u: UtsavInfo;
  pick: UtsavPick;
  onChange: (x: UtsavPick) => void;
}) {
  const car = pick.byCar === 'yes';
  // Where the admin lets packages go together, they are tick boxes; else one swaps for another.
  const multi = !!u.combos?.length;
  const tap = (key: string) =>
    onChange({
      ...pick,
      pkgs: !multi
        ? [key]
        : pick.pkgs.includes(key)
          ? pick.pkgs.filter((k) => k !== key)
          : picked(u, [...pick.pkgs, key]).map((k) => k.key),
    });
  return (
    <View style={{ gap: 16 }}>
      <Group flat title={multi ? 'Packages' : 'Package'} testID="Packages">
        {multi ? (
          <Txt
            testID="Combine note"
            v="caption"
            style={{ paddingHorizontal: 20, paddingBottom: 4 }}>
            {(u.combos ?? [])
              .map((c) => `${packagesWord(u, c).replace(/ \+ /g, ' and ')} can be booked together.`)
              .join(' ')}
          </Txt>
        ) : null}
        {u.packages.map((k, i) => (
          <PickRow
            key={k.key}
            title={`${k.name} package`}
            sub={[
              k.start && k.end ? rangeShort(k.start, k.end) : null,
              `${rupees(k.amount)} a person`,
              k.noStay ? 'No room' : null,
              k.full ? 'Full: waitlist at no charge' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            reason={packageBlock(u, pick.pkgs, k.key) ?? undefined}
            role={multi ? 'checkbox' : 'radio'}
            on={pick.pkgs.includes(k.key)}
            first={i === 0}
            onPress={() => tap(k.key)}
          />
        ))}
      </Group>
      <View>
        <SwitchRow
          title="Arriving by car"
          sub="Parking needs the car number."
          value={car}
          onChange={(on) => onChange({ ...pick, byCar: on ? 'yes' : 'no' })}
        />
        {car ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            <Field
              label="Car number"
              value={pick.carNo}
              onChangeText={(v) => onChange({ ...pick, carNo: carNumberOf(v) })}
              placeholder="MH01AB1234"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={20}
              hint="10 characters: letters and numbers."
              error={carNote(pick)}
            />
          </View>
        ) : null}
      </View>
      <Group flat title="Seva preference (optional)" testID="Seva">
        {SEVA.map((x, i) => (
          <PickRow
            key={x}
            title={x}
            role="radio"
            on={pick.seva === x}
            first={i === 0}
            // A second tap takes the preference off: it is optional.
            onPress={() => onChange({ ...pick, seva: pick.seva === x ? '' : x })}
          />
        ))}
      </Group>
    </View>
  );
}

/** "Package for Kiran Patel": the package, and whether it is the shared one; the rule in red. */
function PersonRow({
  name,
  u,
  pick,
  own,
  rule,
  first,
  onPress,
}: {
  name: string;
  u: UtsavInfo;
  pick: UtsavPick;
  own: boolean;
  rule: string | null;
  first: boolean;
  onPress: () => void;
}) {
  const L = useLook();
  const pkg = packagesWord(u, pick.pkgs) || 'No package';
  const car = pick.byCar === 'yes' && pick.carNo ? ` · ${pick.carNo}` : '';
  const sub = rule ? rule : own ? `Own choice · ${pkg}${car}` : 'Same as everyone';
  return (
    <Press
      testID={`Package for ${name}`}
      label={`Package for ${name}, ${sub}`}
      hint="Opens this person's choices"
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
