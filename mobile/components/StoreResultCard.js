import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { describeFreshness, formatDistance, formatMoney, hoursSince, plural } from '../utils/format';
import { colors, raised, spacing, titleShadow, tone, type } from '../utils/theme';
import { Dither } from './Dither';
import { Badge } from './Badge';

/**
 * One store in the ranked results. Pressing it opens the store's details.
 *
 * @param {{ result: object, onPress: () => void }} props `result` is one entry of the match response's `results`.
 */
export function StoreResultCard({ result, onPress }) {
  const { store, coverage, complete, missing } = result;
  const freshness = describeFreshness(result.freshness.status, hoursSince(result.freshness.oldestObservedAt));
  const total = `${formatMoney(result.total, result.currency)}${result.totalIsEstimate ? ' est.' : ''}`;
  const coverageText = `${coverage.covered} of ${plural(coverage.required, 'ingredient')} (${coverage.percent}%)`;

  return (
    <Pressable
      onPress={onPress}
      testID="store-result"
      accessibilityRole="button"
      accessibilityLabel={`Number ${result.rank}: ${store.name}. ${complete ? 'Has everything' : `Partial: has ${coverageText}`}. ${total}. ${formatDistance(result.distanceMiles)} away. ${freshness.label}.`}
      accessibilityHint="Shows what to buy at this store"
      style={({ pressed }) => [styles.card, complete ? styles.complete : styles.partial, pressed && styles.pressed]}
    >
      <Dither name="fadeSurface" />
      <View style={styles.header}>
        <Text style={styles.rank}>{result.rank}</Text>
        <View style={styles.titleBlock}>
          <Text style={styles.name}>{store.name}</Text>
          <Text style={styles.address}>
            {formatDistance(result.distanceMiles)} {'·'} {store.address}
          </Text>
        </View>
        <View style={styles.totalBlock}>
          <Text style={styles.total}>{total}</Text>
        </View>
      </View>

      <View style={styles.badges}>
        <Badge label={complete ? 'Has everything' : 'Partial'} tone={complete ? 'success' : 'warning'} />
        <Text style={styles.coverage}>{coverageText}</Text>
      </View>

      {missing.length > 0 ? (
        <Text style={styles.missing}>
          <Text style={styles.missingLabel}>Missing: </Text>
          {missing.map((item) => item.ingredient.name).join(', ')}
        </Text>
      ) : null}

      <Text style={[styles.freshness, { color: tone(freshness.tone).color }]}>{freshness.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    ...raised,
    borderLeftWidth: 6,
    overflow: 'hidden',
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  complete: { borderLeftColor: colors.success },
  partial: { borderLeftColor: colors.warning },
  pressed: { backgroundColor: colors.neutralBackground },
  header: { flexDirection: 'row', alignItems: 'flex-start' },
  rank: { fontSize: type.title, color: colors.primary, ...titleShadow, width: 32 },
  titleBlock: { flex: 1, marginRight: spacing.sm },
  name: { fontSize: type.large, color: colors.text },
  address: { fontSize: type.small, color: colors.textMuted, marginTop: 2 },
  totalBlock: { alignItems: 'flex-end' },
  total: { fontSize: type.large, color: colors.primary },
  // `gap` rather than a margin, so the count has no stray indent when it wraps under the badge.
  badges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.xs, marginTop: spacing.md },
  coverage: { fontSize: type.body, color: colors.text },
  missing: { fontSize: type.body, color: colors.text, marginTop: spacing.sm },
  missingLabel: { color: colors.warning },
  freshness: { fontSize: type.small, marginTop: spacing.sm },
});
