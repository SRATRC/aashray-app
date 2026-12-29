// v4 party: who is on a booking. Myself, guests, or Mumukshus. Each person is a compact card
// that opens to edit and closes to one line. Raj Sharan uses it with room fields; flats (no
// Myself, no room) and Raj Adhyayan / Raj Utsav (no room) are next. Props: see PartyPicker.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode, type ComponentRef } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFlowScroll } from './Flow';
import {
  FLOOR_WORD,
  GUEST_TYPES,
  ROOM_WORD,
  isRepeatNumber,
  personIssue,
  useDraft,
  type Audience,
  type PartyList,
  type Person,
} from './booking';
import { Choice, CircleBtn, Field, Ico, LinkBtn, Press, SelectField, Txt, haptic } from './kit';
import { R, shadowCard, useLook } from './look';
import { groupPhone, lookupMumukshu, member, useSession } from './mock';
import { nav } from './nav';

/** 'stay': Room type and Floor. 'day': "Need a room?", then both on Yes. false: none. */
export type RoomMode = 'stay' | 'day' | false;
export type Who = { list: PartyList | 'self'; index: number };
export type PartyPickerProps = {
  /** Who the booking can be for, in order. One entry hides the choice. Default: all three. */
  audiences?: Audience[];
  /** With one audience: the one line that says why (a GUEST member books only for themself). */
  onlyNote?: string;
  /** The room fields on each person. Default 'stay'. */
  room?: RoomMode;
  /** More fields on each person, under the room fields (meals, a package). */
  extra?: (p: Person, patch: (x: Partial<Person>) => void, who: Who) => ReactNode;
  /** Words those fields add to a closed card's line, e.g. ["Lunch, dinner"]. */
  extraSummary?: (p: Person) => string[];
};

const ALL: Audience[] = ['self', 'guests', 'mumukshus'];
const AUDIENCE_TEXT: Record<Audience, string> = {
  self: 'Myself',
  guests: 'Guests',
  mumukshus: 'Mumukshus',
};
const AUDIENCE_NOTE: Record<Audience, string | null> = {
  self: null,
  guests: 'You book and pay for each guest.',
  mumukshus: 'Find each Mumukshu by their phone number.',
};
const ONE: Record<PartyList, string> = { guests: 'Guest', mumukshus: 'Mumukshu' };
const digits = (t: string) => t.replace(/\D/g, '').slice(0, 10);

/** What a person's room fields say on a closed card. */
function roomWords(room: RoomMode, p: Person): string[] {
  if (room === 'stay') return [ROOM_WORD[p.room], FLOOR_WORD[p.floor]];
  if (room === 'day')
    return p.needRoom === 'yes' ? [ROOM_WORD[p.room], FLOOR_WORD[p.floor]] : ['No room'];
  return [];
}

/**
 * The party for a booking: the audience choice, then a card per person. One card is open at a
 * time. Until the member touches one, the first person with something missing is open, so a
 * returning member sees closed cards and a new one sees the first form.
 */
export function PartyPicker({
  audiences = ALL,
  onlyNote,
  room = 'stay',
  extra,
  extraSummary,
}: PartyPickerProps) {
  const d = useDraft();
  const { set, addPerson, removePerson } = d;
  const audience = audiences.includes(d.audience) ? d.audience : audiences[0];
  // undefined: open the first person with something missing. A string or null: the member chose.
  const [open, setOpen] = useState<string | null | undefined>(undefined);
  const [focusId, setFocusId] = useState<string | null>(null);

  // An audience this flow does not allow (a GUEST member, a flat) falls back to the first one,
  // and a list never shows empty.
  const allowKey = audiences.join(',');
  useEffect(() => {
    const allowed = allowKey.split(',') as Audience[];
    const s = useDraft.getState();
    const a = allowed.includes(s.audience) ? s.audience : allowed[0];
    if (a !== s.audience) s.set({ audience: a });
    if (a !== 'self' && s[a].length === 0) s.addPerson(a);
  }, [allowKey]);

  const pick = (a: Audience) => {
    set({ audience: a });
    if (a !== 'self' && useDraft.getState()[a].length === 0) addPerson(a);
    setOpen(undefined);
    setFocusId(null);
  };

  const list = audience === 'self' ? null : audience;
  const people = list ? d[list] : [];
  const firstMissing = list ? (people.find((p) => personIssue(list, p, people))?.id ?? null) : null;
  const shown = open === undefined ? firstMissing : open;

  const add = () => {
    if (!list) return;
    haptic.light();
    addPerson(list);
    const xs = useDraft.getState()[list];
    const id = xs[xs.length - 1].id;
    setOpen(id);
    setFocusId(id);
  };

  return (
    <View style={{ gap: 16 }}>
      {audiences.length > 1 ? (
        <View style={{ gap: 10 }}>
          <Choice
            compact
            options={audiences.map((a) => ({ key: a, text: AUDIENCE_TEXT[a] }))}
            value={audience}
            onChange={pick}
          />
          {AUDIENCE_NOTE[audience] ? (
            <Txt v="caption" style={{ paddingHorizontal: 4 }}>
              {AUDIENCE_NOTE[audience]}
            </Txt>
          ) : null}
        </View>
      ) : onlyNote ? (
        <View
          testID="Only note"
          accessible
          accessibilityLabel={onlyNote}
          style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingHorizontal: 4 }}>
          <Ico name="information-circle-outline" size={18} />
          <Txt v="sub" style={{ flex: 1 }}>
            {onlyNote}
          </Txt>
        </View>
      ) : null}

      {!list ? (
        <SelfCard room={room} extra={extra} />
      ) : (
        <>
          {people.map((p, i) => (
            <PersonCard
              key={p.id}
              list={list}
              p={p}
              index={i}
              all={people}
              open={shown === p.id}
              autoFocus={focusId === p.id}
              room={room}
              extra={extra}
              extraSummary={extraSummary}
              onToggle={() => {
                setOpen(shown === p.id ? null : p.id);
                // A new card takes focus once; reopened, it waits for a tap.
                setFocusId(null);
              }}
              // Typing into the card that opened by itself pins it open.
              onTouch={() => (open === undefined ? setOpen(p.id) : undefined)}
              onRemove={
                people.length > 1
                  ? () => {
                      haptic.light();
                      removePerson(list, p.id);
                      if (shown === p.id) setOpen(undefined);
                    }
                  : undefined
              }
            />
          ))}
          <AddRow text={`Add another ${list === 'guests' ? 'guest' : 'Mumukshu'}`} onPress={add} />
        </>
      )}
    </View>
  );
}

const cardStyle = (L: ReturnType<typeof useLook>) =>
  ({
    backgroundColor: L.card,
    borderRadius: R.card,
    borderCurve: 'continuous',
    boxShadow: shadowCard,
  }) as const;

/** A 40 circle with the person's initials, or a person icon before they have a name. */
function Initials({ name }: { name: string }) {
  const L = useLook();
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: R.pill,
        backgroundColor: L.brand,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {letters ? (
        <Txt v="headline" style={{ fontSize: 15, lineHeight: 20 }}>
          {letters}
        </Txt>
      ) : (
        <Ico name="person-outline" size={18} color={L.ink2} />
      )}
    </View>
  );
}

/** The member themself: their name, and their room. */
function SelfCard({ room, extra }: { room: RoomMode; extra?: PartyPickerProps['extra'] }) {
  const L = useLook();
  const self = useDraft((s) => s.self);
  const setSelf = useDraft((s) => s.setSelf);
  const name = useSession((s) => s.name) ?? member.full;
  const more = extra?.(self, setSelf, { list: 'self', index: 0 });
  return (
    <View testID="Myself card" style={cardStyle(L)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
        <Initials name={name} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="headline" numberOfLines={1}>
            {name}
          </Txt>
          <Txt v="caption">You</Txt>
        </View>
      </View>
      {room || more ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 20, gap: 16 }}>
          <RoomFields room={room} p={self} patch={setSelf} />
          {more}
        </View>
      ) : null}
    </View>
  );
}

/** Room type and floor; on a day visit, whether they need a room to rest. */
function RoomFields({
  room,
  p,
  patch,
}: {
  room: RoomMode;
  p: Person;
  patch: (x: Partial<Person>) => void;
}) {
  if (!room) return null;
  // A day visit asks first; only a "Yes" gets the room's type and floor.
  const pickRoom = room === 'stay' || p.needRoom === 'yes';
  return (
    <>
      {room === 'day' ? (
        <Choice
          compact
          label="Need a room?"
          options={[
            { key: 'no', text: 'No' },
            { key: 'yes', text: 'Yes' },
          ]}
          value={p.needRoom}
          onChange={(k) => patch({ needRoom: k })}
        />
      ) : null}
      {pickRoom ? (
        <>
          <Choice
            compact
            label="Room type"
            options={[
              { key: 'nac', text: ROOM_WORD.nac },
              { key: 'ac', text: ROOM_WORD.ac },
            ]}
            value={p.room}
            onChange={(k) => patch({ room: k })}
          />
          {/* Not "Only ground floor": checked, it came 7 from a half-width pill's edge on a
              402 phone, and wraps on a 375 one. */}
          <Choice
            compact
            label="Floor"
            options={[
              { key: 'n', text: FLOOR_WORD.n },
              { key: 'SC', text: FLOOR_WORD.SC },
            ]}
            value={p.floor}
            onChange={(k) => patch({ floor: k })}
          />
        </>
      ) : null}
    </>
  );
}

/** One guest or Mumukshu: closed, a line that says who and what; open, their fields. */
function PersonCard({
  list,
  p,
  index,
  all,
  open,
  autoFocus,
  room,
  extra,
  extraSummary,
  onToggle,
  onTouch,
  onRemove,
}: {
  list: PartyList;
  p: Person;
  index: number;
  all: Person[];
  open: boolean;
  autoFocus: boolean;
  room: RoomMode;
  extra?: PartyPickerProps['extra'];
  extraSummary?: PartyPickerProps['extraSummary'];
  onToggle: () => void;
  onTouch: () => void;
  onRemove?: () => void;
}) {
  const L = useLook();
  const patchPerson = useDraft((s) => s.patchPerson);
  const { reveal } = useFlowScroll();
  const card = useRef<ComponentRef<typeof View>>(null);
  const nameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const who = `${ONE[list]} ${index + 1}`;
  const patch = (x: Partial<Person>) => {
    onTouch();
    patchPerson(list, p.id, x);
  };

  const found = list === 'mumukshus' ? lookupMumukshu(p.phone) : null;
  const name = list === 'mumukshus' ? (found ?? '') : p.name.trim();
  const issue = personIssue(list, p, all);
  const details = [
    ...(list === 'guests' && p.guestType ? [p.guestType] : []),
    ...roomWords(room, p),
    ...(extraSummary?.(p) ?? []),
  ];
  const line = issue ?? (details.length ? details.join(' · ') : `+91 ${groupPhone(p.phone)}`);
  // What a screen reader (and the replay) reads for a closed card, on one line.
  const summary = [name || who, line].join(' · ');
  const full = p.phone.length === 10;
  const repeat = isRepeatNumber(all, p);
  const phoneError = repeat
    ? 'This number is already on this booking.'
    : list === 'mumukshus' && full && !found
      ? 'No Mumukshu with this number'
      : null;

  const head = (
    <>
      <Initials name={name} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="headline" numberOfLines={1}>
          {name || who}
        </Txt>
        {open ? (
          name ? (
            <Txt v="caption">{who}</Txt>
          ) : null
        ) : (
          <Txt v="caption" c={issue ? 'danger' : 'ink2'} numberOfLines={1}>
            {line}
          </Txt>
        )}
      </View>
      <Ico name={open ? 'chevron-up' : 'chevron-down'} size={18} color={L.ink2} />
    </>
  );
  const row = { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 } as const;

  return (
    <View testID={`${who} card`} ref={card}>
      {!open ? (
        <Press
          label={who}
          value={summary}
          scaleTo={0.98}
          onPress={() => {
            onToggle();
            reveal(card.current);
          }}
          style={[cardStyle(L), row]}>
          {head}
        </Press>
      ) : (
        <View style={cardStyle(L)}>
          <Press
            label={who}
            value="Open"
            scaleTo={1}
            onPress={() => {
              Keyboard.dismiss();
              onToggle();
            }}
            style={row}>
            {head}
          </Press>
          <Animated.View
            entering={FadeIn.duration(160)}
            style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 16 }}>
            <Field
              label="Phone number"
              testID={`${who} phone number`}
              accessibilityLabel={`${who} phone number`}
              prefix="+91"
              value={groupPhone(p.phone)}
              onChangeText={(t) => {
                const v = digits(t);
                patch({ phone: v });
                if (v.length < 10 || p.phone.length === 10) return;
                // A full number moves on: to the name for a guest, off the keypad for a
                // Mumukshu so the name the number found shows.
                if (list === 'guests' && !p.name.trim()) nameRef.current?.focus();
                if (list === 'mumukshus') Keyboard.dismiss();
              }}
              placeholder="98765 43210"
              keyboardType="number-pad"
              // Not "telephoneNumber": iOS would offer the member's own number for a guest.
              textContentType="none"
              autoComplete="off"
              maxLength={11}
              autoFocus={autoFocus}
              error={phoneError}
              hint={
                list === 'mumukshus' && !full
                  ? 'Their name shows when the number matches.'
                  : undefined
              }
              right={
                full && !phoneError ? <Ico name="checkmark-circle" size={20} color={L.ink} /> : null
              }
            />
            {list === 'mumukshus' && found ? (
              // The match sits where "No Mumukshu with this number" sits, at the same size,
              // so the card does not jump when the number changes. The card's title already
              // carries the name large.
              <View
                testID={`${who} found`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 4,
                  marginTop: -10,
                }}>
                <Ico name="person-circle-outline" size={16} color={L.ink} />
                <Txt v="caption" style={{ flex: 1, color: L.ink }} numberOfLines={1}>
                  {found}
                </Txt>
              </View>
            ) : null}
            {list === 'guests' ? (
              <>
                <Field
                  label="Full name"
                  testID={`${who} name`}
                  accessibilityLabel={`${who} name`}
                  inputRef={nameRef}
                  value={p.name}
                  onChangeText={(t) => patch({ name: t })}
                  placeholder="As on their ID"
                  autoCapitalize="words"
                  autoCorrect={false}
                  // Not "name": iOS would offer the member's own name.
                  textContentType="none"
                  autoComplete="off"
                  returnKeyType="done"
                />
                <Choice
                  compact
                  label="Gender"
                  options={[
                    { key: 'M', text: 'Male' },
                    { key: 'F', text: 'Female' },
                  ]}
                  value={p.gender || null}
                  onChange={(g) => patch({ gender: g })}
                />
                <View style={{ flexDirection: 'row' }}>
                  <SelectField
                    label="Guest type"
                    value={p.guestType || undefined}
                    placeholder="Choose"
                    onPress={() => {
                      Keyboard.dismiss();
                      onTouch();
                      nav.push({ pathname: '/design-lab/v4/guest-type', params: { id: p.id } });
                    }}
                  />
                </View>
              </>
            ) : null}
            {room ? (
              <>
                <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: L.hair }} />
                <RoomFields room={room} p={p} patch={patch} />
              </>
            ) : null}
            {extra?.(p, patch, { list, index })}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: onRemove ? 'space-between' : 'flex-end',
              }}>
              {onRemove ? (
                <LinkBtn text="Remove" label={`Remove ${who}`} color={L.ink2} onPress={onRemove} />
              ) : null}
              <LinkBtn
                text="Done"
                label={`Done with ${who}`}
                onPress={() => {
                  Keyboard.dismiss();
                  onToggle();
                }}
              />
            </View>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

/** "Add another guest": a round plus that lines up with the cards' initials. */
function AddRow({ text, onPress }: { text: string; onPress: () => void }) {
  const L = useLook();
  return (
    <Press
      label={text}
      onPress={onPress}
      scaleTo={0.98}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        minHeight: 56,
      }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: R.pill,
          backgroundColor: L.fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Ico name="add" size={22} />
      </View>
      <Txt v="headline">{text}</Txt>
    </Press>
  );
}

/* ───────────── the guest type sheet ───────────── */

/**
 * A short choice, so a native sheet sized to its rows (not four pills, which do not fit a
 * card's width). Route: /design-lab/v4/guest-type?id=<guest id>.
 */
export function GuestTypeSheet() {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const guests = useDraft((s) => s.guests);
  const patchPerson = useDraft((s) => s.patchPerson);
  const i = guests.findIndex((g) => g.id === id);
  const p = i >= 0 ? guests[i] : undefined;
  const who = p?.name.trim() || (i >= 0 ? `Guest ${i + 1}` : 'your guest');
  return (
    <View
      testID="Guest type sheet"
      style={{
        paddingHorizontal: 24,
        paddingTop: 28,
        // iOS adds the home indicator's space under a sheet sized to its content.
        paddingBottom: Platform.OS === 'ios' ? 8 : insets.bottom + 16,
        gap: 20,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="title" accessibilityRole="header">
            Guest type
          </Txt>
          <Txt v="sub" numberOfLines={1}>
            {`For ${who}`}
          </Txt>
        </View>
        <CircleBtn icon="close" label="Close" onPress={() => nav.back()} />
      </View>
      <View
        style={{
          backgroundColor: L.card,
          borderRadius: R.card,
          borderCurve: 'continuous',
          overflow: 'hidden',
        }}>
        {GUEST_TYPES.map((t, k) => {
          const on = p?.guestType === t;
          return (
            <Pressable
              key={t}
              testID={t}
              accessibilityRole="radio"
              accessibilityLabel={t}
              accessibilityState={{ selected: on }}
              disabled={!p}
              onPress={() => {
                if (!p) return;
                haptic.select();
                patchPerson('guests', p.id, { guestType: t });
                nav.back();
              }}
              style={{
                borderTopWidth: k ? StyleSheet.hairlineWidth : 0,
                borderTopColor: L.hair,
              }}>
              {/* The children form: this app's NativeWind interop drops a style function. */}
              {({ pressed }) => (
                <View
                  style={{
                    minHeight: 56,
                    paddingHorizontal: 20,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    backgroundColor: pressed ? L.fill : L.card,
                  }}>
                  <Txt v="headline" style={{ flex: 1 }}>
                    {t}
                  </Txt>
                  {on ? <Ico name="checkmark" size={20} color={L.ink} /> : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
