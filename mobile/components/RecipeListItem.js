import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { describeError } from '../utils/errors';
import { formatDate, plural } from '../utils/format';
import { colors, raised, spacing, type } from '../utils/theme';
import { Button } from './Button';
import { Text } from './Text';

/**
 * One recipe in the Home screen's list. Press it to open the recipe; "Delete"
 * asks for confirmation in place, because a deleted recipe cannot be restored.
 * (React Native's Alert dialog does nothing in the web build.)
 *
 * @param {{
 *   recipe: { id: string, title: string, ingredientCount: number, createdAt: string },
 *   onOpen: () => void,
 *   onDelete: () => Promise<void>,   // rejects when the recipe was not deleted
 * }} props
 */
export function RecipeListItem({ recipe, onOpen, onDelete }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);

  const details = `${plural(recipe.ingredientCount, 'ingredient')} · ${formatDate(recipe.createdAt)}`;

  const confirm = async () => {
    setError(null);
    setDeleting(true);
    try {
      // On success this stays "deleting" until the refreshed list drops the row.
      await onDelete();
    } catch (err) {
      setError(err);
      setDeleting(false);
    }
  };

  const cancel = () => {
    setConfirming(false);
    setError(null);
  };

  return (
    <View style={styles.item} testID="recipe-item">
      <View style={styles.row}>
        <Pressable
          onPress={onOpen}
          disabled={deleting}
          accessibilityRole="button"
          accessibilityLabel={`${recipe.title}, ${details}`}
          testID="recipe-link"
          style={({ pressed }) => [styles.link, pressed && styles.linkPressed]}
        >
          <View style={styles.text}>
            <Text style={styles.title}>{recipe.title}</Text>
            <Text style={styles.details}>{details}</Text>
          </View>
          <Text style={styles.chevron}>{'›'}</Text>
        </Pressable>
        {confirming ? null : (
          <Button
            label="Delete"
            accessibilityLabel={`Delete ${recipe.title}, ${details}`}
            onPress={() => setConfirming(true)}
            variant="danger"
            compact
            testID="delete-recipe"
          />
        )}
      </View>

      {confirming ? (
        <View style={styles.confirm} testID="confirm-delete">
          <Text style={styles.question}>Delete this recipe? This cannot be undone.</Text>
          {error ? (
            <Text style={styles.error} accessibilityRole="alert">
              The recipe was not deleted. {describeError(error).message}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button label="Cancel" onPress={cancel} variant="quiet" compact disabled={deleting} testID="cancel-delete" />
            <Button
              label={deleting ? 'Deleting…' : 'Yes, delete'}
              accessibilityLabel={`Yes, delete ${recipe.title}`}
              onPress={confirm}
              variant="danger"
              compact
              loading={deleting}
              testID="confirm-delete-button"
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { marginBottom: spacing.sm, ...raised, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center' },
  link: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  linkPressed: { backgroundColor: colors.neutralBackground },
  text: { flex: 1 },
  title: { fontSize: type.large, color: colors.text },
  details: { fontSize: type.small, color: colors.textMuted, marginTop: 2 },
  chevron: { fontSize: 28, color: colors.primary, marginLeft: spacing.sm },
  confirm: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  question: { fontSize: type.body, color: colors.text },
  error: { fontSize: type.small, color: colors.danger, marginTop: spacing.xs },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: spacing.xs },
});
