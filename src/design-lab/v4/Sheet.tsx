// The one floating sheet. Inset on all sides, all corners round. Steps cross-fade inside it
// while the sheet itself resizes, so a multi-step task never leaves the sheet.
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EASE, R, SHEET_MS, STEP_IN_MS, STEP_OUT_MS, shadowSheet, useLook } from './look';

export const sheetLayout = LinearTransition.duration(SHEET_MS).easing(EASE);

export function FloatSheet({
  children,
  style,
  grow,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Take all the room the screen gives it (form steps). */
  grow?: boolean;
}) {
  const L = useLook();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View
      layout={sheetLayout}
      style={[
        {
          marginHorizontal: 8,
          marginBottom: Math.max(insets.bottom - 26, 8),
          backgroundColor: L.card,
          borderTopLeftRadius: R.sheet,
          borderTopRightRadius: R.sheet,
          borderBottomLeftRadius: R.sheetBottom,
          borderBottomRightRadius: R.sheetBottom,
          borderCurve: 'continuous',
          boxShadow: shadowSheet,
          overflow: 'hidden',
        },
        grow ? { flex: 1 } : null,
        style,
      ]}>
      {children}
    </Animated.View>
  );
}

/** Wrap each step's content; give it a new `stepKey` to cross-fade to the next step. */
export function Step({
  stepKey,
  children,
  style,
}: {
  stepKey: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View
      key={stepKey}
      entering={FadeIn.duration(STEP_IN_MS).easing(EASE)}
      exiting={FadeOut.duration(STEP_OUT_MS)}
      layout={sheetLayout}
      style={style}>
      {children}
    </Animated.View>
  );
}

/** Sheet top row: back · tracker · trailing action. Fixed height so steps don't jump. */
export function SheetHeader({
  left,
  center,
  right,
}: {
  left?: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
}) {
  // Empty header (first step): just the sheet's top padding. Otherwise leave 16 under the
  // back button so it never crowds the title.
  const empty = !left && !center && !right;
  return (
    <View
      style={{
        height: empty ? 28 : 72,
        paddingHorizontal: 12,
        paddingTop: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}>
      <View style={{ width: 88, alignItems: 'flex-start' }}>{left}</View>
      <View style={{ flex: 1, alignItems: 'center' }}>{center}</View>
      <View style={{ width: 88, alignItems: 'flex-end', paddingRight: 8 }}>{right}</View>
    </View>
  );
}
