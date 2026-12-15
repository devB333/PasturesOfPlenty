import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { fontFamily, Text } from './Text';
import { colors, edges, spacing, sunken, type } from '../utils/theme';

/**
 * A labeled text box with optional help text and error message.
 * Any other prop goes to the underlying TextInput.
 *
 * @param {{ label: string, help?: string, error?: string | null, multiline?: boolean, style?: object }} props
 */
export function TextField({ label, help, error, multiline = false, style, onFocus, onBlur, ...inputProps }) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.field, style]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={help}
        aria-invalid={Boolean(error)}
        multiline={multiline}
        placeholderTextColor={colors.textSubtle}
        style={[styles.input, multiline && styles.multiline, focused && styles.inputFocused, error && styles.inputError]}
        {...inputProps}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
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
  label: { fontSize: type.body, color: colors.textMuted, marginBottom: spacing.xs },
  input: {
    minHeight: 48,
    ...sunken,
    backgroundColor: colors.inset,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontFamily,
    fontSize: type.large,
    color: colors.text,
    // The browser's own focus ring is rounded and white; inputFocused replaces it.
    ...Platform.select({ web: { outlineStyle: 'none' }, default: {} }),
  },
  multiline: { minHeight: 180, textAlignVertical: 'top' },
  inputFocused: edges(colors.primary),
  inputError: edges(colors.danger),
  help: { marginTop: spacing.xs, fontSize: type.small, color: colors.textSubtle },
  error: { marginTop: spacing.xs, fontSize: type.small, color: colors.danger },
});
