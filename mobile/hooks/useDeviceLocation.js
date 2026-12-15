import { useCallback, useRef, useState } from 'react';
import * as Location from 'expo-location';

const MESSAGES = {
  denied:
    'Location permission was not granted. You can allow it in your device or browser settings, or enter a location below instead.',
  unavailable: 'Location services are turned off on this device. Turn them on, or enter a location below instead.',
  failed: 'Your location could not be determined. Try again, or enter a location below instead.',
};

/**
 * Asks for the device's location, once, when `request` is called. Nothing is
 * asked for until then: the permission prompt appears only after the user
 * presses the button.
 *
 * @returns {{
 *   status: 'idle' | 'requesting' | 'denied' | 'unavailable' | 'failed',
 *   message: string | null,  // explanation when the request did not succeed
 *   request: () => Promise<{ latitude: number, longitude: number } | null>,
 * }}
 */
export function useDeviceLocation() {
  const [status, setStatus] = useState('idle');
  const busy = useRef(false);

  const request = useCallback(async () => {
    if (busy.current) return null;
    busy.current = true;
    setStatus('requesting');

    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setStatus('denied');
        return null;
      }

      // City-block accuracy is plenty for "stores within 10 miles", and it is
      // faster and lighter on the battery than a precise fix.
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setStatus('idle');
      return { latitude: position.coords.latitude, longitude: position.coords.longitude };
    } catch {
      // Permission was granted but no position came back. Find out whether
      // location is switched off altogether, to give the right advice.
      const enabled = await Location.hasServicesEnabledAsync().catch(() => true);
      setStatus(enabled ? 'failed' : 'unavailable');
      return null;
    } finally {
      busy.current = false;
    }
  }, []);

  return { status, message: MESSAGES[status] ?? null, request };
}
