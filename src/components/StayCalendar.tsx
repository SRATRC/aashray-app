import React, { createContext, useContext, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Calendar, DateData } from 'react-native-calendars';
import { Ionicons } from '@expo/vector-icons';
import moment from 'moment';
import { colors } from '../constants';
import type { ClosedPeriod } from '../hooks/useClosedDates';
import type { CustomCalenderProps } from './CustomCalender';

const dates = ({ from, to }: ClosedPeriod) => {
  if (from === to) return moment(from).format('D MMM');
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return `${moment(from).format(sameMonth ? 'D' : 'D MMM')}–${moment(to).format('D MMM')}`;
};

// A day visit includes both edges. Overnight flats use the nights supplied by FlatBooking.
// A room can also touch a manual block when the stay borders an Utsav.
function affectedPeriod(periods: ClosedPeriod[], start: string, end?: string) {
  const overnight = end && start < end;
  const boundary = overnight && periods.some((p) => p.kind === 'utsav' && p.from === end);
  const hits = periods.filter((p) => {
    if (start > p.to || (end || start) < p.from) return false;
    if (!overnight) return true;
    if ((p.checkoutOnFirstDay || boundary) && end === p.from) return false;
    if (boundary && start === p.to && p.from !== p.to) return false;
    return true;
  });
  return hits.find((p) => p.kind === 'closed') ?? hits.find((p) => p.kind === 'utsav') ?? hits[0];
}

// The last day of a manual block can start a room stay only if the other
// edge touches an Utsav. FlatBooking has already excluded the last day.
function boundaryCheckout(periods: ClosedPeriod[], day: string, hit?: ClosedPeriod) {
  if (!hit || hit.kind !== 'closed' || hit.checkoutOnFirstDay || hit.to !== day || hit.from === day)
    return;
  const next = periods.find((p) => p.kind === 'utsav' && p.from > day);
  if (!next) return;
  const conflict = affectedPeriod(periods, day, next.from);
  if (!conflict || conflict.kind === 'waitlist') return next.from;
}

const messageFor = (period: ClosedPeriod) => {
  if (period.kind === 'waitlist') return `Waitlist only · ${dates(period)}`;
  if (period.attending)
    return `You are attending ${period.name}. Rooms are closed ${dates(period)}`;
  return `Closed${period.name ? ' for ' + period.name : ''} · ${dates(period)}`;
};

const Selection = createContext<{
  range: boolean;
  start?: string;
  end?: string;
  minDate: string;
  periods: ClosedPeriod[];
}>({ range: false, minDate: '', periods: [] });

function StayDay({
  date,
  onPress,
  testID,
  state,
}: {
  date?: DateData;
  onPress?: (day: DateData) => void;
  testID?: string;
  state?: string;
}) {
  const { range, start, end, minDate, periods } = useContext(Selection);
  if (!date) return null;
  const day = date.dateString;
  const past = day < minDate;
  const checkout = start && !end && day >= start;
  const period = affectedPeriod(periods, day);
  const unavailable =
    period &&
    period.kind !== 'waitlist' &&
    !(checkout && day === period.from && period.checkoutOnFirstDay);
  const endpoint = day === start || day === end;
  const inRange = !!(start && end && start < end && day >= start && day <= end);
  const muted = past || unavailable;
  const label = moment(day).format('dddd D MMMM YYYY');
  const onlyCheckout = range && !checkout && boundaryCheckout(periods, day, period);
  const info = onlyCheckout
    ? `Check out on ${moment(onlyCheckout).format('D MMMM')}`
    : checkout && period?.checkoutOnFirstDay && day === period.from
      ? 'Checkout only'
      : period
        ? messageFor(period)
        : '';
  return (
    <Pressable
      testID={testID}
      disabled={past}
      accessibilityRole="button"
      accessibilityLabel={info ? `${label}, ${info}` : label}
      accessibilityState={{ disabled: past, selected: endpoint || inRange }}
      onPress={() => onPress?.(date)}
      className="h-12 w-full items-center justify-center active:opacity-60">
      {inRange && (
        <View
          style={{
            position: 'absolute',
            height: 34,
            left: day === start ? '50%' : 0,
            right: day === end ? '50%' : 0,
            backgroundColor: colors.orange,
          }}
        />
      )}
      {endpoint && (
        <View
          style={{
            position: 'absolute',
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: colors.orange,
          }}
        />
      )}
      <View className="h-10 w-10 items-center justify-center">
        <Text
          maxFontSizeMultiplier={1.35}
          className={`text-base ${endpoint || inRange ? 'font-pmedium text-white' : state === 'disabled' ? 'font-pregular text-gray-300' : muted ? 'font-pregular text-gray-400' : 'font-pmedium text-gray-800'}`}>
          {date.day}
        </Text>
      </View>
    </Pressable>
  );
}

export default function StayCalendar({
  type,
  periods,
  minDate,
  startDay,
  endDay,
  selectedDay,
  setStartDay,
  setEndDay,
  setSelectedDay,
}: CustomCalenderProps & { periods: ClosedPeriod[]; minDate: string }) {
  const range = type === 'period';
  const start = range ? startDay : selectedDay;
  const end = range ? endDay : selectedDay;
  const [initial] = useState(start || minDate);
  const [month, setMonth] = useState(initial.slice(0, 7));
  const [rejected, setRejected] = useState<ClosedPeriod>();
  const notice = rejected ?? (start && affectedPeriod(periods, start, end));
  const requiredCheckout = range && start && !end && boundaryCheckout(periods, start, notice);
  const oneNightBeforeUtsav =
    range &&
    start &&
    end &&
    moment(end).diff(start, 'days') === 1 &&
    periods.some((p) => p.kind === 'utsav' && p.from === end);

  function changeMonth(move: () => void) {
    setRejected(undefined);
    move();
  }

  function pick({ dateString: day }: DateData) {
    const checkout = range && start && !end && day >= start;
    const hit = affectedPeriod(periods, checkout ? start : day, checkout ? day : undefined);
    const specialStart = range && !checkout && boundaryCheckout(periods, day, hit);
    if (hit && hit.kind !== 'waitlist' && !specialStart) {
      setRejected(hit);
      if (range) setStartDay('');
      else setSelectedDay(undefined);
      return;
    }
    setRejected(undefined);
    if (!range) setSelectedDay(day);
    else if (checkout) setEndDay(day);
    else setStartDay(day);
  }

  return (
    <Selection.Provider value={{ range, start, end, minDate, periods }}>
      <Calendar
        initialDate={initial}
        minDate={minDate}
        disableArrowLeft={month <= minDate.slice(0, 7)}
        onMonthChange={({ dateString }) => setMonth(dateString.slice(0, 7))}
        onPressArrowLeft={changeMonth}
        onPressArrowRight={changeMonth}
        onDayPress={pick}
        dayComponent={StayDay}
        style={{ paddingHorizontal: 0 }}
        theme={{
          arrowColor: colors.orange,
          arrowStyle: {
            minWidth: 44,
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
          },
          monthTextColor: colors.gray_900,
          textMonthFontFamily: 'Poppins-SemiBold',
          textDayHeaderFontFamily: 'Poppins-Medium',
          textDayHeaderFontSize: 13,
          textSectionTitleColor: colors.gray_500,
          weekVerticalMargin: 0,
        }}
      />
      {(notice || oneNightBeforeUtsav) && (
        <View className="mt-2 flex-row items-center gap-x-2 px-2">
          <Ionicons
            name={rejected || requiredCheckout ? 'information-circle-outline' : 'time-outline'}
            size={20}
            color={colors.gray_700}
          />
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="flex-1 font-pmedium text-sm text-gray-700">
            {requiredCheckout
              ? `Check out on ${moment(requiredCheckout).format('D MMM')} for this stay.`
              : notice
                ? messageFor(notice)
                : 'Waitlist only for one night before an Utsav.'}
            {rejected && !notice.attending
              ? range
                ? '. Pick new dates.'
                : '. Pick another day.'
              : ''}
          </Text>
        </View>
      )}
    </Selection.Provider>
  );
}
