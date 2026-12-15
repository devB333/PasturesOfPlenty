import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { API_BASE_URL } from '../utils/config';

const HEADINGS = {
  checking: 'Checking backend…',
  connected: 'Backend connected',
  error: 'Backend unreachable',
};

/**
 * Shows the result of the backend health check.
 *
 * @param {{
 *   status: 'checking' | 'connected' | 'error',
 *   health: object | null,
 *   error: Error | null,
 *   onRetry: () => void,
 * }} props
 */
export function BackendStatusCard({ status, health, error, onRetry }) {
  return (
    <View style={[styles.card, styles[status]]} testID="backend-status" accessibilityRole="summary">
      <View style={styles.headingRow}>
        {status === 'checking' && <ActivityIndicator style={styles.spinner} />}
        <Text style={styles.heading}>{HEADINGS[status]}</Text>
      </View>

      <Text style={styles.detail}>{API_BASE_URL}</Text>

      {status === 'connected' && (
        <View>
          <Text style={styles.detail}>Environment: {health.environment}</Text>
          <Text style={styles.detail}>Data source: {health.dataSource}</Text>
          <Text style={styles.detail}>Server time: {new Date(health.timestamp).toLocaleString()}</Text>
          {health.dataSource === 'mock' && (
            <Text style={styles.note}>
              The backend is serving mock data. Stores, products, and prices are not real.
            </Text>
          )}
        </View>
      )}

      {status === 'error' && (
        <View>
          <Text style={styles.detail}>{error.message}</Text>
          <Text style={styles.note}>
            Make sure the backend is running (npm start in backend/) and that EXPO_PUBLIC_API_URL
            points at an address this device can reach.
          </Text>
        </View>
      )}

      {status !== 'checking' && (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonText}>Check again</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderLeftWidth: 6,
    borderRadius: 8,
    padding: 16,
    backgroundColor: '#fff',
  },
  checking: { borderColor: '#9ca3af' },
  connected: { borderColor: '#15803d' },
  error: { borderColor: '#b91c1c' },
  headingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  spinner: { marginRight: 8 },
  heading: { fontSize: 18, fontWeight: '600', color: '#111827' },
  detail: { fontSize: 14, color: '#374151', marginBottom: 4 },
  note: { fontSize: 13, color: '#6b7280', marginTop: 8 },
  button: {
    marginTop: 16,
    alignSelf: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 6,
    backgroundColor: '#1f2937',
  },
  buttonPressed: { opacity: 0.7 },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
