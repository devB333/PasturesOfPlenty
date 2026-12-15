import { StyleSheet, View } from 'react-native';
import { colors, raised, spacing } from '../utils/theme';
import { Dither } from './Dither';

/** A raised panel that groups related content, lit from the top by a dithered gradient. */
export function Card({ children, style, testID }) {
  return (
    <View style={[styles.card, style]} testID={testID}>
      <Dither name="fadeSurface" />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    ...raised,
    padding: spacing.lg,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
});
