import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { caps, colors, pixel, raised, spacing, type } from '../utils/theme';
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
        {status === 'checking' && <ActivityIndicator color={colors.primary} style={styles.spinner} />}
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
  card: { ...raised, borderLeftWidth: 6, padding: spacing.lg, backgroundColor: colors.surface },
  checking: { borderLeftColor: colors.neutral },
  connected: { borderLeftColor: colors.success },
  error: { borderLeftColor: colors.danger },
  headingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  spinner: { marginRight: spacing.sm },
  heading: { fontSize: type.large, color: colors.text },
  detail: { fontSize: type.body, color: colors.textMuted, marginBottom: spacing.xs },
  note: { fontSize: type.small, color: colors.textSubtle, marginTop: spacing.sm },
  button: {
    marginTop: spacing.lg,
    alignSelf: 'flex-start',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderWidth: pixel,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  buttonPressed: { backgroundColor: colors.neutralBackground },
  buttonText: { color: colors.primary, fontSize: type.body, ...caps },
});
