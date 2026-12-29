import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';

import { openCardSheet } from '@/src/design-lab/v4/Tabs';
import { useLook } from '@/src/design-lab/v4/look';

// The system tab bar: Liquid Glass on iOS 26, Material 3 navigation bar on Android. On iOS
// 26 and later the card is the trailing button set apart from the bar. iOS 26 only sets
// apart the search slot, so there the card takes it. iOS 27 can set apart any tab. Older
// iOS would label the search slot "Search", so there the card is a plain tab.
// Icons: one rule for every tab, a line drawing that fills in when selected. The card has
// no filled form, and it is never selected. Android has no set-apart slot, so there the
// card leaves the bar and floats over home as its own button.
const IOS = Platform.OS === 'ios' ? parseInt(String(Platform.Version), 10) : 0;
const IOS_26 = IOS === 26;
const IOS_27 = IOS >= 27;

// Android draws the tab icons from the icon font the app already ships. Expo 58's `md` names
// need the expo-symbols package, which the app does not have (the bar would not render).
const md = (outline: string, filled: string = outline) =>
  Platform.OS === 'android'
    ? {
        src: {
          default: (
            <NativeTabs.Trigger.VectorIcon
              family={MaterialCommunityIcons}
              name={outline as never}
            />
          ),
          selected: (
            <NativeTabs.Trigger.VectorIcon family={MaterialCommunityIcons} name={filled as never} />
          ),
        },
      }
    : {};

export default function DesignLabV4Tabs() {
  const L = useLook();
  return (
    <NativeTabs
      tintColor={L.accent}
      minimizeBehavior="onScrollDown"
      backgroundColor={Platform.OS === 'android' ? L.card : undefined}
      indicatorColor={L.accentTint}
      labelVisibilityMode="labeled">
      {/* Home's and Book's heroes run under the status bar, so they set their own insets. */}
      <NativeTabs.Trigger name="home" disableAutomaticContentInsets={Platform.OS === 'ios'}>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'house', selected: 'house.fill' }}
          {...md('home-outline', 'home')}
        />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="book" disableAutomaticContentInsets={Platform.OS === 'ios'}>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'plus.circle', selected: 'plus.circle.fill' }}
          {...md('plus-circle-outline', 'plus-circle')}
        />
        <NativeTabs.Trigger.Label>Book</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="bookings">
        <NativeTabs.Trigger.Icon
          sf={{ default: 'suitcase', selected: 'suitcase.fill' }}
          {...md('bag-suitcase-outline', 'bag-suitcase')}
        />
        <NativeTabs.Trigger.Label>Bookings</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person', selected: 'person.fill' }}
          {...md('account-outline', 'account')}
        />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger
        name="card"
        role={IOS_26 ? 'search' : undefined}
        // iOS 27: the one tab the bar sets apart (Expo 58 has a prop for it).
        prominent={IOS_27}
        // iOS 26.1 and later build the bar from tabs, and only a real search tab is set apart.
        unstable_nativeProps={IOS_26 ? { ios: { role: 'search' } } : undefined}
        hidden={Platform.OS === 'android'}
        // The button opens the card as a sheet. The tab itself is never selected.
        disabled
        listeners={{ tabPress: openCardSheet }}
        accessibilityLabel="My QR">
        <NativeTabs.Trigger.Icon sf="qrcode" {...md('qrcode')} />
        <NativeTabs.Trigger.Label>My QR</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
