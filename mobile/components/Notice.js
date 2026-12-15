import { StyleSheet, Text, View } from 'react-native';
import { radius, spacing, tone as toneColors, type } from '../utils/theme';
import { Button } from './Button';

/**
 * A message the user should read: information, a warning, or an error.
 *
 * @param {{
 *   tone?: 'info' | 'warning' | 'danger' | 'success',
 *   title?: string,
 *   children?: React.ReactNode,          // the message; a string or <Text> nodes
 *   details?: string[],                  // individual problems, listed under the message
 *   action?: { label: string, onPress: () => void },
 *   testID?: string,
 * }} props
 */
export function Notice({ tone = 'info', title, children, details = [], action, testID }) {
  const { color, backgroundColor } = toneColors(tone);

  return (
    <View
      style={[styles.notice, { backgroundColor, borderLeftColor: color }]}
      testID={testID}
      // Errors are announced by screen readers as soon as they appear.
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      accessibilityLiveRegion={tone === 'danger' ? 'assertive' : undefined}
    >
      {title ? <Text style={[styles.title, { color }]}>{title}</Text> : null}
      {children ? <Text style={[styles.message, { color }]}>{children}</Text> : null}
      {details.map((detail) => (
        <Text key={detail} style={[styles.message, { color }]}>
          {'•'} {detail}
        </Text>
      ))}
      {action ? (
        <View style={styles.action}>
          <Button label={action.label} onPress={action.onPress} variant="secondary" compact />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { borderLeftWidth: 4, borderRadius: radius.sm, padding: spacing.md, marginBottom: spacing.md },
  title: { fontSize: type.body, fontWeight: '700', marginBottom: 2 },
  message: { fontSize: type.body, lineHeight: 21 },
  action: { marginTop: spacing.md, alignSelf: 'flex-start' },
});
