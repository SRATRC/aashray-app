import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DateData } from 'react-native-calendars';
import moment from 'moment';
import { colors } from '../constants';

interface StayDayCellProps {
  date: string;
  onPress?: (day: DateData) => void;
  testID?: string;
  past: boolean;
  info: string;
  selected: boolean;
  circle: boolean;
  bandLeft?: 0 | '50%';
  bandRight?: 0 | '50%';
  tone: 'selected' | 'outside' | 'muted' | 'open';
}

// 42 of these are on screen at once, so it takes plain values and plain styles: a tap redraws only
// the days that changed.
function StayDayCell({
  date,
  onPress,
  testID,
  past,
  info,
  selected,
  circle,
  bandLeft,
  bandRight,
  tone,
}: StayDayCellProps) {
  const label = moment(date).format('dddd D MMMM YYYY');
  return (
    <Pressable
      testID={testID}
      disabled={past}
      accessibilityRole="button"
      accessibilityLabel={info ? `${label}, ${info}` : label}
      accessibilityState={{ disabled: past, selected }}
      onPress={() => onPress?.({ dateString: date } as DateData)}
      style={({ pressed }) => [styles.day, pressed && styles.pressed]}>
      {bandLeft !== undefined && (
        <View style={[styles.band, { left: bandLeft, right: bandRight }]} />
      )}
      {circle && <View style={styles.circle} />}
      <Text maxFontSizeMultiplier={1.35} style={[styles.text, styles[tone]]}>
        {Number(date.slice(8))}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  day: { height: 42, width: '100%', alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  band: { position: 'absolute', height: 34, backgroundColor: colors.orange },
  circle: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.orange,
  },
  text: { fontSize: 14, lineHeight: 21 },
  selected: { fontFamily: 'Poppins-Medium', color: 'white' },
  outside: { fontFamily: 'Poppins-Regular', color: '#d1d5db' },
  muted: { fontFamily: 'Poppins-Regular', color: colors.gray_400 },
  open: { fontFamily: 'Poppins-Medium', color: '#1f2937' },
});

export default memo(StayDayCell);
