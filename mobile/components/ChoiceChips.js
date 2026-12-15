import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, type } from '../utils/theme';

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
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  pressed: { backgroundColor: colors.neutralBackground },
  label: { fontSize: type.body, color: colors.text },
  selectedLabel: { color: colors.onPrimary, fontWeight: '600' },
});
