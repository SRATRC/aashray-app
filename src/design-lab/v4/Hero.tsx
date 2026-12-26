// The blush hero frame Home uses, for other tabs (Book). The fade and the ride depth come
// from Home's file unchanged, so the two frames stay one shape. Home keeps its own copy of
// this frame: changing Home needs the owner's OK.
import { useIsFocused } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop } from './Backdrop';
import { HeroFade, RIDE } from './Home';
import { Bars } from './kit';
import { useLook } from './look';

/**
 * A tab's root: the brand hero under the status bar, then the page on L.bg. `lead` rides up
 * into the hero by RIDE. `still` holds the backdrop blobs in place.
 */
export function HeroPage({
  testID,
  hero,
  lead,
  children,
  still,
}: {
  testID: string;
  hero: ReactNode;
  lead: ReactNode;
  children?: ReactNode;
  still?: boolean;
}) {
  const L = useLook();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [heroH, setHeroH] = useState(300);
  const focused = useIsFocused();

  // Once the hero scrolls away, a page-coloured strip covers the status bar.
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.set(e.contentOffset.y);
  });
  const edge = heroH - insets.top - 24;
  const scrim = useAnimatedStyle(() => ({
    opacity: interpolate(y.get(), [edge - 40, edge], [0, 1], 'clamp'),
  }));

  return (
    <View style={{ flex: 1, backgroundColor: L.bg }}>
      {/* The scroll view comes first: the system tab bar tracks the first one it finds. */}
      <Animated.ScrollView
        testID={testID}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1 }}>
        {/* Brand colour above the top so a pull-down never shows a white gap. */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -winH,
            left: 0,
            right: 0,
            height: winH * 1.5,
            backgroundColor: L.brand,
          }}
        />
        <View
          onLayout={(e) => setHeroH(e.nativeEvent.layout.height)}
          style={{
            paddingTop: insets.top + 8,
            paddingHorizontal: 24,
            paddingBottom: RIDE + 24,
            gap: 24,
            overflow: 'hidden',
          }}>
          <View style={StyleSheet.absoluteFill}>
            <Backdrop still={still} />
            <HeroFade />
          </View>
          {hero}
        </View>
        <View
          style={{
            flexGrow: 1,
            backgroundColor: L.bg,
            // iOS: the system tab bar floats over the page. Android: it sits below it.
            paddingBottom: Platform.OS === 'ios' ? insets.bottom + 80 : 32,
            gap: 36,
          }}>
          <View style={{ marginTop: -RIDE }}>{lead}</View>
          {children}
        </View>
      </Animated.ScrollView>

      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: insets.top,
            backgroundColor: L.bg,
          },
          scrim,
        ]}
      />
      {/* Only the tab on screen sets the status bar. */}
      {focused ? <Bars style="dark" /> : null}
    </View>
  );
}
