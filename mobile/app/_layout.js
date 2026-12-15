import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppProvider } from '../context/AppProvider';
import { colors } from '../utils/theme';

// Root layout: every file in app/ becomes a screen in this stack navigator.
//
//   /                               Home: enter a recipe, previous recipes
//   /recipes/[id]                   Recipe: review and edit the ingredients
//   /recipes/[id]/search            Find stores: location, distance, sort order
//   /recipes/[id]/results           Stores: ranked results
//   /recipes/[id]/store/[storeId]   Store: what to buy there
export default function RootLayout() {
  return (
    <AppProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text },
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
