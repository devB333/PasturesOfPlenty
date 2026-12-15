import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { Text } from './Text';
import { caps, colors, edges, pixel, spacing, type } from '../utils/theme';
import { Dither } from './Dither';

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
      {({ pressed }) => (
        <>
          {/* A filled button is shaded like a physical key: lit at the top, dark at the bottom, and the reverse while held down. */}
          {variant === 'primary' ? <Dither name={pressed ? 'fadeDark' : 'fadeLight'} /> : null}
          {variant === 'primary' && !pressed ? <Dither name="fadeDark" edge="bottom" /> : null}
          {loading ? <ActivityIndicator color={textColor} style={styles.spinner} /> : null}
          <Text style={[styles.label, compact && styles.compactLabel, { color: textColor }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderWidth: pixel,
    ...edges('transparent'),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // Still a comfortable 44-point touch target.
  compact: { minHeight: 44, paddingHorizontal: spacing.md },
  primary: {
    backgroundColor: colors.primary,
    borderTopColor: colors.primaryLight,
    borderLeftColor: colors.primaryLight,
    borderBottomColor: colors.primaryDark,
    borderRightColor: colors.primaryDark,
  },
  primaryPressed: {
    backgroundColor: colors.primaryPressed,
    borderTopColor: colors.primaryDark,
    borderLeftColor: colors.primaryDark,
    borderBottomColor: colors.primaryLight,
    borderRightColor: colors.primaryLight,
  },
  secondary: { backgroundColor: colors.surface, ...edges(colors.primary) },
  quiet: { backgroundColor: 'transparent' },
  danger: { backgroundColor: 'transparent' },
  pressed: { backgroundColor: colors.neutralBackground },
  inactive: { opacity: 0.5 },
  spinner: { marginRight: spacing.sm },
  label: { fontSize: type.large, ...caps },
  compactLabel: { fontSize: type.body },
});
