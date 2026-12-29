import { router, type Href } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, PressRow, T } from '@/src/design-lab/kit/core';
import { useLab } from '@/src/design-lab/theme';

const BUILT: { name: string; href: string; note: string }[] = [
  {
    name: 'V4 Sign in / sign up',
    href: '/design-lab/v4/entry',
    note: '?step=phone|password|forgot|sent|code|create ?fail=1',
  },
  {
    name: 'V4 Onboarding',
    href: '/design-lab/v4/gate',
    note: '?step=photo|personal|contact|identity|address|done ?fail=1',
  },
  { name: 'V4 Home', href: '/design-lab/v4/home', note: '?show=empty|loading|error ?meals=0' },
];
const LATER = ['Confirm & pay', 'Gate pass', 'Today'];

export default function DesignLabIndex() {
  const { c } = useLab();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingHorizontal: 24,
        paddingBottom: 40,
      }}>
      <T v="largeTitle">Design lab</T>
      <T v="subhead" c="text2" style={{ marginTop: 4, marginBottom: 20 }}>
        Prototype screens, mock data only.
      </T>
      {BUILT.map((e) => (
        <PressRow
          key={e.href}
          role="button"
          label={e.name}
          onPress={() => router.push(e.href as Href)}
          style={{
            minHeight: 64,
            flexDirection: 'row',
            alignItems: 'center',
            borderBottomWidth: 1,
            borderBottomColor: c.divider,
          }}>
          <View style={{ flex: 1, paddingVertical: 10 }}>
            <T v="headline">{e.name}</T>
            <T v="footnote" c="text2">
              {e.note}
            </T>
          </View>
          <Icon name="chevron-forward" size={18} c="text2" />
        </PressRow>
      ))}
      <T v="footnoteStrong" c="text2" style={{ marginTop: 28, marginBottom: 4 }}>
        Later slices
      </T>
      {LATER.map((name) => (
        <View
          key={name}
          style={{
            minHeight: 52,
            justifyContent: 'center',
            borderBottomWidth: 1,
            borderBottomColor: c.divider,
          }}>
          <T v="body" c="text2">
            {name}
          </T>
        </View>
      ))}
    </ScrollView>
  );
}
