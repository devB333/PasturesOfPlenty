import { StyleSheet, Text, View } from 'react-native';
import { radius, spacing, tone as toneColors, type } from '../utils/theme';

/**
 * A short status label. The words carry the meaning; the color only supports them.
 * @param {{ label: string, tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }} props
 */
export function Badge({ label, tone = 'neutral' }) {
  const { color, backgroundColor } = toneColors(tone);

  return (
    <View style={[styles.badge, { backgroundColor }]}>
      <Text style={[styles.label, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: spacing.sm, borderRadius: radius.pill },
  label: { fontSize: type.small, fontWeight: '600' },
});
