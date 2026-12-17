// Mock bottom tab bar (SPEC-v2 §1 Tab bar). Lab screens render it themselves.
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLab } from '../theme';
import { typeRamp } from '../tokens';
import { haptic, usePressed, type IconName } from './core';

export type LabTab = 'home' | 'book' | 'gate' | 'bookings' | 'profile';

const TABS: { key: LabTab; label: string; icon: string; href?: string }[] = [
  { key: 'home', label: 'Home', icon: 'home', href: '/design-lab/home' },
  { key: 'book', label: 'Book', icon: 'add-circle', href: '/design-lab/book' },
  { key: 'gate', label: 'Gate pass', icon: 'qr-code' },
  { key: 'bookings', label: 'Bookings', icon: 'calendar' },
  { key: 'profile', label: 'Profile', icon: 'person-circle' },
];

export function TabBar({ active }: { active: LabTab }) {
  const { c } = useLab();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tabbar"
      style={{
        flexDirection: 'row',
        backgroundColor: c.bg,
        borderTopWidth: 1,
        borderTopColor: c.divider,
        paddingBottom: insets.bottom,
      }}>
      {TABS.map((t) => (
        <TabItem key={t.key} t={t} on={t.key === active} />
      ))}
    </View>
  );
}

function TabItem({ t, on }: { t: (typeof TABS)[number]; on: boolean }) {
  const { c } = useLab();
  const { pressed, handlers } = usePressed();
  const color = on ? c.accentText : c.text2;
  const name = (on ? t.icon : `${t.icon}-outline`) as IconName;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={t.label}
      testID={t.label}
      accessibilityState={{ selected: on }}
      onPress={() => {
        haptic.select();
        if (on || !t.href) return;
        router.replace(t.href as Href);
      }}
      {...handlers}
      style={{
        flex: 1,
        height: 50,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        opacity: pressed ? 0.6 : 1,
      }}>
      <Ionicons name={name} size={26} color={color} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.15}
        style={[typeRamp.tab, { color }, on ? { fontWeight: '600' } : null]}>
        {t.label}
      </Text>
    </Pressable>
  );
}
