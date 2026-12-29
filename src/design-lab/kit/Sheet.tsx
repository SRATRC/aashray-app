// Bottom sheet for the lab: gorhom modal, themed, 36 × 5 handle, dimmed backdrop.
// The modal renders in a portal at the app root, outside the lab theme provider, so the
// theme is read here and handed back to the sheet content.
import {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetView,
  type BottomSheetBackdropProps,
  type BottomSheetFooterProps,
} from '@gorhom/bottom-sheet';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LabThemeContext, useLab } from '../theme';
import { radius } from '../tokens';
import { Icon, PressScale, T } from './core';

export function LabSheet({
  open,
  onClose,
  children,
  snapPoints,
  index = 0,
  scroll,
  onReady,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Fixed detents (for example ['60%', '90%']). Leave out for content height. */
  snapPoints?: string[];
  index?: number;
  scroll?: boolean;
  onReady?: (api: { snapTo: (i: number) => void }) => void;
  /** Optional pinned footer (for example a Pay button). Leave out for no footer. */
  footer?: ReactNode;
}) {
  const ref = useRef<BottomSheetModal>(null);
  const theme = useLab();
  const { c, scheme } = theme;
  const insets = useSafeAreaInsets();
  const [footH, setFootH] = useState(0);
  const shown = useRef(false);

  useEffect(() => {
    // Never dismiss a sheet that was not presented: gorhom leaves it in a "dismissing"
    // state and the next present() then draws nothing.
    if (open) {
      shown.current = true;
      ref.current?.present();
    } else if (shown.current) {
      shown.current = false;
      ref.current?.dismiss();
    }
  }, [open]);

  // The modal lives in a portal at the app root, so it outlives its screen. Close it when the
  // screen loses focus (a deep link or a push landed on another screen).
  useFocusEffect(
    useCallback(
      () => () => {
        if (shown.current) {
          shown.current = false;
          ref.current?.dismiss();
        }
      },
      []
    )
  );

  useEffect(() => {
    onReady?.({ snapTo: (i) => ref.current?.snapToIndex(i) });
  }, [onReady]);

  const backdrop = useCallback(
    (p: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...p}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={scheme === 'dark' ? 0.6 : 0.4}
        pressBehavior="close"
      />
    ),
    [scheme]
  );

  const sheetBg = scheme === 'dark' ? c.surface : c.bg;
  const renderFooter = useCallback(
    (p: BottomSheetFooterProps) => (
      <BottomSheetFooter {...p}>
        <LabThemeContext.Provider value={theme}>
          <View
            onLayout={(e) => setFootH(e.nativeEvent.layout.height)}
            style={{
              backgroundColor: sheetBg,
              borderTopWidth: 1,
              borderTopColor: c.hairline,
              paddingHorizontal: 24,
              paddingTop: 12,
              paddingBottom: insets.bottom + 8,
            }}>
            {footer}
          </View>
        </LabThemeContext.Provider>
      </BottomSheetFooter>
    ),
    [footer, theme, sheetBg, c.hairline, insets.bottom]
  );

  const body = (
    <LabThemeContext.Provider value={theme}>
      <View
        style={{
          paddingHorizontal: 24,
          paddingBottom: footer ? footH + 16 : insets.bottom + 16,
        }}>
        {children}
      </View>
    </LabThemeContext.Provider>
  );

  return (
    <BottomSheetModal
      ref={ref}
      index={index}
      snapPoints={snapPoints}
      enableDynamicSizing={!snapPoints}
      onDismiss={onClose}
      // gorhom groups the sheet as one accessible element: VoiceOver and the UI driver then
      // cannot reach the rows inside it.
      accessible={false}
      backdropComponent={backdrop}
      footerComponent={footer ? renderFooter : undefined}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backgroundStyle={{
        backgroundColor: scheme === 'dark' ? c.surface : c.bg,
        borderRadius: radius.sheet,
      }}
      handleIndicatorStyle={{ width: 36, height: 5, backgroundColor: c.hairline }}>
      {scroll ? (
        <BottomSheetScrollView keyboardShouldPersistTaps="handled">{body}</BottomSheetScrollView>
      ) : (
        <BottomSheetView>{body}</BottomSheetView>
      )}
    </BottomSheetModal>
  );
}

/** Sheet title row: title 2 at the left, a 44 close circle at the right. */
export function SheetHeader({ title, onClose }: { title: string; onClose: () => void }) {
  const { c } = useLab();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 4,
        paddingBottom: 16,
      }}>
      <T v="title2" accessibilityRole="header">
        {title}
      </T>
      <PressScale
        label="Close"
        onPress={onClose}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: c.chip,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Icon name="close" size={18} />
        </View>
      </PressScale>
    </View>
  );
}
