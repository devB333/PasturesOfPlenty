import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, type } from '../utils/theme';

/**
 * A vertical list of options, each with a description, of which exactly one
 * is selected. Use ChoiceChips when the options need no explanation.
 *
 * @param {{
 *   label: string,
 *   options: { value: string, label: string, description: string }[],
 *   value: string,
 *   onChange: (value: string) => void,
 * }} props
 */
export function OptionList({ label, options, value, onChange }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={`${option.label}. ${option.description}`}
            style={({ pressed }) => [styles.option, selected && styles.selected, pressed && !selected && styles.pressed]}
          >
            <View style={[styles.dot, selected && styles.dotSelected]}>{selected ? <View style={styles.dotInner} /> : null}</View>
            <View style={styles.text}>
              <Text style={styles.label}>{option.label}</Text>
              <Text style={styles.description}>{option.description}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.primary, borderWidth: 2, padding: spacing.md - 1 },
  pressed: { backgroundColor: colors.neutralBackground },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.textSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  dotSelected: { borderColor: colors.primary },
  dotInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  text: { flex: 1 },
  label: { fontSize: type.body, fontWeight: '600', color: colors.text },
  description: { fontSize: type.small, color: colors.textMuted, marginTop: 2 },
});
