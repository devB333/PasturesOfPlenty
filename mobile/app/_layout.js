import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { AppProvider } from '../context/AppProvider';
import { fontFamily } from '../components/Text';
import { colors, fontName, type } from '../utils/theme';

// Root layout: every file in app/ becomes a screen in this stack navigator.
//
//   /                               Home: enter a recipe, previous recipes
//   /recipes/[id]                   Recipe: review and edit the ingredients
//   /recipes/[id]/search            Find stores: location, distance, sort order
//   /recipes/[id]/results           Stores: ranked results
//   /recipes/[id]/store/[storeId]   Store: what to buy there
export default function RootLayout() {
  // The pixel font ships with the app. Nothing is drawn until it is ready, so
  // text never appears in one font and then jumps to another. If it cannot be
  // loaded the app still opens, in the system's font.
  const [fontsLoaded, fontError] = useFonts({ [fontName]: require('../assets/fonts/VT323-Regular.ttf') });
  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: colors.background }} />;

  return (
    <AppProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          // The bar is one flat color; each screen continues it downward as a
          // dithered gradient (components/Screen.js).
          headerStyle: { backgroundColor: colors.glow },
          headerShadowVisible: false,
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text, fontFamily, fontSize: type.title - 4 },
          headerBackTitleStyle: { fontFamily, fontSize: type.body },
          headerBackTitle: 'Back',
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Grocery Finder' }} />
        <Stack.Screen name="recipes/[id]/index" options={{ title: 'Recipe' }} />
        <Stack.Screen name="recipes/[id]/search" options={{ title: 'Find stores' }} />
        <Stack.Screen name="recipes/[id]/results" options={{ title: 'Stores' }} />
        <Stack.Screen name="recipes/[id]/store/[storeId]" options={{ title: 'Store' }} />
      </Stack>
    </AppProvider>
  );
}
