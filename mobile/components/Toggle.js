import { Pressable, StyleSheet, View } from 'react-native';
import { colors, pixel, sunken } from '../utils/theme';

/**
 * An on/off switch drawn in the app's own style: a sunken slot with a square
 * block that sits left (off) or right (on). Same props as React Native's Switch.
 *
 * @param {{ value: boolean, onValueChange: (value: boolean) => void, accessibilityLabel: string, disabled?: boolean }} props
 */
export function Toggle({ value, onValueChange, accessibilityLabel, disabled = false }) {
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      hitSlop={8}
      style={[styles.slot, value && styles.slotOn, disabled && styles.disabled]}
    >
      <View style={[styles.block, value ? styles.blockOn : styles.blockOff]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: { width: 56, height: 32, ...sunken, backgroundColor: colors.inset, justifyContent: 'center', padding: pixel },
  slotOn: { backgroundColor: colors.primaryDark },
  block: {
    width: 24,
    height: 24,
    borderWidth: pixel,
  },
  blockOff: {
    alignSelf: 'flex-start',
    backgroundColor: colors.textSubtle,
    borderTopColor: colors.neutral,
    borderLeftColor: colors.neutral,
    borderBottomColor: colors.border,
    borderRightColor: colors.border,
  },
  blockOn: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
    borderTopColor: colors.primaryLight,
    borderLeftColor: colors.primaryLight,
    borderBottomColor: colors.primaryDark,
    borderRightColor: colors.primaryDark,
  },
  disabled: { opacity: 0.5 },
});
