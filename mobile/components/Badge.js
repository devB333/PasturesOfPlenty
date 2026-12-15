import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { caps, spacing, tone as toneColors, type } from '../utils/theme';

/**
 * A short status label. The words carry the meaning; the color only supports them.
 * @param {{ label: string, tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }} props
 */
export function Badge({ label, tone = 'neutral' }) {
  const { color, backgroundColor } = toneColors(tone);

  return (
    <View style={[styles.badge, { backgroundColor, borderColor: color }]}>
      <Text style={[styles.label, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, borderWidth: 1 },
  label: { fontSize: type.small, ...caps },
});
