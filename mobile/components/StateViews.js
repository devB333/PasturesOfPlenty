import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { describeError } from '../utils/errors';
import { colors, spacing, type } from '../utils/theme';
import { Button } from './Button';
import { Notice } from './Notice';

// What a screen shows instead of its content: while loading, when loading
// failed, and when there is nothing to show.

/** @param {{ label: string }} props What is being loaded, e.g. "Loading recipe…". */
export function LoadingView({ label }) {
  return (
    <View style={styles.centered} accessibilityRole="progressbar" accessibilityLabel={label} testID="loading">
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.loadingLabel}>{label}</Text>
    </View>
  );
}

/**
 * @param {{ error: unknown, onRetry?: () => void, title?: string }} props
 */
export function ErrorView({ error, onRetry, title = 'Something went wrong' }) {
  const { message, details } = describeError(error);

  return (
    <Notice tone="danger" title={title} details={details} action={onRetry ? { label: 'Try again', onPress: onRetry } : undefined} testID="error">
      {message}
    </Notice>
  );
}

/**
 * @param {{ title: string, message?: string, action?: { label: string, onPress: () => void }, testID?: string }} props
 */
export function EmptyView({ title, message, action, testID = 'empty' }) {
  return (
    <View style={styles.centered} testID={testID}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
      {action ? (
        <View style={styles.emptyAction}>
          <Button label={action.label} onPress={action.onPress} variant="secondary" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { alignItems: 'center', paddingVertical: spacing.xl, paddingHorizontal: spacing.lg },
  loadingLabel: { marginTop: spacing.md, fontSize: type.body, color: colors.textMuted },
  emptyTitle: { fontSize: type.large, color: colors.text, textAlign: 'center' },
  emptyMessage: { marginTop: spacing.sm, fontSize: type.body, lineHeight: 22, color: colors.textMuted, textAlign: 'center' },
  emptyAction: { marginTop: spacing.lg },
});
