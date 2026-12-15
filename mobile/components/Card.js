import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../utils/theme';

/** A white panel that groups related content. */
export function Card({ children, style, testID }) {
  return (
    <View style={[styles.card, style]} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
});
