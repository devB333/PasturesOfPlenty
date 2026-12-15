import { StyleSheet, View } from 'react-native';
import { Text } from '../../../../components/Text';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Badge } from '../../../../components/Badge';
import { BasketItemRow } from '../../../../components/BasketItemRow';
import { Card } from '../../../../components/Card';
import { MockDataNotice } from '../../../../components/MockDataNotice';
import { Notice } from '../../../../components/Notice';
import { Screen } from '../../../../components/Screen';
import { SectionHeading } from '../../../../components/SectionHeading';
import { EmptyView, ErrorView, LoadingView } from '../../../../components/StateViews';
import { useBackend } from '../../../../context/AppProvider';
import { useRecipeMatch } from '../../../../hooks/useRecipeMatch';
import { describeFreshness, formatDistance, formatMoney, hoursSince, missingReasonLabel, plural } from '../../../../utils/format';
import { fromRouteParams } from '../../../../utils/search';
import { caps, colors, spacing, titleShadow, tone, type } from '../../../../utils/theme';

// Store screen: what to buy at one store for the recipe, and what it lacks.
export default function StoreScreen() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const { health } = useBackend();
  const { id, storeId } = params;

  const search = fromRouteParams(params);
  const match = useRecipeMatch(id, search);

  if (match.status === 'loading') {
    return (
      <Screen>
        <LoadingView label="Loading store…" />
      </Screen>
    );
  }

  if (match.status === 'error') {
    return (
      <Screen>
        <ErrorView error={match.error} onRetry={search ? match.reload : undefined} title="The store could not be loaded" />
      </Screen>
    );
  }

  const result = match.data.results.find((entry) => entry.store.id === storeId);
  if (!result) {
    return (
      <Screen>
        <EmptyView
          title="This store is not in the results"
          message="It may be outside the search distance now, or no longer list anything for this recipe."
          action={{ label: 'Back to stores', onPress: () => router.back() }}
          testID="store-missing"
        />
      </Screen>
    );
  }

  const { store, coverage, complete, items, missing, optionalItems, currency } = result;
  const { recipe } = match.data;
  const freshness = describeFreshness(result.freshness.status, hoursSince(result.freshness.oldestObservedAt));
  const outdated = result.freshness.status === 'stale' || result.freshness.status === 'unknown';
  // When every price is the same age, the store-level line says it once.
  const mixedAges = Object.values(result.freshness.counts).filter((count) => count > 0).length > 1;

  return (
    <Screen>
      <Text style={styles.title} accessibilityRole="header">
        {store.name}
      </Text>
      <Text style={styles.address}>
        {store.address} {'·'} {formatDistance(result.distanceMiles)} away
      </Text>

      <View style={styles.badges}>
        <Badge label={complete ? 'Has everything' : 'Partial'} tone={complete ? 'success' : 'warning'} />
        <Text style={styles.coverage} testID="store-coverage">
          {coverage.covered} of {plural(coverage.required, 'ingredient')} ({coverage.percent}%)
        </Text>
      </View>
      {outdated ? <View style={styles.gap} /> : <Text style={[styles.freshness, { color: tone(freshness.tone).color }]}>{freshness.label}</Text>}

      <MockDataNotice dataSource={health?.dataSource} />

      {outdated ? (
        <Notice tone="warning" title="Prices may have changed" testID="stale-notice">
          {result.freshness.status === 'stale'
            ? `${freshness.label.replace(' - may be out of date', '')}. Treat the total as a rough guide.`
            : 'It is not known when some of these prices were last checked. Treat the total as a rough guide.'}
        </Notice>
      ) : null}

      {missing.length > 0 ? (
        <Card testID="missing-items">
          <SectionHeading>Not available here</SectionHeading>
          {missing.map((item) => (
            <View key={item.ingredient.id} style={styles.missingRow}>
              <Text style={styles.missingName}>{item.ingredient.name}</Text>
              <Text style={styles.missingReason}>{missingReasonLabel(item.reason)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <SectionHeading>What to buy</SectionHeading>
        {items.map((item) => (
          <BasketItemRow key={item.ingredient.id} item={item} showPriceAge={mixedAges} />
        ))}

        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>{result.totalIsEstimate ? 'Estimated total' : 'Total'}</Text>
          <Text style={styles.total} testID="store-total">
            {formatMoney(result.total, currency)}
          </Text>
        </View>
        {result.totalIsEstimate ? (
          <Text style={styles.note}>Estimated because at least one package count above is an assumption.</Text>
        ) : null}
        {!complete ? <Text style={styles.note}>This total does not include the ingredients that are not available here.</Text> : null}
        <Text style={styles.note}>Before tax. Package counts are rounded up, so you are never left short.</Text>
      </Card>

      {optionalItems.length > 0 ? (
        <Card testID="optional-items">
          <SectionHeading>Optional ingredients</SectionHeading>
          {optionalItems.map((item) => (
            <BasketItemRow key={item.ingredient.id} item={item} showPriceAge={mixedAges} />
          ))}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Optional items</Text>
            <Text style={styles.total}>{formatMoney(result.optionalTotal, currency)}</Text>
          </View>
          <Text style={styles.note}>Not included in the total above.</Text>
        </Card>
      ) : null}

      {recipe.unmatched.length > 0 ? (
        <Notice tone="warning" title="Not checked at any store" testID="unmatched-notice">
          {recipe.unmatched.map((line) => line.name).join(', ')}: not in the catalog, so {recipe.unmatched.length === 1 ? 'it is' : 'they are'}{' '}
          not part of this list. You may still need to buy {recipe.unmatched.length === 1 ? 'it' : 'them'}.
        </Notice>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: type.title, color: colors.text, ...titleShadow },
  address: { fontSize: type.body, color: colors.textMuted, marginTop: spacing.xs },
  badges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.xs, marginTop: spacing.md },
  coverage: { fontSize: type.body, color: colors.text },
  gap: { height: spacing.lg },
  freshness: { fontSize: type.small, marginTop: spacing.sm, marginBottom: spacing.lg },
  missingRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  missingName: { flex: 1, fontSize: type.body, color: colors.text, textTransform: 'capitalize', marginRight: spacing.sm },
  missingReason: { fontSize: type.body, color: colors.warning },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: spacing.md,
    borderTopWidth: 2,
    borderTopColor: colors.text,
  },
  totalLabel: { fontSize: type.large, color: colors.text, ...caps },
  total: { fontSize: type.title, color: colors.primary, ...titleShadow },
  note: { fontSize: type.small, color: colors.textSubtle, marginTop: spacing.xs },
});
