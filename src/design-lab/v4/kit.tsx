// v4 kit: type, press feedback, the state-reporting button, fields, tracker, chips.
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type ComponentRef,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SystemBars } from 'react-native-edge-to-edge';
import Animated, {
  cubicBezier,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  EASE,
  HILITE_IN_MS,
  HILITE_OUT_MS,
  MARK_IN_MS,
  MARK_OUT_MS,
  PRESS_MS,
  R,
  useLook,
  type Look,
} from './look';

/**
 * Status bar style for a v4 screen. Mounts one tick late: parent layouts set their bars in
 * effects that run after ours, so a plain SystemBars here loses on a cold deep link.
 */
export function Bars({ style }: { style: 'light' | 'dark' }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? <SystemBars style={style} /> : null;
}

export const haptic = {
  select: () => Haptics.selectionAsync().catch(() => {}),
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  warn: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
  success: () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};

/* ───────────── type ───────────── */

export type Role =
  | 'greeting'
  | 'display'
  | 'hero'
  | 'title'
  | 'section'
  | 'headline'
  | 'body'
  | 'sub'
  | 'caption'
  | 'eyebrow'
  | 'button';

type InkKey = 'ink' | 'ink2' | 'ink3' | 'accent' | 'onBrand' | 'onBrand2' | 'danger' | 'accentInk';

// The type ramp (research/v4-type/SPEC.md part 2). Weight makes the hierarchy: Bold headings,
// SemiBold for the line that matters inside a card, Regular for the rest. Each weight is its own
// font file, so never set fontWeight (Android would pick a fake face). Tabular figures only for
// amounts, at the call site; dates keep proportional figures.
export function roleStyle(L: Look, v: Role): TextStyle {
  switch (v) {
    // Home's two-line greeting only: the largest type in the app, with tight leading so the
    // two lines read as one block.
    case 'greeting':
      return { fontFamily: L.display, fontSize: 40, lineHeight: 44, letterSpacing: -1.1 };
    case 'display':
      return { fontFamily: L.display, fontSize: 30, lineHeight: 36, letterSpacing: -0.6 };
    case 'title':
      return { fontFamily: L.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.4 };
    case 'section':
      return { fontFamily: L.display, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 };
    case 'hero':
      return { fontFamily: L.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.8 };
    case 'headline':
      return { fontFamily: L.sansSemi, fontSize: 17, lineHeight: 22, letterSpacing: -0.1 };
    case 'body':
      return { fontFamily: L.sans, fontSize: 16, lineHeight: 22 };
    case 'sub':
      return { fontFamily: L.sans, fontSize: 15, lineHeight: 21 };
    case 'caption':
      return { fontFamily: L.sans, fontSize: 13, lineHeight: 17 };
    case 'eyebrow':
      return { fontFamily: L.sansSemi, fontSize: 13, lineHeight: 17 };
    case 'button':
      return { fontFamily: L.sansSemi, fontSize: 17, lineHeight: 22 };
  }
}

export function Txt({
  v = 'body',
  c,
  color,
  center,
  style,
  children,
  ...rest
}: TextProps & {
  v?: Role;
  c?: InkKey;
  color?: string;
  center?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const L = useLook();
  const def: InkKey = v === 'sub' || v === 'caption' || v === 'eyebrow' ? 'ink2' : 'ink';
  return (
    <Text
      {...rest}
      style={[
        roleStyle(L, v),
        { color: color ?? L[c ?? def] },
        center ? { textAlign: 'center' } : null,
        style,
      ]}>
      {children}
    </Text>
  );
}

export type IcoName = keyof typeof Ionicons.glyphMap;

export function Ico({ name, size = 22, color }: { name: IcoName; size?: number; color?: string }) {
  const L = useLook();
  return <Ionicons name={name} size={size} color={color ?? L.ink} />;
}

/* ───────────── press feedback ───────────── */

const APressable = Animated.createAnimatedComponent(Pressable);

/** Buttons and cards: scale 0.97 on press-in. List rows (`highlight`): a soft background. */
export function Press({
  children,
  onPress,
  disabled,
  style,
  label,
  role = 'button',
  selected,
  hitSlop,
  scaleTo = 0.97,
  value,
  hint,
  testID,
  expanded,
  highlight,
}: {
  children: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  label?: string;
  role?: 'button' | 'tab' | 'link' | 'radio' | 'checkbox';
  /** A checkbox reads it as checked, everything else as selected. */
  selected?: boolean;
  hitSlop?: number;
  scaleTo?: number;
  /** Read after the label, e.g. "Check-in" on a picked day. */
  value?: string;
  /** Why it is dimmed, or what it does. */
  hint?: string;
  /** When the label carries a value ("When, Sat 17 – Tue 20 Oct"), the id that stays put. */
  testID?: string;
  /** A row that opens in place (an accordion): open or folded. */
  expanded?: boolean;
  /**
   * A row in a card: a soft fill behind it while pressed, not a scale (a row that shrinks inside
   * its card looks loose). The fill reaches a little past the row's words, rounded.
   */
  highlight?: boolean;
}) {
  const L = useLook();
  const s = useSharedValue(1);
  const h = useSharedValue(0);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  const lit = useAnimatedStyle(() => ({ opacity: h.get() }));
  return (
    <APressable
      accessibilityRole={role}
      accessibilityLabel={label}
      testID={testID ?? label}
      accessibilityState={
        role === 'checkbox'
          ? { disabled: !!disabled, checked: !!selected }
          : { disabled: !!disabled, selected, expanded }
      }
      accessibilityValue={value ? { text: value } : undefined}
      accessibilityHint={hint}
      disabled={disabled}
      hitSlop={hitSlop}
      // A row waits a moment before it lights, as iOS lists do, so a finger that starts a scroll
      // on it does not flash it. A quick tap still lights it.
      unstable_pressDelay={highlight ? 60 : undefined}
      onPressIn={() =>
        highlight
          ? h.set(withTiming(1, { duration: HILITE_IN_MS, easing: EASE }))
          : s.set(withTiming(scaleTo, { duration: PRESS_MS, easing: EASE }))
      }
      onPressOut={() =>
        highlight
          ? h.set(withTiming(0, { duration: HILITE_OUT_MS, easing: EASE }))
          : s.set(withTiming(1, { duration: 180, easing: EASE }))
      }
      // Disabled means no handler at all, not one that is skipped.
      onPress={disabled ? undefined : onPress}
      style={[style, anim]}>
      {highlight ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: 3,
              bottom: 3,
              left: -10,
              right: -10,
              borderRadius: 14,
              borderCurve: 'continuous',
              backgroundColor: L.fill,
            },
            lit,
          ]}
        />
      ) : null}
      {children}
    </APressable>
  );
}

/**
 * A tick's mark or a radio's dot, always mounted: on, it eases in from 0.9 (150 ms); off, it fades
 * out faster (100 ms). A list that opens with ticks already on shows them still. Reduced motion:
 * the fade only.
 */
export function markStyle(on: boolean, reduce: boolean) {
  return {
    opacity: on ? 1 : 0,
    transform: [{ scale: on || reduce ? 1 : 0.9 }],
    transitionProperty: ['opacity', 'transform'] as ('opacity' | 'transform')[],
    transitionDuration: on ? MARK_IN_MS : MARK_OUT_MS,
    transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
  };
}

/* ───────────── the button that reports its state ───────────── */

/**
 * Grey + a label that names the fix while invalid (`fix`), full accent when valid,
 * loader inside the button while busy. The visible text is also its id.
 */
export function Btn({
  text,
  fix,
  busy,
  busyText,
  onPress,
  tone = 'accent',
  icon,
  style,
}: {
  text: string;
  fix?: string | null;
  busy?: boolean;
  busyText?: string;
  onPress?: () => void;
  tone?: 'accent' | 'onBrand' | 'quiet' | 'ink';
  icon?: IcoName;
  style?: StyleProp<ViewStyle>;
}) {
  const L = useLook();
  const blocked = !!fix;
  const shown = busy ? (busyText ?? text) : blocked ? (fix as string) : text;
  const bg = blocked
    ? L.fill
    : tone === 'accent'
      ? L.accent
      : tone === 'onBrand'
        ? '#FFFFFF'
        : tone === 'ink'
          ? L.ink
          : L.fill;
  const fg = blocked
    ? L.ink3
    : tone === 'accent'
      ? L.accentInk
      : tone === 'onBrand'
        ? L.brandInk
        : tone === 'ink'
          ? '#FFFFFF'
          : L.ink;
  return (
    <Press
      label={text}
      hint={blocked ? (fix as string) : undefined}
      disabled={blocked || busy}
      onPress={onPress}
      style={[
        {
          height: 56,
          borderRadius: R.pill,
          borderCurve: 'continuous',
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 10,
          paddingHorizontal: 24,
        },
        style,
      ]}>
      {busy ? <ActivityIndicator size="small" color={fg} /> : null}
      {!busy && icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
      <Text style={[roleStyle(L, 'button'), { color: fg }]} numberOfLines={1}>
        {shown}
      </Text>
    </Press>
  );
}

/** Small text button (Forgot password, Sign out, Resend). */
export function LinkBtn({
  text,
  onPress,
  color,
  disabled,
  label,
}: {
  text: string;
  onPress?: () => void;
  color?: string;
  disabled?: boolean;
  /** When the same words show twice on a screen ("See all"), the id that tells them apart. */
  label?: string;
}) {
  const L = useLook();
  return (
    <Press
      label={label ?? text}
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      role="link"
      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
      <Text
        style={[
          roleStyle(L, 'sub'),
          { fontFamily: L.sansMedium, color: disabled ? L.ink3 : (color ?? L.ink) },
        ]}>
        {text}
      </Text>
    </Press>
  );
}

/** Round grey button for back / close / small actions. */
export function CircleBtn({
  icon,
  label,
  onPress,
  size = 44,
  bg,
  color,
}: {
  icon: IcoName;
  label: string;
  onPress?: () => void;
  size?: number;
  bg?: string;
  color?: string;
}) {
  const L = useLook();
  return (
    <Press
      label={label}
      onPress={onPress}
      scaleTo={0.94}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg ?? L.fill,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name={icon} size={size * 0.46} color={color ?? L.ink} />
    </Press>
  );
}

/* ───────────── fields ───────────── */

/** Filled input: label sits inside the fill, no border. Error replaces the hint below. */
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  prefix,
  right,
  hint,
  error,
  locked,
  big,
  inputRef,
  ...rest
}: Omit<TextInputProps, 'style'> & {
  label: string;
  prefix?: string;
  right?: ReactNode;
  hint?: string;
  error?: string | null;
  locked?: boolean;
  big?: boolean;
  /** The text input, for moving focus to it (the next field after a full phone number). */
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const L = useLook();
  // The whole filled box focuses the input, not just its text line (owner, 20 Oct: a tap on the
  // label did nothing, so the fields looked dead). The box stays out of accessibility.
  const own = useRef<ComponentRef<typeof TextInput> | null>(null);
  useImperativeHandle(inputRef, () => own.current as ComponentRef<typeof TextInput>, []);
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessible={false}
        disabled={locked}
        onPress={() => own.current?.focus()}
        style={{
          backgroundColor: L.fill,
          borderRadius: R.input,
          borderCurve: 'continuous',
          paddingHorizontal: 16,
          paddingTop: 10,
          paddingBottom: big ? 12 : 10,
          borderWidth: 1.5,
          borderColor: error ? L.danger : 'transparent',
        }}>
        <Text style={[roleStyle(L, 'caption'), { color: error ? L.danger : L.ink2 }]}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 30 }}>
          {prefix ? (
            <Text
              style={[
                roleStyle(L, big ? 'title' : 'body'),
                { color: L.ink2, fontFamily: big ? L.sansMedium : L.sans },
                big ? { fontSize: 24, lineHeight: 30 } : null,
              ]}>
              {prefix}
            </Text>
          ) : null}
          <TextInput
            ref={own}
            accessibilityLabel={label}
            testID={label}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={L.ink3}
            editable={!locked}
            selectionColor={L.accent}
            style={[
              roleStyle(L, 'body'),
              {
                flex: 1,
                color: locked ? L.ink2 : L.ink,
                padding: 0,
                margin: 0,
                fontVariant: ['tabular-nums'],
              },
              big
                ? { fontFamily: L.sansMedium, fontSize: 24, lineHeight: 30, letterSpacing: 0.5 }
                : null,
            ]}
            {...rest}
          />
          {locked ? <Ionicons name="lock-closed" size={16} color={L.ink3} /> : right}
        </View>
      </Pressable>
      {error ? (
        <View
          style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start', paddingHorizontal: 4 }}>
          <Ionicons name="alert-circle" size={16} color={L.danger} style={{ marginTop: 1 }} />
          <Text style={[roleStyle(L, 'caption'), { color: L.danger, flex: 1 }]}>{error}</Text>
        </View>
      ) : hint ? (
        <Text style={[roleStyle(L, 'caption'), { color: L.ink2, paddingHorizontal: 4 }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** A picker field (date, centre, country…). Opens a native picker or a sheet in the real app. */
export function SelectField({
  label,
  value,
  placeholder,
  icon = 'chevron-down',
  onPress,
  error,
}: {
  label: string;
  value?: string;
  placeholder?: string;
  icon?: IcoName;
  onPress?: () => void;
  error?: string | null;
}) {
  const L = useLook();
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <Press
        label={label}
        onPress={onPress}
        scaleTo={0.985}
        style={{
          backgroundColor: L.fill,
          borderRadius: R.input,
          borderCurve: 'continuous',
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderWidth: 1.5,
          borderColor: error ? L.danger : 'transparent',
        }}>
        <Text style={[roleStyle(L, 'caption'), { color: error ? L.danger : L.ink2 }]}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 30, gap: 8 }}>
          <Text
            numberOfLines={1}
            style={[roleStyle(L, 'body'), { flex: 1, color: value ? L.ink : L.ink3 }]}>
            {value || placeholder}
          </Text>
          <Ionicons name={icon} size={18} color={L.ink2} />
        </View>
      </Press>
      {error ? (
        <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 4 }}>
          <Ionicons name="alert-circle" size={16} color={L.danger} />
          <Text style={[roleStyle(L, 'caption'), { color: L.danger, flex: 1 }]}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Pill choices in a row (Gender, ID type). `compact` sets smaller text, for three pills whose
 * words are long ("Mumukshus" with its check mark does not fit a third of a phone at 17).
 */
export function Choice<K extends string>({
  label,
  options,
  value,
  onChange,
  compact,
  wrap,
}: {
  label?: string;
  options: { key: K; text: string }[];
  value?: K | null;
  onChange: (k: K) => void;
  compact?: boolean;
  /** G4-fix2 nit 11: long words share three equal segments in one row, shrinking a little to fit. */
  wrap?: boolean;
}) {
  const L = useLook();
  // Three across, a pill has no room for the check: "Mumukshus" plus the check is 104 wide,
  // and a pill on a 375 phone is 104. The dark fill alone shows the pick, as on a segmented
  // control.
  const mark = options.length < 3;
  return (
    <View style={{ gap: 8 }}>
      {label ? (
        <Text style={[roleStyle(L, 'caption'), { color: L.ink2, paddingHorizontal: 4 }]}>
          {label}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: wrap ? 'wrap' : 'nowrap' }}>
        {options.map((o) => {
          const on = o.key === value;
          return (
            <Press
              key={o.key}
              label={o.text}
              role="radio"
              selected={on}
              onPress={() => {
                haptic.select();
                onChange(o.key);
              }}
              style={{
                ...(wrap ? { flex: 1, paddingHorizontal: 4 } : { flex: 1 }),
                height: wrap ? 48 : 52,
                borderRadius: R.pill,
                backgroundColor: on ? L.ink : L.fill,
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                gap: compact ? 4 : 6,
              }}>
              {on && mark ? (
                <Ionicons name="checkmark" size={compact ? 16 : 18} color="#FFFFFF" />
              ) : null}
              <Text
                style={[
                  roleStyle(L, 'headline'),
                  { color: on ? '#FFFFFF' : L.ink },
                  compact || wrap ? { fontSize: 15, lineHeight: 20 } : null,
                ]}
                numberOfLines={wrap ? 1 : undefined}
                adjustsFontSizeToFit={wrap}
                minimumFontScale={0.8}>
                {o.text}
              </Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

/* ───────────── progress ───────────── */

/** Dash tracker: done dashes are ink, the current one grows in, upcoming are pale. */
export function Dashes({ total, at }: { total: number; at: number }) {
  const L = useLook();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${at + 1} of ${total}`}
      style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
      {Array.from({ length: total }, (_, i) => (
        <Dash key={i} on={i <= at} current={i === at} done={L.ink} todo={L.hair} />
      ))}
    </View>
  );
}

function Dash({
  on,
  current,
  done,
  todo,
}: {
  on: boolean;
  current: boolean;
  done: string;
  todo: string;
}) {
  const w = useSharedValue(current ? 26 : 18);
  useEffect(() => {
    w.set(withTiming(current ? 26 : 18, { duration: 260, easing: EASE }));
  }, [current, w]);
  const st = useAnimatedStyle(() => ({ width: w.get() }));
  return (
    <Animated.View
      style={[{ height: 4, borderRadius: 2, backgroundColor: on ? done : todo }, st]}
    />
  );
}

/* ───────────── illustration slot ───────────── */

/**
 * Where a 3D object goes (lotus, key, thali, bus, diya). Placeholder: a tinted circle with a
 * line icon. Sized like the final asset so the layout does not move when art lands.
 */
export function ObjectSlot({
  icon,
  size = 88,
  bg,
  color,
}: {
  icon: IcoName;
  size?: number;
  bg?: string;
  color?: string;
}) {
  const L = useLook();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg ?? L.accentTint,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name={icon} size={size * 0.44} color={color ?? L.accent} />
    </View>
  );
}

/** The member's photo (mock: initials on a tinted disc). */
export function Avatar({
  initials,
  size = 44,
  ring,
}: {
  initials: string;
  size?: number;
  ring?: string;
}) {
  const L = useLook();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: L.avatar,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: ring ? 3 : 0,
        borderColor: ring,
      }}>
      <Text
        style={{
          fontFamily: L.sansBold,
          fontSize: size * 0.36,
          color: L.avatarInk,
          letterSpacing: 0.5,
        }}>
        {initials}
      </Text>
    </View>
  );
}
