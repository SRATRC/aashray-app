// Raj Sharan, step 2: who is staying (or visiting), with each person's room. The bar keeps
// step 1's dates on the left and puts the live total on the right.
import { useEffect } from 'react';
import { View } from 'react-native';

import { FlowPage, RuleLine, type FlowSummary } from '../Flow';
import { PartyPicker } from '../Party';
import {
  attendees,
  partyFix,
  quote,
  rupees,
  stayDatesFix,
  useDraft,
  type Audience,
} from '../booking';
import { LinkBtn } from '../kit';
import { todayKey, useLab } from '../mock';
import { nav } from '../nav';

const EVERYONE: Audience[] = ['self', 'guests', 'mumukshus'];
const MYSELF: Audience[] = ['self'];

/** `dates`: what step 1's bar said (the dates and the nights, or the visit day). */
export function StayParty({ title, dates }: { title: string; dates: FlowSummary | null }) {
  const draft = useDraft();
  const { begin } = draft;
  useEffect(() => {
    begin('stay');
  }, [begin]);
  const now = useLab((s) => s.now);
  // A GUEST member can only book for themself.
  const guest = useLab((s) => s.resStatus === 'GUEST');
  const audiences = guest ? MYSELF : EVERYONE;
  // The picker moves the draft to an allowed audience after it mounts; price it that way now.
  const d = audiences.includes(draft.audience) ? draft : { ...draft, audience: audiences[0] };

  const day = d.mode === 'day';
  // Dates that went wrong after step 1 (the lab clock moved): say so, and send them back.
  const dateRule = stayDatesFix(day, d.start, day ? undefined : d.end, todayKey(now));
  const dateFix = !dateRule
    ? null
    : day
      ? d.start
        ? 'Pick a new day'
        : 'Pick your visit day'
      : !d.start
        ? 'Pick a check-in date'
        : !d.end
          ? 'Now pick a check-out date'
          : 'Pick new dates';
  const q = quote(d);
  const n = attendees(d).length;
  const summary: FlowSummary | null = dates
    ? {
        left: dates.left,
        leftSub: dates.leftSub,
        right: dateRule ? undefined : day && q.subtotal === 0 ? 'Free' : rupees(q.subtotal),
        rightSub: dateRule
          ? undefined
          : q.awaiting
            ? 'Awaiting approval'
            : `${n} ${n === 1 ? 'person' : 'people'}`,
      }
    : null;

  return (
    <FlowPage
      testID="Step page"
      title={title}
      flow="Raj Sharan"
      caption={
        day ? 'A day visit does not need a room unless you want to rest during the day.' : undefined
      }
      step={{ total: 4, at: 1 }}
      summary={summary}
      primary={{
        text: 'Continue',
        fix: dateFix ?? partyFix(d),
        onPress: () =>
          nav.push({ pathname: '/design-lab/v4/book/[type]', params: { type: 'stay', step: '3' } }),
      }}>
      {dateRule ? (
        <View style={{ gap: 4 }}>
          <RuleLine text={dateRule} />
          <View style={{ flexDirection: 'row' }}>
            <LinkBtn text="Choose dates" onPress={() => nav.back()} />
          </View>
        </View>
      ) : null}
      <PartyPicker
        audiences={audiences}
        onlyNote={guest ? 'As a guest, you can only book for yourself.' : undefined}
        room={day ? 'day' : 'stay'}
      />
    </FlowPage>
  );
}
