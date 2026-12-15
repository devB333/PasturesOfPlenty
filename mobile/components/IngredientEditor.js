import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Dither } from './Dither';
import { Toggle } from './Toggle';
import { formatQuantity, parseAmountInput, UNIT_OPTIONS, unitLabel } from '../utils/quantity';
import { colors, raised, spacing, titleShadow, type } from '../utils/theme';
import { Button } from './Button';
import { ChoiceChips } from './ChoiceChips';
import { TextField } from './TextField';

const NAME_MAX_LENGTH = 200; // the backend's limit for an ingredient name

/** The amount of a line as the text shown in the amount box: "1 1/2", "2-3", or "". */
function amountText(line) {
  if (line.quantity === null) return '';
  const first = formatQuantity(line.quantity);
  return line.quantityMax ? `${first}-${formatQuantity(line.quantityMax)}` : first;
}

/** The units offered, plus the line's own unit if it is not among them (e.g. "sprig"). */
function unitOptionsFor(line) {
  const units = line.unit && !UNIT_OPTIONS.includes(line.unit) ? [...UNIT_OPTIONS, line.unit] : UNIT_OPTIONS;
  return units.map((unit) => ({ value: unit, label: unit === null ? 'none' : unitLabel(unit) || 'none' }));
}

/**
 * A dialog for adding or editing one ingredient line.
 *
 * @param {{
 *   line: object | null,          // the draft line being edited; null hides the dialog
 *   isNew: boolean,               // adding rather than editing
 *   onSave: (fields: { quantity, quantityMax, unit, name, preparation, optional }) => void,
 *   onCancel: () => void,
 * }} props
 */
export function IngredientEditor({ line, isNew, onSave, onCancel }) {
  if (!line) return null;

  // The key gives every line its own form, created with that line's values.
  // Reusing one form and refilling it would show the previous line's values
  // for a moment, and anything typed in that moment would be mixed into them.
  return <EditorForm key={line.key} line={line} isNew={isNew} onSave={onSave} onCancel={onCancel} />;
}

function EditorForm({ line, isNew, onSave, onCancel }) {
  const [amount, setAmount] = useState(() => amountText(line));
  const [unit, setUnit] = useState(line.unit === 'each' ? null : line.unit);
  const [name, setName] = useState(line.name);
  const [preparation, setPreparation] = useState(line.preparation ?? '');
  const [optional, setOptional] = useState(line.optional);
  const [errors, setErrors] = useState({});

  const save = () => {
    const parsed = parseAmountInput(amount);
    const found = {};
    if (parsed.error) found.amount = parsed.error;
    if (name.trim() === '') found.name = 'Enter the ingredient, like "flour" or "olive oil".';
    // A unit with no number ("cups of flour") says nothing about how much to buy.
    if (!parsed.error && parsed.quantity === null && unit !== null) found.amount = `Enter how many ${unitLabel(unit, 2)}, or set the unit to "none".`;

    setErrors(found);
    if (Object.keys(found).length > 0) return;

    onSave({ quantity: parsed.quantity, quantityMax: parsed.quantityMax, unit, name, preparation, optional });
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        {/* The screen behind shows through a dither pattern, not a smooth tint. */}
        <Dither name="stippleDark" fill />
        <View style={styles.dialog} accessibilityViewIsModal accessibilityRole="none" testID="ingredient-editor">
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.title} accessibilityRole="header">
              {isNew ? 'Add ingredient' : 'Edit ingredient'}
            </Text>

            <TextField
              label="Ingredient"
              value={name}
              onChangeText={setName}
              error={errors.name}
              maxLength={NAME_MAX_LENGTH}
              autoCapitalize="none"
              autoFocus={isNew}
              testID="editor-name"
            />

            <TextField
              label="Amount"
              value={amount}
              onChangeText={setAmount}
              error={errors.amount}
              help='Like 2, 1 1/2, 3/4, or 2-3. Leave empty for "to taste".'
              autoCapitalize="none"
              testID="editor-amount"
            />

            <Text style={styles.label}>Unit</Text>
            <ChoiceChips label="Unit" options={unitOptionsFor(line)} value={unit} onChange={setUnit} />

            <TextField
              label="Notes (optional)"
              value={preparation}
              onChangeText={setPreparation}
              help='How it is prepared, like "minced" or "softened".'
              maxLength={200}
              autoCapitalize="none"
              style={styles.notes}
            />

            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={styles.label}>Optional ingredient</Text>
                <Text style={styles.help}>Optional ingredients are priced separately, not in the store total.</Text>
              </View>
              <Toggle value={optional} onValueChange={setOptional} accessibilityLabel="Optional ingredient" />
            </View>

            <View style={styles.buttons}>
              <View style={styles.button}>
                <Button label="Cancel" onPress={onCancel} variant="secondary" />
              </View>
              <View style={styles.button}>
                <Button label={isNew ? 'Add' : 'Save'} onPress={save} testID="editor-save" />
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  dialog: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '100%',
    alignSelf: 'center',
    backgroundColor: colors.surface,
    ...raised,
    overflow: 'hidden',
  },
  content: { padding: spacing.lg },
  title: { fontSize: type.title, color: colors.text, ...titleShadow, marginBottom: spacing.lg },
  label: { fontSize: type.body, color: colors.textMuted, marginBottom: spacing.xs },
  help: { fontSize: type.small, color: colors.textSubtle },
  notes: { marginTop: spacing.lg },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xl },
  switchText: { flex: 1, marginRight: spacing.md },
  buttons: { flexDirection: 'row', marginHorizontal: -spacing.xs },
  button: { flex: 1, marginHorizontal: spacing.xs },
});
