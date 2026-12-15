import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../../components/Button';
import { IngredientEditor } from '../../../components/IngredientEditor';
import { IngredientRow } from '../../../components/IngredientRow';
import { Notice } from '../../../components/Notice';
import { Screen } from '../../../components/Screen';
import { ErrorView, LoadingView } from '../../../components/StateViews';
import { useAsyncData } from '../../../hooks/useAsyncData';
import { getRecipe, updateRecipe } from '../../../services/api';
import { describeError } from '../../../utils/errors';
import { plural } from '../../../utils/format';
import { applyEdit, chooseIngredient, emptyDraftLine, summarize, toDraftLines, toRequestLines } from '../../../utils/recipeDraft';
import { colors, spacing, titleShadow, type } from '../../../utils/theme';

const MAX_LINES = 200; // the backend's limit

const SKIP_REASONS = {
  heading: 'looks like a heading',
  too_long: 'too long to be an ingredient',
  unreadable: 'could not be read',
};

// Recipe screen: review what was read from the recipe, correct it, then
// continue to the store search. Every change is saved as it is made.
export default function RecipeScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const recipe = useAsyncData(() => getRecipe(id), `recipe:${id}`);

  // The server's copy of the lines, in editable form.
  const loaded = recipe.data;
  const savedLines = useMemo(() => (loaded ? toDraftLines(loaded.ingredients) : []), [loaded]);

  // A change the server has not confirmed yet: shown in place of its copy
  // until the save succeeds. Null when everything shown is saved.
  const [unsavedLines, setUnsavedLines] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  // The line open in the editor: { line, isNew } or null.
  const [editing, setEditing] = useState(null);

  const lines = unsavedLines ?? savedLines;

  /** Shows the changed lines at once, then saves them; the server's answer replaces them. */
  const commit = async (nextLines) => {
    setUnsavedLines(nextLines);
    setSaveError(null);
    setSaving(true);
    try {
      recipe.setData(await updateRecipe(id, { ingredients: toRequestLines(nextLines) }));
      setUnsavedLines(null);
    } catch (error) {
      setSaveError(error);
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = (fields) => {
    const { line, isNew } = editing;
    const edited = applyEdit(line, fields);
    setEditing(null);
    commit(isNew ? [...lines, edited] : lines.map((item) => (item.key === line.key ? edited : item)));
  };

  if (recipe.status === 'loading') {
    return (
      <Screen>
        <LoadingView label="Loading recipe…" />
      </Screen>
    );
  }

  if (recipe.status === 'error') {
    return (
      <Screen>
        <ErrorView error={recipe.error} onRetry={recipe.reload} title="The recipe could not be loaded" />
        <Button label="Back to recipes" variant="secondary" onPress={() => router.dismissTo('/')} />
      </Screen>
    );
  }

  const counts = summarize(lines);
  const busy = saving;
  const canSearch = !busy && !saveError && counts.matched > 0;
  const skipped = loaded.skippedLines ?? [];

  return (
    <Screen
      footer={
        <View>
          {counts.matched === 0 && !busy ? (
            <Text style={styles.footerNote}>None of these ingredients are in the catalog yet, so there is nothing to search for.</Text>
          ) : null}
          <Button
            label={busy ? 'Saving…' : 'Find stores'}
            onPress={() => router.push(`/recipes/${id}/search`)}
            disabled={!canSearch}
            loading={busy}
            testID="find-stores"
          />
        </View>
      }
    >
      <Text style={styles.title} accessibilityRole="header">
        {loaded.title}
      </Text>
      <Text style={styles.summary} testID="recipe-summary">
        {plural(counts.total, 'ingredient')} {'·'} {counts.matched} matched
        {counts.needAttention > 0 ? ` · ${counts.needAttention} not found` : ''}
      </Text>

      {saveError ? (
        <Notice
          tone="danger"
          title="Your last change was not saved"
          details={describeError(saveError).details}
          action={{ label: 'Try again', onPress: () => commit(lines) }}
          testID="save-error"
        >
          {describeError(saveError).message}
        </Notice>
      ) : null}

      {counts.needAttention > 0 ? (
        <Notice tone="warning" title={`${plural(counts.needAttention, 'ingredient')} not found in the catalog`} testID="unmatched-notice">
          Ingredients that are not found are left out of the store search. Pick a suggestion or edit the name to include them.
        </Notice>
      ) : null}

      {lines.map((line) => (
        <IngredientRow
          key={line.key}
          line={line}
          disabled={busy}
          canRemove={lines.length > 1}
          onEdit={() => setEditing({ line, isNew: false })}
          onRemove={() => commit(lines.filter((item) => item.key !== line.key))}
          onChoose={(ingredient) => commit(lines.map((item) => (item.key === line.key ? chooseIngredient(item, ingredient) : item)))}
        />
      ))}

      {lines.length === 1 ? <Text style={styles.hint}>A recipe needs at least one ingredient, so the last one cannot be removed.</Text> : null}

      <Button
        label="Add ingredient"
        variant="secondary"
        onPress={() => setEditing({ line: emptyDraftLine(), isNew: true })}
        disabled={busy || lines.length >= MAX_LINES}
        testID="add-ingredient"
      />

      {skipped.length > 0 ? (
        <View style={styles.skipped} testID="skipped-lines">
          <Text style={styles.skippedTitle}>{plural(skipped.length, 'line')} of the recipe text left out</Text>
          {skipped.map((item) => (
            <Text key={item.line} style={styles.skippedLine}>
              {'“'}
              {item.text}
              {'”'} {'–'} {SKIP_REASONS[item.reason] ?? 'not an ingredient'}
            </Text>
          ))}
          <Text style={styles.skippedLine}>If one of these is an ingredient, add it with the button above.</Text>
        </View>
      ) : null}

      <IngredientEditor line={editing?.line ?? null} isNew={editing?.isNew ?? false} onSave={saveEdit} onCancel={() => setEditing(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: type.title, color: colors.text, ...titleShadow },
  summary: { fontSize: type.body, color: colors.textMuted, marginTop: spacing.xs, marginBottom: spacing.lg },
  hint: { fontSize: type.small, color: colors.textSubtle, marginBottom: spacing.md },
  footerNote: { fontSize: type.small, color: colors.warning, marginBottom: spacing.sm },
  skipped: { marginTop: spacing.xl },
  skippedTitle: { fontSize: type.body, color: colors.textMuted, marginBottom: spacing.xs },
  skippedLine: { fontSize: type.small, color: colors.textMuted, marginBottom: 2 },
});
