import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, spacing, type } from '../utils/theme';

/**
 * @param {{
 *   label: string,
 *   onPress: () => void,
 *   variant?: 'primary' | 'secondary' | 'quiet' | 'danger',
 *   loading?: boolean,     // shows a spinner and ignores presses
 *   disabled?: boolean,
 *   compact?: boolean,     // smaller, for actions inside a row
 *   accessibilityLabel?: string,  // when the visible label needs context ("Remove flour")
 *   testID?: string,
 * }} props
 */
export function Button({ label, onPress, variant = 'primary', loading = false, disabled = false, compact = false, accessibilityLabel, testID }) {
  const inactive = disabled || loading;
  const textColor = variant === 'primary' ? colors.onPrimary : variant === 'danger' ? colors.danger : colors.primary;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        styles[variant],
        pressed && (variant === 'primary' ? styles.primaryPressed : styles.pressed),
        inactive && styles.inactive,
      ]}
    >
      {loading ? <ActivityIndicator color={textColor} style={styles.spinner} /> : null}
      <Text style={[styles.label, compact && styles.compactLabel, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Still a comfortable 44-point touch target.
  compact: { minHeight: 44, paddingHorizontal: spacing.md },
  primary: { backgroundColor: colors.primary },
  primaryPressed: { backgroundColor: colors.primaryPressed },
  secondary: { backgroundColor: colors.surface, borderColor: colors.primary },
  quiet: { backgroundColor: 'transparent' },
  danger: { backgroundColor: 'transparent' },
  pressed: { backgroundColor: colors.neutralBackground },
  inactive: { opacity: 0.5 },
  spinner: { marginRight: spacing.sm },
  label: { fontSize: type.large, fontWeight: '600' },
  compactLabel: { fontSize: type.body },
});
