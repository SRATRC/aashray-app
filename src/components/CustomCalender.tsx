import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { colors } from '../constants';
import { Calendar } from 'react-native-calendars';
import moment from 'moment';
import type { ClosedPeriod } from '../hooks/useClosedDates';

const MIN_DATE = moment(new Date()).add(1, 'days').format('YYYY-MM-DD');

const CLOSED = { background: colors.gray_200, text: colors.gray_500 };
const WAITLIST = { background: '#FEF3C7', text: '#b45309' };
const ATTENDING = { background: colors.secondary_50, text: colors.black };

const describePeriod = ({ kind, name, attending }: ClosedPeriod) => {
  if (kind === 'waitlist') return { ...WAITLIST, label: 'Waiting list' };
  if (kind === 'closed') return { ...CLOSED, label: 'Closed' };
  return attending
    ? { ...ATTENDING, label: `${name} (you are attending)` }
    : { ...CLOSED, label: `Closed for ${name}` };
};

const formatPeriod = ({ from, to }: ClosedPeriod) =>
  from === to
    ? moment(from).format('D MMM')
    : `${moment(from).format('D MMM')} - ${moment(to).format('D MMM')}`;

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

  // Closed days are only coloured, not disabled: some stays may still end on the first one.
  const closedDays: any = {};
  for (const period of closedPeriods) {
    const { background, text } = describePeriod(period);
    for (const d = moment(period.from); d.isSameOrBefore(period.to); d.add(1, 'days')) {
      const day = d.format('YYYY-MM-DD');
      // Where periods overlap, the server refuses the stay, so a waiting list never hides a closure.
      if (period.kind === 'waitlist' && closedDays[day]) continue;
      closedDays[day] =
        type === 'period'
          ? {
              color: background,
              textColor: text,
              startingDay: day === period.from,
              endingDay: day === period.to,
            }
          : { selected: true, selectedColor: background, selectedTextColor: text };
    }
  }
  const closedThisMonth = closedPeriods.filter(
    ({ from, to }) => from.slice(0, 7) <= visibleMonth && to.slice(0, 7) >= visibleMonth
  );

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
        markingType={type}
        theme={{
          arrowColor: colors.orange,
          todayTextColor: colors.orange,
        }}
      />
      {closedThisMonth.map((period) => {
        const { background, label } = describePeriod(period);
        return (
          <View
            key={`${period.from}-${period.to}-${label}`}
            className="mt-2 flex-row items-center gap-x-2 px-2">
            <View className="h-3 w-3 rounded-full" style={{ backgroundColor: background }} />
            <Text className="flex-1 font-pregular text-sm text-gray-600">{label}</Text>
            <Text className="font-pregular text-sm text-gray-600">{formatPeriod(period)}</Text>
          </View>
        );
      })}
    </View>
  );
};

export default CustomCalender;
