import { Platform } from 'react-native';

// The Android emulator runs in its own virtual network where "localhost" is the
// emulator itself; 10.0.2.2 is its alias for the host computer.
const DEFAULT_API_URL = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';

// Expo inlines EXPO_PUBLIC_* variables at bundle time, which only works when
// the variable is referenced by its full literal name, as it is here.
const configuredUrl = process.env.EXPO_PUBLIC_API_URL;

/** Base URL of the Express backend, with no trailing slash. */
export const API_BASE_URL = (configuredUrl || DEFAULT_API_URL).replace(/\/+$/, '');
