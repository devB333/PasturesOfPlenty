import { StyleSheet, Text } from 'react-native';
import { colors, spacing, type } from '../utils/theme';

/** A heading above a group of content. */
export function SectionHeading({ children }) {
  return (
    <Text style={styles.heading} accessibilityRole="header">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: type.large, fontWeight: '700', color: colors.text, marginTop: spacing.md, marginBottom: spacing.sm },
});
