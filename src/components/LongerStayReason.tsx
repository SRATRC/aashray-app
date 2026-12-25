import { View } from 'react-native';
import React from 'react';
import * as Sentry from '@sentry/react-native';
import Callout from './Callout';
import FormField from './FormField';

const OVER_NIGHT_LIMIT = 'ROLLING_WINDOW_LIMIT';

const findOverLimit = (validationData: any) =>
  [...(validationData?.roomDetails ?? []), ...(validationData?.flatDetails ?? [])]
    .filter((stay: any) => stay.holdReason === OVER_NIGHT_LIMIT)
    .sort((a: any, b: any) => b.holdReasonMeta.windowNights - a.holdReasonMeta.windowNights)[0];

export const isOverNightLimit = (validationData: any) => !!findOverLimit(validationData);

interface LongerStayReasonProps {
  validationData: any;
  value: string;
  onChange: (reason: string) => void;
}

const LongerStayReason: React.FC<LongerStayReasonProps> = ({ validationData, value, onChange }) => {
  const stay = findOverLimit(validationData);
  if (!stay) return null;
  const { windowNights: nights, limit } = stay.holdReasonMeta;

  return (
    <View className="mb-4 mt-2 w-full gap-y-4 px-4">
      <Callout
        variant="warning"
        message={`This makes ${nights} nights in 30 days. Staff approve anything over ${limit}.`}
      />
      {/* The reason can be about health, so it stays out of error replays. */}
      <Sentry.Mask>
        <FormField
          text="Reason for longer stay"
          value={value}
          placeholder="e.g. Seva, study, health"
          handleChangeText={onChange}
          autoCapitalize="sentences"
          maxLength={255}
        />
      </Sentry.Mask>
    </View>
  );
};

export default LongerStayReason;
