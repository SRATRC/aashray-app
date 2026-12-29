// Design lab kit: type, icons, press feedback, buttons, chips, cards, rows, controls, footer.
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Pressable,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useLab } from '../theme';
import {
  EASE,
  EXPAND_MS,
  PRESS_IN_MS,
  radius,
  shadow1,
  typeRamp,
  type Palette,
  type TypeRole,
} from '../tokens';

/* ───────────── haptics (punctuation only) ───────────── */

export const haptic = {
  select: () => Haptics.selectionAsync().catch(() => {}),
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  warn: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
  success: () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};

/**
 * Pressed state as plain React state. The NativeWind interop in this app ignores the
 * `style={({ pressed }) => …}` form of Pressable, so lab code never uses it.
 */
export function usePressed() {
  const [pressed, setPressed] = useState(false);
  return {
    pressed,
    handlers: { onPressIn: () => setPressed(true), onPressOut: () => setPressed(false) },
  };
}

/* ───────────── type ───────────── */

type ColorKey = keyof Palette;

export function T({
  v = 'body',
  c = 'text',
  style,
  tabular,
  center,
  underline,
  strike,
  children,
  ...rest
}: TextProps & {
  v?: TypeRole;
  c?: ColorKey;
  tabular?: boolean;
  center?: boolean;
  underline?: boolean;
  strike?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const { c: pal } = useLab();
  const deco =
    underline && strike
      ? 'underline line-through'
      : underline
        ? 'underline'
        : strike
          ? 'line-through'
          : undefined;
  return (
    <Text
      {...rest}
      style={[
        typeRamp[v],
        { color: pal[c] },
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        center ? { textAlign: 'center' } : null,
        deco ? { textDecorationLine: deco } : null,
        style,
      ]}>
      {children}
    </Text>
  );
}

/* ───────────── icons (Ionicons, outline at 24, ink) ───────────── */

export type IconName = keyof typeof Ionicons.glyphMap;

export function Icon({
  name,
  size = 24,
  c = 'text',
  color,
}: {
  name: IconName;
  size?: number;
  c?: ColorKey;
  color?: string;
}) {
  const { c: pal } = useLab();
  return <Ionicons name={name} size={size} color={color ?? pal[c]} />;
}

/* ───────────── press feedback ───────────── */

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Buttons and cards: scale to 0.97 on press-in, 120 ms ease-out. */
export function PressScale({
  children,
  onPress,
  disabled,
  style,
  label,
  role = 'button',
  selected,
  hitSlop,
}: {
  children: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  label?: string;
  role?: 'button' | 'tab' | 'link' | 'radio' | 'checkbox';
  selected?: boolean;
  hitSlop?: number;
}) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <AnimatedPressable
      accessibilityRole={role}
      accessibilityLabel={label}
      testID={label}
      accessibilityState={{ disabled: !!disabled, selected }}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => s.set(withTiming(0.97, { duration: PRESS_IN_MS, easing: EASE }))}
      onPressOut={() => s.set(withTiming(1, { duration: 160, easing: EASE }))}
      onPress={onPress}
      style={[style, anim]}>
      {children}
    </AnimatedPressable>
  );
}

/** Rows: background highlight on press, never scale. */
export function PressRow({
  children,
  onPress,
  style,
  label,
  role = 'button',
  checked,
  disabled,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  label?: string;
  role?: 'button' | 'checkbox' | 'radio';
  checked?: boolean;
  disabled?: boolean;
}) {
  const { c } = useLab();
  const { pressed, handlers } = usePressed();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      testID={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      {...handlers}
      style={[{ backgroundColor: pressed ? c.press : 'transparent' }, style]}>
      {children}
    </Pressable>
  );
}

/* ───────────── buttons (one style per job) ───────────── */

type ButtonKind = 'money' | 'primary' | 'secondary' | 'text' | 'destructive';

export function Button({
  kind,
  label,
  onPress,
  disabled,
  icon,
  full,
  minWidth,
  compact,
  style,
}: {
  kind: ButtonKind;
  /** 44 tall instead of 50 (row actions like "Add"). */
  compact?: boolean;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  icon?: IconName;
  full?: boolean;
  minWidth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useLab();
  const filled = kind === 'money' || kind === 'primary' || kind === 'secondary';
  const height = compact || kind === 'secondary' || !filled ? 44 : 50;
  const bg = disabled
    ? filled
      ? c.disabledFill
      : 'transparent'
    : kind === 'money'
      ? c.accent
      : kind === 'primary'
        ? c.ink
        : kind === 'secondary'
          ? c.chip
          : 'transparent';
  const fg: string = disabled
    ? c.disabled
    : kind === 'money'
      ? c.onAccent
      : kind === 'primary'
        ? c.onInk
        : kind === 'destructive'
          ? c.danger
          : c.text;
  const role: TypeRole = kind === 'secondary' ? 'subheadStrong' : 'button';
  return (
    <PressScale
      label={label}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          height,
          minWidth,
          alignSelf: full ? 'stretch' : 'flex-start',
          borderRadius: radius.pill,
          borderCurve: 'continuous',
          backgroundColor: bg,
          paddingHorizontal: filled ? (kind === 'secondary' || compact ? 18 : 24) : 0,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        },
        style,
      ]}>
      {icon ? <Ionicons name={icon} size={kind === 'secondary' ? 18 : 20} color={fg} /> : null}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.4}
        style={[
          typeRamp[role],
          { color: fg },
          kind === 'text' ? { textDecorationLine: 'underline' } : null,
        ]}>
        {label}
      </Text>
    </PressScale>
  );
}

/* ───────────── chips and status pills ───────────── */

export function Chip({
  label,
  selected,
  onPress,
  height = 44,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  height?: number;
}) {
  const { c } = useLab();
  return (
    <PressScale
      label={label}
      role="radio"
      selected={selected}
      onPress={() => {
        haptic.select();
        onPress?.();
      }}
      style={{
        height,
        paddingHorizontal: 18,
        borderRadius: radius.pill,
        borderCurve: 'continuous',
        justifyContent: 'center',
        backgroundColor: selected ? c.ink : c.surface,
        borderWidth: 1,
        borderColor: selected ? c.ink : c.hairline,
      }}>
      <Text
        maxFontSizeMultiplier={1.5}
        style={[typeRamp.subheadStrong, { color: selected ? c.onInk : c.text }]}>
        {label}
      </Text>
    </PressScale>
  );
}

export function StatusPill({
  label,
  tone,
  icon,
}: {
  label: string;
  tone: 'success' | 'neutral' | 'accent';
  icon?: IconName;
}) {
  const { c } = useLab();
  const bg = tone === 'success' ? c.successTint : tone === 'accent' ? c.accent : c.chip;
  const fg = tone === 'success' ? c.success : tone === 'accent' ? c.onAccent : c.text;
  return (
    <View
      style={{
        height: 28,
        paddingHorizontal: icon ? 10 : 12,
        borderRadius: radius.pill,
        backgroundColor: bg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
      }}>
      {icon ? <Ionicons name={icon} size={15} color={fg} /> : null}
      <Text maxFontSizeMultiplier={1.3} style={[typeRamp.footnoteStrong, { color: fg }]}>
        {label}
      </Text>
    </View>
  );
}

/* ───────────── surfaces ───────────── */

export function useSurface() {
  const { c, scheme } = useLab();
  return {
    card: {
      backgroundColor: c.surface,
      borderRadius: radius.card,
      borderCurve: 'continuous' as const,
      borderWidth: 1,
      borderColor: c.hairline,
    },
    raised:
      scheme === 'dark'
        ? {
            backgroundColor: c.raised,
            borderRadius: radius.card,
            borderCurve: 'continuous' as const,
          }
        : {
            backgroundColor: c.raised,
            borderRadius: radius.card,
            borderCurve: 'continuous' as const,
            boxShadow: shadow1,
          },
  };
}

export function IconTile({ name, size = 40 }: { name: IconName; size?: number }) {
  const { c } = useLab();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.input,
        borderCurve: 'continuous',
        backgroundColor: c.tint === c.surface ? c.chip : c.tint,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name={name} size={Math.round(size * 0.5)} color={c.text} />
    </View>
  );
}

export function Avatar({ initials, size = 40 }: { initials: string; size?: number }) {
  const { c } = useLab();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: c.chip,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text maxFontSizeMultiplier={1.2} style={[typeRamp.subheadStrong, { color: c.text }]}>
        {initials}
      </Text>
    </View>
  );
}

export function Hairline({ inset = 0, style }: { inset?: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useLab();
  return (
    <View style={[{ height: 1, backgroundColor: c.divider, marginHorizontal: inset }, style]} />
  );
}

/* ───────────── controls ───────────── */

export function Checkbox({ checked }: { checked: boolean }) {
  const { c } = useLab();
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: radius.checkbox,
        borderCurve: 'continuous',
        borderWidth: 1.5,
        borderColor: checked ? c.ink : c.text2,
        backgroundColor: checked ? c.ink : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {checked ? <Ionicons name="checkmark" size={17} color={c.onInk} /> : null}
    </View>
  );
}

/** A list row with a title, an optional subtitle and a checkbox at the right. */
export function CheckRow({
  title,
  subtitle,
  checked,
  onToggle,
  leading,
  height = 64,
}: {
  title: string;
  subtitle?: string;
  checked: boolean;
  onToggle: () => void;
  leading?: ReactNode;
  height?: number;
}) {
  return (
    <PressRow
      role="checkbox"
      checked={checked}
      label={title}
      onPress={() => {
        haptic.select();
        onToggle();
      }}
      style={{
        minHeight: height,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        marginHorizontal: -8,
        paddingHorizontal: 8,
        borderRadius: radius.input,
        borderCurve: 'continuous',
      }}>
      {leading}
      <View style={{ flex: 1, paddingVertical: 8 }}>
        <T v="headline">{title}</T>
        {subtitle ? (
          <T v="subhead" c="text2">
            {subtitle}
          </T>
        ) : null}
      </View>
      <Checkbox checked={checked} />
    </PressRow>
  );
}

/** Pill segmented control: chip track, raised thumb that slides (state change, 250 ms). */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  height = 44,
  label,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  height?: number;
  label?: string;
}) {
  const { c, scheme } = useLab();
  const [w, setW] = useState(0);
  const idx = Math.max(
    0,
    options.findIndex((o) => o.key === value)
  );
  const segW = w > 0 ? (w - 4) / options.length : 0;
  const x = useSharedValue(-1);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: Math.max(0, x.get()) }] }));
  const target = idx * segW;
  useEffect(() => {
    if (segW <= 0) return;
    // First layout: settle without motion. Afterwards: slide (state change, 250 ms).
    if (x.get() < 0) x.set(target);
    else x.set(withTiming(target, { duration: EXPAND_MS, easing: EASE }));
  }, [segW, target, x]);
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={{
        height,
        borderRadius: radius.pill,
        backgroundColor: c.chip,
        padding: 2,
        flexDirection: 'row',
      }}>
      {segW > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: 2,
              left: 2,
              width: segW,
              height: height - 4,
              borderRadius: radius.pill,
              backgroundColor: c.thumb,
              borderWidth: scheme === 'dark' ? 0 : 1,
              borderColor: c.hairline,
            },
            thumb,
          ]}
        />
      ) : null}
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            testID={o.label}
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (active) return;
              haptic.select();
              onChange(o.key);
            }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
              style={[typeRamp.subheadStrong, { color: active ? c.text : c.text2 }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ───────────── sticky footer ───────────── */

export function StickyFooter({
  left,
  right,
  bottomInset = 0,
}: {
  left: ReactNode;
  right: ReactNode;
  bottomInset?: number;
}) {
  const { c } = useLab();
  return (
    <View
      style={{
        backgroundColor: c.bg,
        borderTopWidth: 1,
        borderTopColor: c.divider,
        paddingTop: 14,
        paddingBottom: 14 + bottomInset,
        paddingHorizontal: 24,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
      }}>
      <View style={{ flex: 1 }}>{left}</View>
      {right}
    </View>
  );
}
