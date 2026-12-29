// Entry: sign in with phone + password, the backend's only way in. New members create an
// account from the same sheet in two short steps (name + phone, then password → gate), so
// each step fits above the keyboard. There is no OTP. Sign-up has no backend endpoint yet;
// this is the mock.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Image, Pressable, TextInput, View } from 'react-native';
import {
  KeyboardAvoidingView,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop } from './Backdrop';
import { FloatSheet, SheetHeader, Step } from './Sheet';
import {
  Btn,
  CircleBtn,
  Field,
  Ico,
  LinkBtn,
  ObjectSlot,
  Txt,
  haptic,
  Bars,
  roleStyle,
} from './kit';
import { useLook } from './look';
import { GOOD_PASSWORD, KNOWN_PHONE, groupPhone, member } from './mock';

type EntryStep = 'signin' | 'forgot' | 'sent' | 'signup' | 'signupPassword';
const BACK: Partial<Record<EntryStep, EntryStep>> = {
  forgot: 'signin',
  sent: 'signin',
  signup: 'signin',
  signupPassword: 'signup',
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Old lab links said step=phone or step=password; both are the sign-in sheet now. */
function stepFrom(v?: string): EntryStep {
  if (v === 'signup-password') return 'signupPassword';
  return v === 'forgot' || v === 'sent' || v === 'signup' ? v : 'signin';
}

export default function Entry() {
  const p = useLocalSearchParams<{ step?: string; phone?: string; fail?: string }>();
  // A new deep link resets the flow to the state it names.
  return <EntryFlow key={`${p.step}-${p.phone}-${p.fail}`} {...p} />;
}

function EntryFlow(p: { step?: string; phone?: string; fail?: string }) {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const start = stepFrom(p.step);
  const [step, setStep] = useState<EntryStep>(start);
  // ?fail=1 → wrong password (sign-up: number taken). ?fail=phone → no account with the number.
  const [phone, setPhone] = useState(
    p.phone ??
      (p.fail === 'phone' || start === 'signupPassword'
        ? '9123456789'
        : p.fail === '1' || start === 'forgot' || start === 'sent'
          ? KNOWN_PHONE
          : '')
  );
  // Sign-up state lives here, so going back from the password step keeps what was typed.
  const signUpTaken = start === 'signup' && p.fail === '1';
  const [name, setName] = useState(signUpTaken || start === 'signupPassword' ? member.full : '');
  const [newPw, setNewPw] = useState('');

  // Android back walks the sheet's steps before it leaves the screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const prev = BACK[step];
      if (!prev) return false;
      setStep(prev);
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const kb = useReanimatedKeyboardAnimation();
  const brandStyle = useAnimatedStyle(() => ({
    opacity: interpolate(kb.progress.get(), [0, 0.6], [1, 0]),
    transform: [{ translateY: interpolate(kb.progress.get(), [0, 1], [0, -24]) }],
  }));

  const back = BACK[step] ? (
    <CircleBtn icon="chevron-back" label="Back" onPress={() => setStep(BACK[step]!)} />
  ) : null;

  return (
    <View style={{ flex: 1 }}>
      <Bars style="dark" />
      <Backdrop />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Animated.View
          style={[
            {
              flex: 1,
              paddingTop: insets.top + 12,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 16,
              paddingHorizontal: 32,
            },
            brandStyle,
          ]}>
          {/* The logo cropped to its visible shape, so the greeting sits right under it: one
              lockup. The greeting is a headline here too, as on Home (owner, 20 Oct). */}
          <Image
            source={require('./assets/vv-mark.png')}
            style={{ width: 152, height: 90, tintColor: L.onBrand }}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
          <Txt v="display" c="onBrand" center numberOfLines={1} adjustsFontSizeToFit>
            Jai Sadgurudev Vandan
          </Txt>
        </Animated.View>

        <FloatSheet>
          <SheetHeader left={back} />
          {step === 'signin' ? (
            <SignInStep
              phone={phone}
              setPhone={setPhone}
              fail={p.fail}
              onForgot={() => setStep('forgot')}
              onCreate={() => setStep('signup')}
              onSignedIn={() => router.replace('/design-lab/v4/home')}
            />
          ) : null}
          {step === 'forgot' ? (
            <ForgotStep
              phone={phone}
              onCancel={() => setStep('signin')}
              onSent={() => setStep('sent')}
            />
          ) : null}
          {step === 'sent' ? <SentStep onDone={() => setStep('signin')} /> : null}
          {step === 'signup' ? (
            <SignUpStep
              name={name}
              setName={setName}
              phone={phone}
              setPhone={setPhone}
              startTaken={signUpTaken}
              onSignIn={() => setStep('signin')}
              onNext={() => setStep('signupPassword')}
            />
          ) : null}
          {step === 'signupPassword' ? (
            <SignUpPasswordStep
              phone={phone}
              pw={newPw}
              setPw={setNewPw}
              onChangeNumber={() => setStep('signup')}
              onCreated={() =>
                router.replace({
                  pathname: '/design-lab/v4/gate',
                  params: { name: name.trim(), phone },
                })
              }
            />
          ) : null}
        </FloatSheet>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ───────────── steps ───────────── */

function Body({ children, gap = 20 }: { children: React.ReactNode; gap?: number }) {
  return <View style={{ paddingHorizontal: 24, paddingBottom: 24, gap }}>{children}</View>;
}

function Head({ title, sub }: { title: string; sub?: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt v="title">{title}</Txt>
      {sub ? typeof sub === 'string' ? <Txt v="sub">{sub}</Txt> : sub : null}
    </View>
  );
}

/** Missing digits, as the button's fix label. */
function phoneFix(phone: string) {
  const left = 10 - phone.length;
  if (phone.length === 0) return 'Enter your phone number';
  return left > 0 ? `${left} more digit${left === 1 ? '' : 's'}` : null;
}

function PhoneField({
  phone,
  setPhone,
  error,
}: {
  phone: string;
  setPhone: (s: string) => void;
  error?: string | null;
}) {
  return (
    <Field
      label="Phone number"
      prefix="+91"
      value={groupPhone(phone)}
      onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 10))}
      placeholder="98765 43210"
      keyboardType="number-pad"
      // "username" pairs it with the password field, so iOS offers the saved login.
      textContentType="username"
      autoComplete="username"
      maxLength={11}
      error={error}
    />
  );
}

function PasswordField({
  value,
  onChangeText,
  error,
  hint,
  isNew,
}: {
  value: string;
  onChangeText: (s: string) => void;
  error?: string | null;
  hint?: string;
  isNew?: boolean;
}) {
  const L = useLook();
  const [show, setShow] = useState(false);
  return (
    <Field
      label="Password"
      value={value}
      onChangeText={onChangeText}
      placeholder={isNew ? 'Choose a password' : 'Your password'}
      secureTextEntry={!show}
      textContentType={isNew ? 'newPassword' : 'password'}
      autoComplete={isNew ? 'new-password' : 'current-password'}
      autoCapitalize="none"
      error={error}
      hint={hint}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={show ? 'Hide password' : 'Show password'}
          hitSlop={12}
          onPress={() => setShow((s) => !s)}>
          <Ico name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={L.ink2} />
        </Pressable>
      }
    />
  );
}

function SignInStep({
  phone,
  setPhone,
  fail,
  onForgot,
  onCreate,
  onSignedIn,
}: {
  phone: string;
  setPhone: (s: string) => void;
  fail?: string;
  onForgot: () => void;
  onCreate: () => void;
  onSignedIn: () => void;
}) {
  const L = useLook();
  const [pw, setPw] = useState(fail === '1' || fail === 'phone' ? 'aashray1' : '');
  // The backend tells the two apart: 404 "user not found" vs "Incorrect Password".
  const [error, setError] = useState<'phone' | 'password' | 'needPhone' | null>(
    fail === '1' ? 'password' : fail === 'phone' ? 'phone' : null
  );
  const [busy, setBusy] = useState(false);
  const fix = phoneFix(phone) ?? (pw ? null : 'Enter your password');

  const phoneError =
    error === 'phone'
      ? "There's no account with this number. Check it, or create an account."
      : error === 'needPhone'
        ? 'Enter your phone number first, then tap Forgot password.'
        : null;

  return (
    <Step stepKey="signin">
      <Body gap={16}>
        <Txt v="title">Sign in</Txt>
        <PhoneField
          phone={phone}
          setPhone={(s) => {
            setPhone(s);
            if (error === 'phone' || error === 'needPhone') setError(null);
          }}
          error={phoneError}
        />
        <View style={{ gap: 2 }}>
          <PasswordField
            value={pw}
            onChangeText={(t) => {
              setPw(t);
              if (error === 'password') setError(null);
            }}
            error={
              error === 'password' ? "That password doesn't match. Try again, or reset it." : null
            }
          />
          <View style={{ alignItems: 'flex-end' }}>
            <LinkBtn
              text="Forgot password?"
              onPress={() => {
                if (phone.length < 10) {
                  haptic.warn();
                  setError('needPhone');
                  return;
                }
                onForgot();
              }}
            />
          </View>
        </View>
        <Btn
          text="Sign in"
          fix={fix}
          busy={busy}
          busyText="Signing in…"
          onPress={async () => {
            setBusy(true);
            await wait(800);
            setBusy(false);
            if (phone !== KNOWN_PHONE) {
              haptic.warn();
              setError('phone');
            } else if (pw !== GOOD_PASSWORD) {
              haptic.warn();
              setError('password');
            } else {
              haptic.success();
              onSignedIn();
            }
          }}
        />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            marginTop: -4,
          }}>
          <Txt v="sub">New here?</Txt>
          <LinkBtn text="Create an account" color={L.accent} onPress={onCreate} />
        </View>
      </Body>
    </Step>
  );
}

function ForgotStep({
  phone,
  onCancel,
  onSent,
}: {
  phone: string;
  onCancel: () => void;
  onSent: () => void;
}) {
  const L = useLook();
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  return (
    <Step stepKey="forgot">
      <Body>
        <ObjectSlot icon="key-outline" size={72} />
        <Head
          title="Reset your password?"
          sub={`We'll send a temporary password to WhatsApp on +91 ${groupPhone(phone)} and to your email.`}
        />
        {missing ? (
          <View style={{ flexDirection: 'row', gap: 6, marginTop: -8 }}>
            <Ico name="alert-circle" size={16} color={L.danger} />
            <Txt v="caption" c="danger" style={{ flex: 1 }}>
              There&apos;s no account with this number. Go back and check it.
            </Txt>
          </View>
        ) : null}
        <View style={{ gap: 4 }}>
          <Btn
            text="Send temporary password"
            busy={busy}
            busyText="Sending…"
            onPress={async () => {
              setBusy(true);
              await wait(900);
              setBusy(false);
              if (phone !== KNOWN_PHONE) {
                haptic.warn();
                setMissing(true);
                return;
              }
              haptic.success();
              onSent();
            }}
          />
          <View style={{ alignItems: 'center' }}>
            <LinkBtn text="Cancel" onPress={onCancel} />
          </View>
        </View>
      </Body>
    </Step>
  );
}

function SentStep({ onDone }: { onDone: () => void }) {
  return (
    <Step stepKey="sent">
      <Body>
        <ObjectSlot icon="logo-whatsapp" size={72} />
        <Head
          title="Check WhatsApp"
          sub={`We sent a temporary password to WhatsApp and to ${member.emailMasked}. Sign in with it, then change it in Profile.`}
        />
        <Btn text="Back to sign in" onPress={onDone} />
      </Body>
    </Step>
  );
}

/** Sign-up, step 1 of 2. The number is checked here, before anyone picks a password. */
function SignUpStep({
  name,
  setName,
  phone,
  setPhone,
  startTaken,
  onSignIn,
  onNext,
}: {
  name: string;
  setName: (s: string) => void;
  phone: string;
  setPhone: (s: string) => void;
  startTaken: boolean;
  onSignIn: () => void;
  onNext: () => void;
}) {
  const L = useLook();
  const [taken, setTaken] = useState(startTaken);
  const [busy, setBusy] = useState(false);
  const fix = !name.trim() ? 'Enter your full name' : phoneFix(phone);
  return (
    <Step stepKey="signup">
      <Body gap={16}>
        <Head title="Create an account" sub="Use your name as it is on your ID." />
        <View style={{ gap: 12 }}>
          <Field
            label="Full name"
            value={name}
            onChangeText={setName}
            placeholder="First and last name"
            autoCapitalize="words"
            textContentType="name"
            autoComplete="name"
          />
          <PhoneField
            phone={phone}
            setPhone={(s) => {
              setPhone(s);
              setTaken(false);
            }}
            error={taken ? 'This number already has an account. Sign in instead.' : null}
          />
        </View>
        <Btn
          text="Continue"
          fix={fix}
          busy={busy}
          busyText="Checking the number…"
          onPress={async () => {
            setBusy(true);
            await wait(700);
            setBusy(false);
            if (phone === KNOWN_PHONE) {
              haptic.warn();
              setTaken(true);
              return;
            }
            onNext();
          }}
        />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            marginTop: -4,
          }}>
          <Txt v="sub">Already have an account?</Txt>
          <LinkBtn text="Sign in" color={L.accent} onPress={onSignIn} />
        </View>
      </Body>
    </Step>
  );
}

/** Sign-up, step 2 of 2. The number stays on screen, so iOS saves it with the password. */
function SignUpPasswordStep({
  phone,
  pw,
  setPw,
  onChangeNumber,
  onCreated,
}: {
  phone: string;
  pw: string;
  setPw: (s: string) => void;
  onChangeNumber: () => void;
  onCreated: () => void;
}) {
  const L = useLook();
  const [busy, setBusy] = useState(false);
  return (
    <Step stepKey="signupPassword">
      <Body gap={16}>
        <Txt v="title">Choose a password</Txt>
        {/* The number is a fact here, not a field: one quiet line. It stays a username-type
            input with the sign-in field's text, so iOS saves it with the new password and a
            saved login fills that field cleanly. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: -10 }}>
          <Txt v="sub">+91 </Txt>
          <TextInput
            accessibilityLabel="Phone number"
            testID="Phone number"
            value={groupPhone(phone)}
            editable={false}
            textContentType="username"
            autoComplete="username"
            style={{ ...roleStyle(L, 'sub'), lineHeight: undefined, color: L.ink2, padding: 0 }}
          />
          <Txt v="sub" color={L.ink3}>
            {'  ·  '}
          </Txt>
          <LinkBtn text="Change" color={L.accent} onPress={onChangeNumber} />
        </View>
        <PasswordField
          isNew
          value={pw}
          onChangeText={setPw}
          hint="You'll sign in with your phone number and this password."
        />
        <Btn
          text="Create an account"
          fix={pw ? null : 'Choose a password'}
          busy={busy}
          busyText="Creating your account…"
          onPress={async () => {
            setBusy(true);
            await wait(900);
            setBusy(false);
            haptic.success();
            onCreated();
          }}
        />
      </Body>
    </Step>
  );
}
