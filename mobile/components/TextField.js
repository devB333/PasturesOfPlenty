import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing, type } from '../utils/theme';

/**
 * A labeled text box with optional help text and error message.
 * Any other prop goes to the underlying TextInput.
 *
 * @param {{ label: string, help?: string, error?: string | null, multiline?: boolean, style?: object }} props
 */
export function TextField({ label, help, error, multiline = false, style, ...inputProps }) {
  return (
    <View style={[styles.field, style]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={help}
        aria-invalid={Boolean(error)}
        multiline={multiline}
        placeholderTextColor={colors.textSubtle}
        style={[styles.input, multiline && styles.multiline, error && styles.inputError]}
        {...inputProps}
      />
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : help ? (
        <Text style={styles.help}>{help}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.lg },
  label: { fontSize: type.body, fontWeight: '600', color: colors.text, marginBottom: spacing.xs },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: type.large,
    color: colors.text,
  },
  multiline: { minHeight: 180, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger, borderWidth: 2 },
  help: { marginTop: spacing.xs, fontSize: type.small, color: colors.textSubtle },
  error: { marginTop: spacing.xs, fontSize: type.small, color: colors.danger, fontWeight: '600' },
});
