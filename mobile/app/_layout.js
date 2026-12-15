import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

// Root layout: every file in app/ becomes a screen in this stack navigator.
// Screen-specific titles are set here as screens are added in Phase 5.
export default function RootLayout() {
  return (
    <>
      <StatusBar style="auto" />
      <Stack>
        <Stack.Screen name="index" options={{ title: 'Grocery Finder' }} />
      </Stack>
    </>
  );
}
