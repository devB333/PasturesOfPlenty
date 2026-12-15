import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { plural } from '../utils/format';
import { formatAmount } from '../utils/quantity';
import { colors, spacing, type } from '../utils/theme';
import { Badge } from './Badge';
import { Button } from './Button';
import { Card } from './Card';

/** What is known about the line's catalog match, as a badge and a sentence. */
function describeMatch(match) {
  switch (match.status) {
    case 'matched':
      return {
        badge: { label: 'Matched', tone: 'success' },
        text:
          match.productCount > 0
            ? `${match.ingredient.name} · ${plural(match.productCount, 'product')} in the catalog`
            : `${match.ingredient.name} · no products in the catalog yet`,
      };
    case 'chosen':
      return { badge: { label: 'Saving', tone: 'neutral' }, text: match.ingredient.name };
    case 'pending':
      return { badge: { label: 'Saving', tone: 'neutral' }, text: 'Checking the catalog…' };
    case 'ambiguous':
      return { badge: { label: 'Needs a choice', tone: 'warning' }, text: 'More than one catalog ingredient has this name. Pick one:' };
    default:
      return {
        badge: { label: 'Not found', tone: 'warning' },
        text:
          match.suggestions.length > 0
            ? "This isn't in the catalog under that name. Did you mean:"
            : "This isn't in the catalog, so it will be left out of the store search. Try editing the name.",
      };
  }
}

/**
 * One ingredient line on the Recipe screen.
 *
 * @param {{
 *   line: object,                 // a draft line from utils/recipeDraft.js
 *   disabled: boolean,            // true while a change is being saved
 *   canRemove: boolean,           // false for the last remaining line
 *   onEdit: () => void,
 *   onRemove: () => void,
 *   onChoose: (ingredient: { id: string, name: string }) => void,
 * }} props
 */
export function IngredientRow({ line, disabled, canRemove, onEdit, onRemove, onChoose }) {
  const amount = formatAmount(line);
  const { badge, text } = describeMatch(line.match);
  const needsChoice = line.match.status === 'unmatched' || line.match.status === 'ambiguous';

  return (
    <Card testID="ingredient-row">
      <View style={styles.top}>
        <Text style={styles.name}>
          {amount ? <Text style={styles.amount}>{amount} </Text> : null}
          {line.name}
        </Text>
        <Badge {...badge} />
      </View>

      {line.preparation ? <Text style={styles.detail}>{line.preparation}</Text> : null}
      {line.optional ? <Text style={styles.detail}>Optional</Text> : null}
      {line.quantity === null ? <Text style={styles.detail}>No amount given: one package will be assumed.</Text> : null}

      <Text style={styles.match}>{text}</Text>

      {needsChoice && line.match.suggestions.length > 0 ? (
        <View style={styles.suggestions}>
          {line.match.suggestions.map((suggestion) => (
            <View key={suggestion.id} style={styles.suggestion}>
              <Button
                label={suggestion.name}
                accessibilityLabel={`Use ${suggestion.name} for ${line.name}`}
                onPress={() => onChoose(suggestion)}
                variant="secondary"
                compact
                disabled={disabled}
              />
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Button label="Edit" accessibilityLabel={`Edit ${line.name}`} onPress={onEdit} variant="quiet" compact disabled={disabled} />
        <Button
          label="Remove"
          accessibilityLabel={`Remove ${line.name}`}
          onPress={onRemove}
          variant="danger"
          compact
          disabled={disabled || !canRemove}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  name: { flex: 1, fontSize: type.large, color: colors.text, marginRight: spacing.sm },
  amount: { color: colors.primary },
  detail: { fontSize: type.small, color: colors.textMuted, marginTop: 2 },
  match: { fontSize: type.small, color: colors.textMuted, marginTop: spacing.sm },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.xs, marginHorizontal: -spacing.xs },
  suggestion: { margin: spacing.xs },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: spacing.sm, marginBottom: -spacing.sm, marginRight: -spacing.sm },
});
