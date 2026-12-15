import { StyleSheet, Text, View } from 'react-native';
import { describeFreshness, estimateReasonLabel, formatMoney, formatPackageSize, plural, stockLabel } from '../utils/format';
import { formatAmount } from '../utils/quantity';
import { colors, spacing, tone, type } from '../utils/theme';

/** "2 cups + 1 stick": what the recipe's lines ask for, as written. */
function recipeAmount(lines) {
  const amounts = lines.map((line) => formatAmount(line)).filter(Boolean);
  return amounts.length > 0 ? amounts.join(' + ') : 'no amount given';
}

/**
 * One product to buy at a store: what it is, how many, and what it costs.
 *
 * @param {{
 *   item: object,            // one entry of a result's `items` or `optionalItems`
 *   showPriceAge: boolean,   // note this item's price age; pointless when every item's is the same
 * }} props
 */
export function BasketItemRow({ item, showPriceAge }) {
  const { product } = item;
  const estimateReason = item.estimated ? estimateReasonLabel(item.basis) : null;
  // Only prices that are not fresh get a note; fresh is the unremarkable case.
  const freshness = showPriceAge && item.freshness !== 'fresh' ? describeFreshness(item.freshness, item.ageHours) : null;

  return (
    <View style={styles.row} testID="basket-item">
      <View style={styles.top}>
        <View style={styles.titleBlock}>
          <Text style={styles.ingredient}>{item.ingredient.name}</Text>
          <Text style={styles.product}>
            {product.brand ? `${product.brand} ` : ''}
            {product.name}
          </Text>
        </View>
        <Text style={styles.lineTotal}>{formatMoney(item.lineTotal, item.currency)}</Text>
      </View>

      <Text style={styles.detail}>
        {plural(item.packages, 'package')} {'×'} {formatMoney(item.unitPrice, item.currency)} {'·'}{' '}
        {formatPackageSize(product.packageQuantity, product.packageUnit)} each
      </Text>
      <Text style={styles.detail}>
        Recipe needs {recipeAmount(item.lines)} {'·'} {stockLabel(item.stockQuantity, item.availability)}
      </Text>

      {estimateReason ? <Text style={[styles.note, { color: colors.warning }]}>Estimated: {estimateReason}</Text> : null}
      {freshness ? <Text style={[styles.note, { color: tone(freshness.tone).color }]}>{freshness.label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  top: { flexDirection: 'row', alignItems: 'flex-start' },
  titleBlock: { flex: 1, marginRight: spacing.sm },
  ingredient: { fontSize: type.small, fontWeight: '600', color: colors.textMuted, textTransform: 'capitalize' },
  product: { fontSize: type.large, color: colors.text },
  lineTotal: { fontSize: type.large, fontWeight: '700', color: colors.text },
  detail: { fontSize: type.small, color: colors.textMuted, marginTop: 2 },
  note: { fontSize: type.small, marginTop: spacing.xs },
});
