import { StyleSheet } from 'react-native';
import { Text } from './Text';
import { caps, colors, spacing, titleShadow, type } from '../utils/theme';

/** A heading above a group of content. */
export function SectionHeading({ children }) {
  return (
    <Text style={styles.heading} accessibilityRole="header">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: type.large, color: colors.info, ...caps, ...titleShadow, marginTop: spacing.md, marginBottom: spacing.sm },
});
