import { RefreshControl, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../../components/Button';
import { ChoiceChips } from '../../../components/ChoiceChips';
import { MockDataNotice } from '../../../components/MockDataNotice';
import { Notice } from '../../../components/Notice';
import { Screen } from '../../../components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import { StoreResultCard } from '../../../components/StoreResultCard';
import { useBackend } from '../../../context/AppProvider';
import { useRecipeMatch } from '../../../hooks/useRecipeMatch';
import { plural } from '../../../utils/format';
import { fromRouteParams, SORT_OPTIONS, toRouteParams } from '../../../utils/search';
import { colors, spacing, titleShadow, type } from '../../../utils/theme';

const SORT_CHOICES = SORT_OPTIONS.map(({ value, label }) => ({ value, label }));

// Stores screen: nearby stores ranked for the recipe.
export default function ResultsScreen() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const { health } = useBackend();
  const { id } = params;

  const search = fromRouteParams(params);
  const match = useRecipeMatch(id, search);

  const editRecipe = () => router.dismissTo(`/recipes/${id}`);
  const changeSearch = () => router.back();

  if (match.status === 'loading') {
    return (
      <Screen>
        <LoadingView label="Finding stores…" />
      </Screen>
    );
  }

  if (match.status === 'error') {
    const nothingToSearch = match.error?.code === 'NO_MATCHABLE_INGREDIENTS';
    return (
      <Screen>
        <ErrorView
          error={match.error}
          // Retrying cannot help when the recipe or the search itself is the problem.
          onRetry={nothingToSearch || !search ? undefined : match.reload}
          title="The stores could not be loaded"
        />
        {nothingToSearch ? <Button label="Edit recipe" variant="secondary" onPress={editRecipe} /> : null}
        {!search ? <Button label="Set a location" variant="secondary" onPress={() => router.replace(`/recipes/${id}/search`)} /> : null}
      </Screen>
    );
  }

  const { recipe, summary, results } = match.data;
  const within = `within ${search.radiusMiles} mi`;

  return (
    <Screen refreshControl={<RefreshControl refreshing={match.reloading} onRefresh={match.reload} tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}>
      <Text style={styles.title} accessibilityRole="header">
        {recipe.title}
      </Text>
      <Text style={styles.place}>
        {search.locationLabel ?? 'Chosen location'} {'\u00b7'} {within}
      </Text>
      <Text style={styles.summary} testID="results-summary">
        {plural(summary.storesInRange, 'store')} in range
        {summary.storesInRange > 0 ? ` · ${summary.completeBaskets} ${summary.completeBaskets === 1 ? 'has' : 'have'} everything` : ''}
      </Text>

      <MockDataNotice dataSource={health?.dataSource} />

      {recipe.unmatched.length > 0 ? (
        <Notice
          tone="warning"
          title={`${plural(recipe.unmatched.length, 'ingredient')} left out of this search`}
          action={{ label: 'Edit recipe', onPress: editRecipe }}
          testID="unmatched-notice"
        >
          Not in the catalog, so no store is checked for: {recipe.unmatched.map((line) => line.name).join(', ')}. Totals below do not
          include {recipe.unmatched.length === 1 ? 'it' : 'them'}.
        </Notice>
      ) : null}

      {summary.storesInRange === 0 ? (
        <EmptyView
          title={`No stores ${within}`}
          message={
            health?.demoLocation
              ? `The demo stores are all in one area. Go back and enter ZIP ${health.demoLocation.zip}, or choose "Use the demo area".`
              : 'Try a wider distance or a different location.'
          }
          action={{ label: 'Change search', onPress: changeSearch }}
          testID="no-stores"
        />
      ) : null}

      {summary.storesInRange > 0 && results.length === 0 ? (
        <EmptyView
          title="No nearby store carries these ingredients"
          message={`${plural(summary.storesInRange, 'store')} ${summary.storesInRange === 1 ? 'is' : 'are'} in range, but none lists any ingredient of this recipe.`}
          action={{ label: 'Change search', onPress: changeSearch }}
          testID="no-matches"
        />
      ) : null}

      {results.length > 0 ? (
        <View>
          <Text style={styles.sortLabel}>Order by</Text>
          <View style={styles.sort}>
            <ChoiceChips
              label="Order results by"
              options={SORT_CHOICES}
              value={search.sort}
              onChange={(sort) => router.setParams({ sort })}
            />
          </View>

          {summary.completeBaskets === 0 ? (
            <Notice tone="warning" title="No store has everything" testID="no-complete">
              These stores have part of the recipe. Each one lists what it is missing.
            </Notice>
          ) : null}

          {results.map((result) => (
            <StoreResultCard
              key={result.store.id}
              result={result}
              onPress={() =>
                router.push({
                  pathname: '/recipes/[id]/store/[storeId]',
                  params: { id, storeId: result.store.id, ...toRouteParams(search) },
                })
              }
            />
          ))}

          <Text style={styles.footnote}>Totals are for the smallest number of packages that covers the recipe. Distances are straight-line.</Text>
          <Button label="Refresh" variant="quiet" compact onPress={match.reload} loading={match.reloading} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: type.title, color: colors.text, ...titleShadow },
  place: { fontSize: type.body, color: colors.textMuted, marginTop: spacing.xs },
  summary: { fontSize: type.body, color: colors.textMuted, marginBottom: spacing.lg },
  sortLabel: { fontSize: type.body, color: colors.text, marginBottom: spacing.xs },
  sort: { marginBottom: spacing.md },
  footnote: { fontSize: type.small, color: colors.textSubtle, marginTop: spacing.sm, marginBottom: spacing.sm },
});
