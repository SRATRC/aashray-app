import React, { useState } from 'react';
import { View } from 'react-native';
import { colors } from '../constants';
import { Calendar } from 'react-native-calendars';
import moment from 'moment';
import StayCalendar from './StayCalendar';
import type { ClosedPeriod } from '../hooks/useClosedDates';
import { withStableHandlers } from '../utils/withStableHandlers';

const MIN_DATE = moment(new Date()).add(1, 'days').format('YYYY-MM-DD');

export interface CustomCalenderProps {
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

const CustomCalender = (props: CustomCalenderProps) =>
  props.closedPeriods ? (
    <StayCalendar {...props} minDate={props.minDate || MIN_DATE} periods={props.closedPeriods} />
  ) : (
    <PlainCalendar {...props} />
  );

const calendarTheme = { arrowColor: colors.orange, todayTextColor: colors.orange };
const MonthCalendar = withStableHandlers(Calendar);

const PlainCalendar: React.FC<CustomCalenderProps> = ({
  type,
  startDay,
  setStartDay,
  endDay,
  setEndDay,
  selectedDay,
  setSelectedDay,
  minDate,
}) => {
  const [markedDates, setMarkedDates] = useState({});
  const [disableLeftArrow, setDisableLeftArrow] = useState(false);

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
  };

  return (
    <View>
      <MonthCalendar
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
            ? markedDates
            : {
                [selectedDay]: {
                  textColor: 'white',
                  selected: true,
                  disableTouchEvent: true,
                  selectedColor: colors.orange,
                },
              }
        }
        markingType={type ?? 'custom'}
        theme={calendarTheme}
      />
    </View>
  );
};

export default withStableHandlers(CustomCalender);
