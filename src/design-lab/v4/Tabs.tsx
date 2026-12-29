// The tabs beside Home. Book, Bookings and Profile are not in the lab yet. My card is the
// old QR modal's content: name, card ID, the code, where to show it. Its button opens it
// as a sheet over the tab you are on.
import { router, useIsFocused, useRoute } from 'expo-router';
import { useEffect } from 'react';
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native';
// @ts-ignore
import QRCodeStyled from 'react-native-qrcode-styled';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { Bars, CircleBtn, Ico, ObjectSlot, Press, Txt, type IcoName } from './kit';
import { R, shadowBar, shadowCard, useLook } from './look';
import { member, useSession } from './mock';

/** The card tab's route key. The router makes a new one each launch, and the tab bar needs
 * it on iOS 27 to set the card apart. */
export const useCardKey = create<{ key?: string }>(() => ({}));

/** Set as the sheet starts to open, so a quick second tap can't stack another one. */
const useCardSheet = create<{ open: boolean }>(() => ({ open: false }));

export function openCardSheet() {
  if (useCardSheet.getState().open) return;
  useCardSheet.setState({ open: true });
  router.push('/design-lab/v4/card-sheet');
}

const ANDROID = Platform.OS === 'android';

/** Room the floating card button takes at the bottom of Android's home: its height + gap. */
export const FAB_SPACE = ANDROID ? 56 + 16 : 0;

/** Android: My card floats at the bottom right of home, just above the bar (owner, 14 Oct:
 * home only). iOS sets the card apart in the bar itself. */
export function CardFab() {
  const L = useLook();
  if (!ANDROID) return null;
  return (
    <Press
      label="My QR"
      onPress={openCardSheet}
      style={{
        position: 'absolute',
        right: 16,
        bottom: 16,
        height: 56,
        borderRadius: R.pill,
        borderCurve: 'continuous',
        backgroundColor: L.accent,
        boxShadow: shadowBar,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingLeft: 20,
        paddingRight: 24,
      }}>
      <Ico name="qr-code-outline" size={22} color={L.accentInk} />
      <Txt v="button" color={L.accentInk}>
        My QR
      </Txt>
    </Press>
  );
}

/** The tab's root scroll view, first in the screen so the system bar can track it. */
export function TabPage({
  title,
  children,
  float,
}: {
  title: string;
  children: React.ReactNode;
  /**
   * An action that floats just above the tab bar while it matters (Bookings › Food's Cancel).
   * Pass null while nothing floats: the page keeps one shape, so it keeps its scroll when the
   * action comes and goes, and the action can leave with its own motion.
   */
  float?: React.ReactNode;
}) {
  const L = useLook();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const page = (
    <ScrollView
      testID={`${title} page`}
      style={{ flex: 1, backgroundColor: L.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        paddingHorizontal: 24,
        // iOS insets the page itself. Android draws it under the status bar.
        paddingTop: (ANDROID ? insets.top : 0) + 16,
        // Room under the last card for the floating action, so it never covers it.
        paddingBottom: float ? 32 + 72 : 32,
        gap: 24,
      }}>
      {focused ? <Bars style="dark" /> : null}
      <Txt v="display">{title}</Txt>
      {children}
    </ScrollView>
  );
  if (float === undefined) return page;
  return (
    <View style={{ flex: 1 }}>
      {page}
      {/* Just above the tab bar. On iOS a tab's bottom inset already holds the native bar. */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          bottom: insets.bottom + (ANDROID ? 80 + 12 : 12),
        }}>
        {float}
      </View>
    </View>
  );
}

export function Placeholder({ title, icon }: { title: string; icon: IcoName }) {
  return (
    <TabPage title={title}>
      <View style={{ alignItems: 'center', gap: 16, paddingTop: 48 }}>
        <ObjectSlot icon={icon} />
        <Txt v="sub" center>
          This screen isn&apos;t in the lab yet.
        </Txt>
      </View>
    </TabPage>
  );
}

/** The card's own tab. Only code reaches it: the card button opens the sheet instead. */
export function CardTab() {
  const { key } = useRoute();
  useEffect(() => {
    useCardKey.setState({ key });
  }, [key]);
  return (
    <TabPage title="My QR">
      <CardBody />
    </TabPage>
  );
}

/** The card as a sheet over the tab you were on. Swipe down or tap Close to leave. */
export function CardSheet() {
  const insets = useSafeAreaInsets();
  useEffect(() => {
    useCardSheet.setState({ open: true });
    return () => useCardSheet.setState({ open: false });
  }, []);
  return (
    <View
      testID="Card sheet"
      style={{
        paddingHorizontal: 24,
        paddingTop: 28,
        // iOS adds the home indicator's space under a sheet sized to its content.
        paddingBottom: Platform.OS === 'ios' ? 0 : insets.bottom + 16,
        gap: 24,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt v="title">My QR</Txt>
        <CircleBtn icon="close" label="Close" onPress={() => router.back()} />
      </View>
      <CardBody />
    </View>
  );
}

function CardBody() {
  const L = useLook();
  // Native tabs mount every tab at launch, before home has a new sign-up's name.
  const name = useSession((s) => s.name);
  const { width } = useWindowDimensions();
  const qrSize = Math.min(width - 48 - 48, 300);
  const pieceSize = Math.max(8, Math.floor(qrSize / 35));
  return (
    <>
      <View
        style={{
          backgroundColor: L.card,
          borderRadius: R.card,
          borderCurve: 'continuous',
          boxShadow: shadowCard,
          padding: 24,
          gap: 20,
          alignItems: 'center',
        }}>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Txt v="headline" center>
            {name ?? member.full}
          </Txt>
          <Txt v="sub" center selectable style={{ fontVariant: ['tabular-nums'] }}>
            Card ID: {member.cardno}
          </Txt>
        </View>
        <QRCodeStyled
          data={member.cardno}
          style={{ width: qrSize, height: qrSize, backgroundColor: '#FFFFFF' }}
          padding={20}
          pieceSize={pieceSize}
          color="#111111"
          errorCorrectionLevel="H"
          pieceBorderRadius={4}
          isPiecesGlued
          outerEyesOptions={{ borderRadius: 16, color: '#111111' }}
          innerEyesOptions={{ borderRadius: 12, color: '#111111' }}
        />
      </View>
      <Txt v="sub" center>
        Show this code at the counter for check-in, meals, and other services.
      </Txt>
    </>
  );
}
