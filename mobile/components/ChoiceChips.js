import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, raised, spacing, type } from '../utils/theme';

/**
 * A row of options of which exactly one is selected.
 *
 * @param {{
 *   label: string,   // what is being chosen; read by screen readers
 *   options: { value: any, label: string }[],
 *   value: any,
 *   onChange: (value: any) => void,
 * }} props
 */
export function ChoiceChips({ label, options, value, onChange }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={option.label}
            style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && !selected && styles.pressed]}
          >
            <Text style={[styles.label, selected && styles.selectedLabel]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs },
  chip: {
    minHeight: 44,
    minWidth: 52,
    paddingHorizontal: spacing.md,
    margin: spacing.xs,
    ...raised,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: {
    backgroundColor: colors.primary,
    borderTopColor: colors.primaryDark,
    borderLeftColor: colors.primaryDark,
    borderBottomColor: colors.primaryLight,
    borderRightColor: colors.primaryLight,
  },
  pressed: { backgroundColor: colors.neutralBackground },
  label: { fontSize: type.body, color: colors.text },
  selectedLabel: { color: colors.onPrimary },
});
