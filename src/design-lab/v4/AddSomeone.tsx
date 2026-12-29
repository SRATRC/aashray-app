// v4 Book tab (S5b): the Add someone sheet. One phone number field at the top (WhatsApp's Add
// people sheet, oth_7e5qd). A number that finds a Mumukshu shows them as one row; a number that
// finds no one asks for the guest's name, gender and type (Medisafe's Add dependent, oth_61d7y).
// Add sits in the sheet's header, so the keyboard never covers it.
// Route: /design-lab/v4/add-someone (new person) · /design-lab/v4/add-someone?id=<id> (edit one
// already added: their details, or Remove from booking). Fake numbers only.
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ReactNode, type Ref, type ComponentRef } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  newPerson,
  personIssue,
  useDraft,
  type Draft,
  type PartyList,
  type Person,
} from './booking';
import { Choice, CircleBtn, Field, Ico, LinkBtn, Press, Txt, haptic } from './kit';
import { R, useLook } from './look';
import { groupPhone, lookupMumukshu, member, savedPeople } from './mock';
import { nav } from './nav';

const digits = (t: string) => t.replace(/\D/g, '').slice(0, 10);
// The common answers first.
const TYPES: Exclude<Person['guestType'], ''>[] = ['Family', 'Friend', 'Driver', 'VIP'];
type Saved = (typeof savedPeople)[number];

/** A saved person as a new person on the booking. They start with the room you picked. */
export function savedPerson(s: Saved, from: Person): Person {
  return newPerson({
    id: s.id,
    phone: s.phone,
    name: s.name,
    gender: s.gender,
    guestType: s.guestType,
    room: from.room,
    floor: from.floor,
  });
}

/** "MJ" for Meera Joshi; empty for a guest with no name yet (the circle shows a person icon). */
export function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export function AddSomeoneSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <EditSheet id={id} /> : <NewSheet />;
}

/* ───────────── a new person ───────────── */

function NewSheet() {
  const L = useLook();
  const d = useDraft();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [gender, setGender] = useState<Person['gender']>('');
  const [guestType, setGuestType] = useState<Person['guestType']>('');
  const nameRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Set by the first Add: a double tap must not add the same person twice.
  const added = useRef(false);

  const full = phone.length === 10;
  const own = full && phone === digits(member.phone);
  const onBooking = full && [...d.mumukshus, ...d.guests].some((p) => digits(p.phone) === phone);
  const saved = full ? savedPeople.find((s) => s.phone === phone) : undefined;
  const found = full && !saved ? lookupMumukshu(phone) : null;
  const error = own
    ? 'This is your number. You are on the list already.'
    : onBooking
      ? 'Already on this booking.'
      : null;
  const asGuest = full && !error && !saved && !found;
  const can = full && !error;

  const add = () => {
    if (!can || added.current) return;
    added.current = true;
    const s = useDraft.getState();
    const base = { room: s.self.room, floor: s.self.floor };
    if (saved) {
      s.set({ [saved.list]: [...s[saved.list], savedPerson(saved, s.self)] } as Partial<Draft>);
    } else if (found) {
      s.set({ mumukshus: [...s.mumukshus, newPerson({ phone, name: found, ...base })] });
    } else {
      // A guest can be added with details missing. Who's coming then names what is missing,
      // and Review stays off until it is filled in.
      s.set({
        guests: [...s.guests, newPerson({ phone, name: name.trim(), gender, guestType, ...base })],
      });
    }
    haptic.success();
    Keyboard.dismiss();
    nav.back();
  };

  return (
    <Sheet
      title="Add someone"
      action={
        <HeadBtn
          text="Add"
          on={can}
          hint={can ? undefined : (error ?? 'Enter their 10-digit phone number.')}
          onPress={add}
        />
      }>
      <Field
        label="Phone number"
        testID="Their phone number"
        accessibilityLabel="Their phone number"
        prefix="+91"
        value={groupPhone(phone)}
        onChangeText={(t) => {
          const v = digits(t);
          setPhone(v);
          if (v.length < 10 || phone.length === 10) return;
          // A full number moves on: to the name for a guest, off the keypad for a match.
          const match = savedPeople.some((s) => s.phone === v) || lookupMumukshu(v) !== null;
          if (match) Keyboard.dismiss();
          else setTimeout(() => nameRef.current?.focus(), 50);
        }}
        placeholder="10-digit mobile number"
        keyboardType="number-pad"
        // Not "telephoneNumber": iOS would offer the member's own number.
        textContentType="none"
        autoComplete="off"
        maxLength={11}
        autoFocus
        error={error}
        hint={full ? undefined : "A Mumukshu's name shows when the number matches."}
        right={full && !error ? <Ico name="checkmark-circle" size={20} color={L.ink} /> : null}
      />
      {saved || found ? (
        <FoundRow
          name={saved?.name ?? (found as string)}
          sub={saved ? saved.note : `Mumukshu · +91 ${groupPhone(phone)}`}
        />
      ) : null}
      {asGuest ? (
        <>
          <Txt testID="Not found" v="caption" style={{ paddingHorizontal: 4, marginTop: -8 }}>
            No Mumukshu with this number. Add them as a guest.
          </Txt>
          <GuestFields
            nameRef={nameRef}
            name={name}
            gender={gender}
            guestType={guestType}
            onName={setName}
            onGender={setGender}
            onType={setGuestType}
          />
        </>
      ) : null}
    </Sheet>
  );
}

/* ───────────── someone already added ───────────── */

function EditSheet({ id }: { id: string }) {
  const L = useLook();
  const d = useDraft();
  const list: PartyList | null = d.guests.some((p) => p.id === id)
    ? 'guests'
    : d.mumukshus.some((p) => p.id === id)
      ? 'mumukshus'
      : null;
  const live = list ? d[list].find((p) => p.id === id) : undefined;
  // After Remove the sheet slides away showing the person it was opened for, not an empty state.
  const last = useRef(live);
  if (live) last.current = live;
  const p = live ?? last.current;
  const [kind] = useState(list);

  if (!p || !kind) {
    return (
      <Sheet
        title="Not on this booking"
        action={<HeadBtn text="Done" on onPress={() => nav.back()} />}>
        <Txt v="sub">This person is no longer on the booking.</Txt>
      </Sheet>
    );
  }
  const patch = (x: Partial<Person>) => {
    if (live) d.patchPerson(kind, id, x);
  };
  const issue = live ? personIssue(kind, p, d[kind]) : null;
  const title = p.name.trim() || 'New guest';
  return (
    <Sheet title={title} action={<HeadBtn text="Done" on onPress={() => nav.back()} />}>
      {issue ? (
        <View
          testID="Person issue"
          style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 4 }}>
          <Ico name="alert-circle" size={16} color={L.danger} />
          <Txt v="caption" c="danger" style={{ flex: 1 }}>
            {issue}
          </Txt>
        </View>
      ) : null}
      <Field
        label="Phone number"
        testID="Their phone number"
        accessibilityLabel="Their phone number"
        prefix="+91"
        value={groupPhone(p.phone)}
        locked
        hint="To use another number, remove them and add the number again."
      />
      {kind === 'mumukshus' ? (
        <FoundRow name={p.name} sub={`Mumukshu · +91 ${groupPhone(p.phone)}`} />
      ) : (
        <GuestFields
          name={p.name}
          gender={p.gender}
          guestType={p.guestType}
          autoFocusName={!p.name.trim()}
          onName={(t) => patch({ name: t })}
          onGender={(g) => patch({ gender: g })}
          onType={(t) => patch({ guestType: t })}
        />
      )}
      <View style={{ alignItems: 'flex-start' }}>
        <LinkBtn
          text="Remove from booking"
          color={L.danger}
          onPress={() => {
            if (!live) return;
            haptic.light();
            Keyboard.dismiss();
            d.removePerson(kind, id);
            nav.back();
          }}
        />
      </View>
    </Sheet>
  );
}

/* ───────────── parts ───────────── */

/** The sheet's frame: close on the left, the title, the one action on the right. */
function Sheet({
  title,
  action,
  children,
}: {
  title: string;
  action: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    // Not collapsable: react-native-screens resizes a sheet's ScrollView when it finds one among
    // the first views, and with the header flattened the ScrollView landed over it (iOS 26).
    <View testID="Add someone sheet" collapsable={false} style={{ flex: 1 }}>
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
          {title}
        </Txt>
        {action}
      </View>
      <ScrollView
        testID="Add someone scroll"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 8,
          paddingBottom: insets.bottom + 24,
          gap: 20,
        }}>
        {children}
      </ScrollView>
    </View>
  );
}

/** The header's action: ink when it can go, grey and inert when it cannot. Its text is its id. */
function HeadBtn({
  text,
  on,
  hint,
  onPress,
}: {
  text: string;
  on: boolean;
  hint?: string;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      label={text}
      hint={hint}
      disabled={!on}
      // No handler while off, so nothing (a screen reader, the replay) can call it.
      onPress={on ? onPress : undefined}
      hitSlop={4}
      style={{
        height: 40,
        minWidth: 72,
        paddingHorizontal: 18,
        borderRadius: R.pill,
        borderCurve: 'continuous',
        backgroundColor: on ? L.ink : L.fill,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Txt v="button" color={on ? '#FFFFFF' : L.ink3}>
        {text}
      </Txt>
    </Press>
  );
}

/** The person a number found, as one row. */
function FoundRow({ name, sub }: { name: string; sub: string }) {
  const L = useLook();
  return (
    <View
      testID="Found person"
      accessible
      accessibilityLabel={`${name}, ${sub}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        padding: 14,
        marginTop: -6,
        borderRadius: R.card,
        borderCurve: 'continuous',
        backgroundColor: L.card,
      }}>
      <Circle name={name} />
      <View style={{ flex: 1 }}>
        <Txt v="body" style={{ fontFamily: L.sansMedium }} numberOfLines={1}>
          {name}
        </Txt>
        <Txt v="caption" numberOfLines={1}>
          {sub}
        </Txt>
      </View>
      <Ico name="checkmark-circle" size={22} color={L.ink} />
    </View>
  );
}

/** The initials circle, or a person icon while there is no name. */
export function Circle({ name }: { name: string }) {
  const L = useLook();
  const ini = initialsOf(name);
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: R.pill,
        backgroundColor: L.fill,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {ini ? (
        <Txt v="caption" c="ink" style={{ fontFamily: L.sansMedium }}>
          {ini}
        </Txt>
      ) : (
        <Ico name="person-outline" size={18} color={L.ink2} />
      )}
    </View>
  );
}

/**
 * A guest's name, gender and type. Gender is the sheet's one pair of pills; the type is a list
 * of radio rows (four words do not fit a row of pills, and a second sheet must not stack).
 */
function GuestFields({
  nameRef,
  name,
  gender,
  guestType,
  autoFocusName,
  onName,
  onGender,
  onType,
}: {
  nameRef?: Ref<ComponentRef<typeof TextInput>>;
  name: string;
  gender: Person['gender'];
  guestType: Person['guestType'];
  autoFocusName?: boolean;
  onName: (t: string) => void;
  onGender: (g: Person['gender']) => void;
  onType: (t: Person['guestType']) => void;
}) {
  const L = useLook();
  return (
    <>
      <Field
        label="Full name"
        testID="Their full name"
        accessibilityLabel="Their full name"
        inputRef={nameRef}
        value={name}
        onChangeText={onName}
        placeholder="As on their ID"
        autoCapitalize="words"
        autoCorrect={false}
        autoFocus={autoFocusName}
        // Not "name": iOS would offer the member's own name.
        textContentType="none"
        autoComplete="off"
        returnKeyType="done"
      />
      <Choice
        label="Gender"
        options={[
          { key: 'M', text: 'Male' },
          { key: 'F', text: 'Female' },
        ]}
        value={gender || null}
        onChange={(g) => {
          Keyboard.dismiss();
          onGender(g);
        }}
      />
      <View style={{ gap: 8 }}>
        <Txt v="caption" style={{ paddingHorizontal: 4 }}>
          Guest type
        </Txt>
        <View
          style={{
            backgroundColor: L.card,
            borderRadius: R.card,
            borderCurve: 'continuous',
            overflow: 'hidden',
          }}>
          {TYPES.map((t, k) => {
            const on = guestType === t;
            return (
              <Pressable
                key={t}
                testID={t}
                accessibilityRole="radio"
                accessibilityLabel={t}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic.select();
                  Keyboard.dismiss();
                  onType(t);
                }}
                style={{
                  borderTopWidth: k ? StyleSheet.hairlineWidth : 0,
                  borderTopColor: L.hair,
                }}>
                {/* The children form: this app's NativeWind interop drops a style function. */}
                {({ pressed }) => (
                  <View
                    style={{
                      minHeight: 52,
                      paddingHorizontal: 16,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      backgroundColor: pressed ? L.fill : L.card,
                    }}>
                    <Txt v="body" style={{ flex: 1, fontFamily: L.sansMedium }}>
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
    </>
  );
}
