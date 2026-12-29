// Gate: photo → about you → contact → ID → address & centre → all set.
// One sheet over the living backdrop; the sheet grows for form pages. No Skip on the photo,
// Sign out on every step (both real gate screens have it).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Image, ScrollView, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop } from './Backdrop';
import { LOTUS, LotusBloom } from './Moments';
import { FloatSheet, SheetHeader, Step } from './Sheet';
import {
  Avatar,
  Btn,
  Choice,
  CircleBtn,
  Dashes,
  Field,
  Ico,
  LinkBtn,
  SelectField,
  Txt,
  haptic,
  Bars,
} from './kit';
import { settleIn, useLook } from './look';
import { groupPhone, member } from './mock';

import { images } from '@/src/constants';

// Sign-up done, a photo in: rare and good, so the mark settles in from 0.9, never from nothing.
const SETTLE = settleIn();
const SETTLE_LATE = settleIn(200);

const STEPS = ['photo', 'personal', 'contact', 'identity', 'address'] as const;
type GateStep = (typeof STEPS)[number] | 'done';
type PhotoState = 'empty' | 'uploading' | 'failed' | 'ready';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Gate() {
  const p = useLocalSearchParams<{ step?: string; name?: string; phone?: string; fail?: string }>();
  return <GateFlow key={`${p.step}-${p.fail}`} {...p} />;
}

function GateFlow(p: { step?: string; name?: string; phone?: string; fail?: string }) {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const start = (p.step as GateStep) || 'photo';
  const [step, setStep] = useState<GateStep>(start);
  const [photo, setPhoto] = useState<PhotoState>(
    start === 'photo' ? (p.fail === '1' ? 'failed' : 'empty') : 'ready'
  );
  const [pct, setPct] = useState(0);
  const name = p.name || member.full;
  const first = name.split(' ')[0];
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const at = STEPS.indexOf(step as (typeof STEPS)[number]);
  const prev = at > 0 ? STEPS[at - 1] : null;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!prev) return true; // the gate is a one-way door: back never leaves it
      setStep(prev);
      return true;
    });
    return () => sub.remove();
  }, [prev]);

  const next = () => setStep(at < STEPS.length - 1 ? STEPS[at + 1] : 'done');

  const upload = async () => {
    setPhoto('uploading');
    for (let i = 1; i <= 10; i++) {
      await wait(130);
      setPct(i * 10);
    }
    setPhoto('ready');
    haptic.success();
    await wait(650);
    setStep('personal');
  };

  if (step === 'done') return <AllSet name={name} first={first} initials={initials} />;

  const grow = step !== 'photo';

  return (
    <View style={{ flex: 1 }}>
      <Bars style="dark" />
      <Backdrop />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View
          style={{
            paddingTop: insets.top + 8,
            height: grow ? insets.top + 64 : undefined,
            flex: grow ? undefined : 1,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Image
            source={images.vvTra}
            style={{ width: grow ? 40 : 72, height: grow ? 40 : 72, tintColor: L.onBrand }}
            resizeMode="contain"
          />
        </View>

        <FloatSheet grow={grow}>
          <SheetHeader
            left={
              prev ? (
                <CircleBtn icon="chevron-back" label="Back" onPress={() => setStep(prev)} />
              ) : null
            }
            center={<Dashes total={STEPS.length} at={at} />}
            right={
              <LinkBtn
                text="Sign out"
                color={L.ink2}
                onPress={() => router.replace('/design-lab/v4/entry')}
              />
            }
          />
          {step === 'photo' ? (
            <PhotoStep state={photo} pct={pct} initials={initials} onUpload={upload} />
          ) : null}
          {step === 'personal' ? <PersonalStep name={name} onNext={next} /> : null}
          {step === 'contact' ? (
            <ContactStep phone={p.phone || '9876543210'} onNext={next} />
          ) : null}
          {step === 'identity' ? <IdentityStep startBad={p.fail === '1'} onNext={next} /> : null}
          {step === 'address' ? <AddressStep startMissing={p.fail === '1'} onNext={next} /> : null}
        </FloatSheet>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ───────────── shared page shell for form steps ───────────── */

function FormPage({
  stepKey,
  title,
  sub,
  children,
  cta,
}: {
  stepKey: string;
  title: string;
  sub: string;
  children: ReactNode;
  cta: ReactNode;
}) {
  return (
    <Step stepKey={stepKey} style={{ flex: 1 }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 16, gap: 24 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={{ gap: 8 }}>
          <Txt v="title">{title}</Txt>
          <Txt v="sub">{sub}</Txt>
        </View>
        <View style={{ gap: 12 }}>{children}</View>
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24 }}>{cta}</View>
    </Step>
  );
}

/* ───────────── 1 · photo (primer + upload) ───────────── */

const PHOTO = 112;

function PhotoStep({
  state,
  pct,
  initials,
  onUpload,
}: {
  state: PhotoState;
  pct: number;
  initials: string;
  onUpload: () => void;
}) {
  const L = useLook();
  const still = useReducedMotion();
  const has = state === 'uploading' || state === 'ready';
  return (
    <Step stepKey="photo">
      <View style={{ paddingHorizontal: 24, paddingBottom: 24, gap: 24 }}>
        {/* The photo itself, big: dashed outline until one is chosen. */}
        <View style={{ alignItems: 'center', paddingTop: 4 }}>
          {has ? (
            <View style={{ opacity: state === 'uploading' ? 0.55 : 1 }}>
              <Avatar initials={initials} size={PHOTO} />
              {state === 'ready' ? (
                <Animated.View
                  entering={still ? FadeIn.duration(150) : SETTLE}
                  style={{
                    position: 'absolute',
                    right: 2,
                    bottom: 2,
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: L.accent,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 3,
                    borderColor: L.card,
                  }}>
                  <Ico name="checkmark" size={18} color={L.accentInk} />
                </Animated.View>
              ) : null}
            </View>
          ) : (
            <View
              style={{
                width: PHOTO,
                height: PHOTO,
                borderRadius: PHOTO / 2,
                borderWidth: 2,
                borderStyle: 'dashed',
                borderColor: state === 'failed' ? L.danger : L.ink3,
                backgroundColor: L.fill,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Ico name="person" size={48} color={L.ink3} />
            </View>
          )}
        </View>

        {/* Owner's copy from the old screen, kept word for word. */}
        <View style={{ gap: 8 }}>
          <Txt v="title" center>
            Help Us Verify Your Identity
          </Txt>
          <Txt v="sub" center>
            Want Guruji to recognize you at a glance? Upload your picture and make sure he never has
            to say, &apos;Remind me who you are again!&apos;
          </Txt>
        </View>

        {state === 'failed' ? (
          <View style={{ flexDirection: 'row', gap: 6, marginTop: -8, justifyContent: 'center' }}>
            <Ico name="alert-circle" size={16} color={L.danger} />
            <Txt v="caption" c="danger" style={{ flexShrink: 1 }}>
              The upload didn&apos;t finish. Check your connection and try again.
            </Txt>
          </View>
        ) : null}

        <Btn
          text={state === 'failed' ? 'Try again' : 'Choose a photo'}
          icon={state === 'failed' ? 'refresh' : 'images-outline'}
          busy={state === 'uploading' || state === 'ready'}
          busyText={state === 'ready' ? 'Saved' : `Uploading… ${pct}%`}
          onPress={onUpload}
        />
      </View>
    </Step>
  );
}

/* ───────────── 2 · about you ───────────── */

function PersonalStep({ name: initial, onNext }: { name: string; onNext: () => void }) {
  const [name, setName] = useState(initial);
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'M' | 'F' | null>(null);
  const fix = !name.trim()
    ? 'Enter your full name'
    : !dob
      ? 'Add your date of birth'
      : !gender
        ? 'Choose your gender'
        : null;
  return (
    <FormPage
      stepKey="personal"
      title="About you"
      sub="As it is on your government ID."
      cta={<Btn text="Continue" fix={fix} onPress={onNext} />}>
      <Field label="Full name" value={name} onChangeText={setName} autoCapitalize="words" />
      <SelectField
        label="Date of birth"
        value={dob}
        placeholder="Choose a date"
        icon="calendar-outline"
        onPress={() => setDob('14 Mar 1992')}
      />
      <Choice
        label="Gender"
        value={gender}
        onChange={setGender}
        options={[
          { key: 'M', text: 'Male' },
          { key: 'F', text: 'Female' },
        ]}
      />
    </FormPage>
  );
}

/* ───────────── 3 · contact ───────────── */

function ContactStep({ phone, onNext }: { phone: string; onNext: () => void }) {
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  return (
    <FormPage
      stepKey="contact"
      title="How we reach you"
      sub="Booking confirmations and receipts go here."
      cta={
        <Btn
          text="Continue"
          fix={!email ? 'Add your email' : !valid ? 'Check your email address' : null}
          onPress={onNext}
        />
      }>
      <Field
        label="Phone number"
        value={`+91 ${groupPhone(phone)}`}
        locked
        hint="Your sign-in number."
      />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        onBlur={() => setTouched(true)}
        placeholder="name@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        error={touched && email && !valid ? 'Enter an email like name@example.com.' : null}
      />
    </FormPage>
  );
}

/* ───────────── 4 · ID ───────────── */

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const PASSPORT = /^[A-Z0-9]{6,12}$/;

function IdentityStep({ startBad, onNext }: { startBad: boolean; onNext: () => void }) {
  const [type, setType] = useState<'PAN' | 'PASSPORT' | null>(startBad ? 'PAN' : null);
  const [no, setNo] = useState(startBad ? 'ABCD1234' : '');
  const [touched, setTouched] = useState(startBad);
  const ok = type === 'PAN' ? PAN.test(no) : type === 'PASSPORT' ? PASSPORT.test(no) : false;
  const err =
    touched && no && !ok
      ? type === 'PAN'
        ? 'A PAN has 10 characters, like ABCDE1234F.'
        : 'A passport number is 6 to 12 letters and numbers.'
      : null;
  return (
    <FormPage
      stepKey="identity"
      title="Your ID"
      sub="Staff check it when you arrive at the centre."
      cta={
        <Btn
          text="Continue"
          fix={
            !type
              ? 'Choose an ID type'
              : !no
                ? 'Enter your ID number'
                : !ok
                  ? `Check your ${type === 'PAN' ? 'PAN' : 'passport'} number`
                  : null
          }
          onPress={onNext}
        />
      }>
      <Choice
        label="ID type"
        value={type}
        onChange={(k) => {
          setType(k);
          setTouched(false);
        }}
        options={[
          { key: 'PAN', text: 'PAN' },
          { key: 'PASSPORT', text: 'Passport' },
        ]}
      />
      {type ? (
        <Animated.View entering={FadeIn.duration(200)}>
          <Field
            label={type === 'PAN' ? 'PAN number' : 'Passport number'}
            value={no}
            onChangeText={(t) => setNo(t.toUpperCase().replace(/\s/g, ''))}
            onBlur={() => setTouched(true)}
            placeholder={type === 'PAN' ? 'ABCDE1234F' : 'Passport number'}
            autoCapitalize="characters"
            autoCorrect={false}
            error={err}
          />
        </Animated.View>
      ) : null}
    </FormPage>
  );
}

/* ───────────── 5 · address & centre ───────────── */

function AddressStep({ startMissing, onNext }: { startMissing: boolean; onNext: () => void }) {
  const [centre, setCentre] = useState(startMissing ? 'Mumbai' : '');
  const [address, setAddress] = useState(startMissing ? '12 Shanti Nagar, Ghatkopar East' : '');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const pinOk = /^[A-Za-z0-9\s-]{4,8}$/.test(pin);
  const fix = !centre
    ? 'Choose your centre'
    : !address.trim()
      ? 'Add your address'
      : !pin
        ? 'Add your PIN code'
        : !pinOk
          ? 'Check your PIN code'
          : null;
  return (
    <FormPage
      stepKey="address"
      title="Where you're from"
      sub="Your home address and your centre."
      cta={
        <Btn
          text="Finish"
          fix={fix}
          busy={busy}
          busyText="Saving your profile…"
          onPress={async () => {
            setBusy(true);
            await wait(900);
            setBusy(false);
            onNext();
          }}
        />
      }>
      <SelectField
        label="Centre"
        value={centre}
        placeholder="Choose your centre"
        onPress={() => setCentre('Mumbai')}
      />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <SelectField label="Country" value="India" />
        <SelectField label="State" value="Maharashtra" />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <SelectField label="City" value="Mumbai" />
        <View style={{ flex: 1 }}>
          <Field
            label="PIN code"
            value={pin}
            onChangeText={setPin}
            placeholder="400077"
            keyboardType="number-pad"
            maxLength={8}
          />
        </View>
      </View>
      <Field
        label="Address"
        value={address}
        onChangeText={setAddress}
        placeholder="House, street, area"
        autoCapitalize="words"
      />
    </FormPage>
  );
}

/* ───────────── all set (full-bleed brand moment) ───────────── */

function AllSet({ name, first, initials }: { name: string; first: string; initials: string }) {
  const L = useLook();
  const still = useReducedMotion();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    haptic.success();
  }, []);
  return (
    <View style={{ flex: 1 }}>
      <Bars style="dark" />
      <Backdrop />
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 32,
          gap: 28,
        }}>
        {/* Owner, 28 Oct: "Lottie-style". A lotus opens behind the photo, its base just under
            the photo's bottom. */}
        <View>
          <LotusBloom delay={120} style={{ left: 66 - LOTUS.baseX, top: 120 - LOTUS.baseY }} />
          <Animated.View entering={still ? FadeIn.duration(200) : SETTLE}>
            <Avatar initials={initials} size={132} ring="#FFFFFF" />
            <Animated.View
              entering={still ? FadeIn.delay(200).duration(150) : SETTLE_LATE}
              style={{
                position: 'absolute',
                right: 2,
                bottom: 2,
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Ico name="checkmark" size={24} color={L.accent} />
            </Animated.View>
          </Animated.View>
        </View>
        <Animated.View
          entering={FadeIn.delay(140).duration(320)}
          style={{ gap: 12, alignItems: 'center' }}>
          {/* One string: it wraps to two lines only for a long name. The avatar stays the loud thing. */}
          <Txt v="display" c="onBrand" center>{`You're all set, ${first}`}</Txt>
          <Txt v="body" c="onBrand2" center style={{ maxWidth: 300 }}>
            Book stays, meals, travel and programmes, all in one place.
          </Txt>
        </Animated.View>
      </View>
      <Animated.View
        entering={FadeIn.delay(320).duration(280)}
        style={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 12 }}>
        <Btn
          text="Go to home"
          tone="onBrand"
          // A new member has no bookings yet, so home opens on its empty state.
          onPress={() =>
            router.replace({ pathname: '/design-lab/v4/home', params: { name, show: 'empty' } })
          }
        />
      </Animated.View>
    </View>
  );
}
