import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';

import { useLook } from '@/src/design-lab/v4/look';

// v4: sign in / sign up, the onboarding gate and home.
// My card opens as the system sheet, sized to the card, over whichever tab is showing.
export default function DesignLabV4Layout() {
  const L = useLook();
  // The lab's type is Plus Jakarta Sans (owner, 19 Oct). The app root does not load it, so the lab does.
  // On a load error the lab still renders. Only a face that failed falls back to the system font.
  const [fontsLoaded, fontError] = useFonts({
    'PlusJakartaSans-Regular': require('@/src/design-lab/v4/fonts/PlusJakartaSans-Regular.ttf'),
    'PlusJakartaSans-Medium': require('@/src/design-lab/v4/fonts/PlusJakartaSans-Medium.ttf'),
    'PlusJakartaSans-SemiBold': require('@/src/design-lab/v4/fonts/PlusJakartaSans-SemiBold.ttf'),
    'PlusJakartaSans-Bold': require('@/src/design-lab/v4/fonts/PlusJakartaSans-Bold.ttf'),
  });
  if (!fontsLoaded && !fontError) return null;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        contentStyle: { backgroundColor: L.brand },
      }}>
      <Stack.Screen
        name="card-sheet"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      {/* Raj Sharan, step 2: a guest's type, a short choice in a sheet sized to its rows. */}
      <Stack.Screen
        name="guest-type"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      {/* Book tab (S5b): Add someone. A form that grows (a number, then a guest's details), so
          the full-height sheet with its action in the header, where the keyboard cannot reach. */}
      <Stack.Screen
        name="add-someone"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: [1],
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      {/* S6, Review: Pay later's notice is short, so sized to its rows. Add meals (four groups
          of choices) and Add travel (every field of the real travel form, per person) scroll
          under a pinned action, so they are full-height sheets. */}
      <Stack.Screen
        name="pay-later"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      <Stack.Screen
        name="add-travel"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: [1],
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      {/* S8: the Travel tab's pickup and drop points. */}
      <Stack.Screen
        name="travel-points"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: [1],
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      <Stack.Screen
        name="add-meals"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: [1],
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      {/* The result replaces the flow: no swipe back into a paid Review. */}
      <Stack.Screen name="result" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="pending-payments" options={{ animation: 'default' }} />
      <Stack.Screen name="support" options={{ animation: 'default' }} />
      {/* S14: Maintenance and Contact are pushed pages; the maintenance form is a sheet. */}
      <Stack.Screen name="maintenance" options={{ animation: 'default' }} />
      <Stack.Screen name="contact" options={{ animation: 'default' }} />
      <Stack.Screen
        name="maintenance-sheet"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: [1],
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      {/* S13: WiFi and Menu are pushed pages; asking for a permanent code is a short sheet. */}
      <Stack.Screen name="wifi" options={{ animation: 'default' }} />
      <Stack.Screen name="menu" options={{ animation: 'default' }} />
      <Stack.Screen
        name="wifi-sheet"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      <Stack.Screen name="book/[type]" options={{ animation: 'default' }} />
      <Stack.Screen name="booking/[id]" options={{ animation: 'default' }} />
      {/* S10a: a trip's bus group, a short read-only sheet sized to its rows. */}
      <Stack.Screen
        name="bus-group"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      {/* A stay's journey, over the stay (owner, 22 Oct): sized to its rows. */}
      <Stack.Screen
        name="journey-sheet"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      {/* Bookings › Food: everyone with meals, when the circles run out of room (owner, 23 Oct). */}
      <Stack.Screen
        name="meal-people"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      {/* S10b: confirm a cancel (a booking, or the meals picked): short, sized to its rows. */}
      <Stack.Screen
        name="cancel-sheet"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      {/* S12: Profile. Details and Transaction history are pushed pages; the rest are sheets. */}
      <Stack.Screen name="profile/details" options={{ animation: 'default' }} />
      <Stack.Screen name="profile/transactions" options={{ animation: 'default' }} />
      <Stack.Screen
        name="profile/credits-sheet"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      <Stack.Screen
        name="profile/signout-sheet"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
      <Stack.Screen
        name="profile/password-sheet"
        options={{
          presentation: 'formSheet',
          animation: 'default',
          sheetAllowedDetents: [1],
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: L.bg },
        }}
      />
    </Stack>
  );
}
