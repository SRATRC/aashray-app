// Rows and groups shared by Review's add-on sheets and the travel form inside them.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Tick } from '../BookHub';
import { Press, Txt, haptic } from '../kit';
import { R, useLook } from '../look';

/** A tick or radio row in a sheet's card. With `reason` it is off: no handler, reason shown. */
export function PickRow({
  title,
  sub,
  on,
  role,
  first,
  reason,
  onPress,
}: {
  title: string;
  sub?: string;
  on: boolean;
  role: 'checkbox' | 'radio';
  first?: boolean;
  reason?: string;
  onPress: () => void;
}) {
  const L = useLook();
  return (
    <Press
      testID={title}
      label={[title, reason ?? sub].filter(Boolean).join(', ')}
      role={role}
      selected={on}
      disabled={!!reason}
      hint={reason}
      scaleTo={0.99}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{
        minHeight: sub || reason ? 60 : 52,
        paddingHorizontal: 20,
        // S9: a two-line caption (a reason, a long package line) keeps air above and below it.
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: L.hair,
      }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="body" c={reason ? 'ink3' : 'ink'} style={{ fontFamily: L.sansMedium }}>
          {title}
        </Txt>
        {reason || sub ? <Txt v="caption">{reason ?? sub}</Txt> : null}
      </View>
      {reason ? null : <Tick on={on} radio={role === 'radio'} />}
    </Press>
  );
}

/** A headline over one white card of rows. S8: `flat` sits inside a card already (the Book
 * tab): a small header over the rows, in line with them, and no card of its own. */
export function Group({
  title,
  testID,
  flat,
  children,
}: {
  title: string;
  testID?: string;
  flat?: boolean;
  children: ReactNode;
}) {
  const L = useLook();
  if (flat) {
    return (
      <View testID={testID} style={{ gap: 2 }}>
        <Txt v="caption" accessibilityRole="header" style={{ paddingHorizontal: 20 }}>
          {title}
        </Txt>
        <View>{children}</View>
      </View>
    );
  }
  return (
    <View testID={testID} style={{ gap: 10 }}>
      <Txt v="headline" accessibilityRole="header">
        {title}
      </Txt>
      <View
        style={{
          backgroundColor: L.card,
          borderRadius: R.card,
          borderCurve: 'continuous',
          overflow: 'hidden',
        }}>
        {children}
      </View>
    </View>
  );
}

export const toggle = <T,>(xs: T[], x: T) =>
  xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x];
