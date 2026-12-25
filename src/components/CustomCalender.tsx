import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { colors } from '../constants';
import { Calendar } from 'react-native-calendars';
import moment from 'moment';
import Callout from './Callout';
import type { ClosedPeriod } from '../hooks/useClosedDates';

const MIN_DATE = moment(new Date()).add(1, 'days').format('YYYY-MM-DD');

const WAITING_DOT = '#D97706';
const ATTENDING_DOT = '#16A34A';
const CROSSED_OUT = { color: colors.gray_400, textDecorationLine: 'line-through' as const };

const isWaitlist = (period: ClosedPeriod) => period.kind === 'waitlist';
const isClosed = (period: ClosedPeriod) => !isWaitlist(period) && !period.attending;

const formatPeriod = ({ from, to }: ClosedPeriod) => {
  if (from === to) return moment(from).format('D MMM');
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return `${moment(from).format(sameMonth ? 'D' : 'D MMM')} – ${moment(to).format('D MMM')}`;
};

// What the member should know about the dates just picked.
const describePick = (periods: ClosedPeriod[], start?: string, end?: string) => {
  if (!start) return null;
  const hit = periods.filter(
    ({ from, to, checkoutOnFirstDay }) =>
      start <= to &&
      (end && end > start && checkoutOnFirstDay ? end > from : (end || start) >= from)
  );
  const closed = hit.find(isClosed);
  if (closed) {
    const why = closed.name ? `Closed for ${closed.name}` : 'Closed';
    return { variant: 'error' as const, message: `${why}, ${formatPeriod(closed)}` };
  }
  const waitlist = hit.find(isWaitlist);
  return (
    waitlist && {
      variant: 'warning' as const,
      message: `Waiting list, ${formatPeriod(waitlist)}. Staff will confirm.`,
    }
  );
};

interface CustomCalenderProps {
  type?: any;
  startDay?: any;
  setStartDay?: any;
  endDay?: any;
  setEndDay?: any;
  selectedDay?: any;
  setSelectedDay?: any;
  minDate?: any;
  closedPeriods?: ClosedPeriod[];
}

const CustomCalender: React.FC<CustomCalenderProps> = ({
  type,
  startDay,
  setStartDay,
  endDay,
  setEndDay,
  selectedDay,
  setSelectedDay,
  minDate,
  closedPeriods = [],
}) => {
  const [markedDates, setMarkedDates] = useState({});
  const [disableLeftArrow, setDisableLeftArrow] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(moment(minDate || MIN_DATE).format('YYYY-MM'));

  // Closed days can still be tapped: some stays may end on the first one, and a tap says why.
  const closedDays: any = {};
  for (const period of [...closedPeriods].sort(
    (a, b) => Number(isClosed(a)) - Number(isClosed(b))
  )) {
    const crossedOut =
      type === 'period'
        ? { customTextStyle: CROSSED_OUT }
        : { customStyles: { text: CROSSED_OUT } };
    const dot = { marked: true, dotColor: isWaitlist(period) ? WAITING_DOT : ATTENDING_DOT };
    for (const d = moment(period.from); d.isSameOrBefore(period.to); d.add(1, 'days')) {
      closedDays[d.format('YYYY-MM-DD')] = isClosed(period) ? crossedOut : dot;
    }
  }
  const dotsThisMonth = closedPeriods.filter(
    (period) =>
      !isClosed(period) &&
      period.from.slice(0, 7) <= visibleMonth &&
      period.to.slice(0, 7) >= visibleMonth
  );
  const legend = [
    ...(dotsThisMonth.some(isWaitlist) ? [{ dot: WAITING_DOT, label: 'Waiting list' }] : []),
    ...dotsThisMonth
      .filter((period) => !isWaitlist(period))
      .map((period) => ({ dot: ATTENDING_DOT, label: `You are at ${period.name}` })),
  ];
  const pick =
    type === 'period'
      ? describePick(closedPeriods, startDay, endDay)
      : describePick(closedPeriods, selectedDay);

  const handlePeriodPress = (day: any) => {
    if (startDay && !endDay) {
      const date: any = {};
      for (const d = moment(startDay); d.isSameOrBefore(day.dateString); d.add(1, 'days')) {
        date[d.format('YYYY-MM-DD')] = {
          color: colors.orange,
          textColor: 'white',
        };

        if (d.format('YYYY-MM-DD') === startDay) date[d.format('YYYY-MM-DD')].startingDay = true;
        if (d.format('YYYY-MM-DD') === day.dateString)
          date[d.format('YYYY-MM-DD')].endingDay = true;
      }

      setMarkedDates(date);
      setEndDay(day.dateString);
    } else {
      setStartDay(day.dateString);
      setEndDay(null);
      setMarkedDates({
        [day.dateString]: {
          color: colors.orange,
          textColor: 'white',
          startingDay: true,
          endingDay: true,
        },
      });
    }
  };

  const handleMonthChange = (month: any) => {
    const currentMonth = moment(month.dateString).startOf('month');
    const minMonth = moment(minDate ? minDate : MIN_DATE).startOf('month');

    setDisableLeftArrow(currentMonth.isSameOrBefore(minMonth));
    setVisibleMonth(month.dateString.slice(0, 7));
  };

  return (
    <View>
      <Calendar
        className="mt-5"
        minDate={minDate ? minDate : MIN_DATE}
        initialDate={minDate ? minDate : MIN_DATE}
        disableArrowLeft={disableLeftArrow}
        onMonthChange={handleMonthChange}
        onDayPress={(day: any) => {
          if (type === 'period') {
            handlePeriodPress(day);
          } else {
            setSelectedDay(day.dateString);
          }
        }}
        markedDates={
          type === 'period'
            ? { ...closedDays, ...markedDates }
            : {
                ...closedDays,
                [selectedDay]: {
                  textColor: 'white',
                  selected: true,
                  disableTouchEvent: true,
                  selectedColor: colors.orange,
                },
              }
        }
        markingType={type ?? 'custom'}
        theme={{
          arrowColor: colors.orange,
          todayTextColor: colors.orange,
        }}
      />
      {legend.length > 0 && (
        <View className="mt-2 gap-y-1 px-4">
          {legend.map(({ dot, label }) => (
            <View key={label} className="flex-row items-center gap-x-2">
              <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dot }} />
              <Text className="flex-1 font-pregular text-xs text-gray-500">{label}</Text>
            </View>
          ))}
        </View>
      )}
      {pick && <Callout variant={pick.variant} message={pick.message} overrideStyle="mt-4" />}
    </View>
  );
};

export default CustomCalender;
