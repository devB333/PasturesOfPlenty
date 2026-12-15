import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { BackendStatusCard } from '../components/BackendStatusCard';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { MockDataNotice } from '../components/MockDataNotice';
import { Screen } from '../components/Screen';
import { SectionHeading } from '../components/SectionHeading';
import { EmptyView, ErrorView, LoadingView } from '../components/StateViews';
import { TextField } from '../components/TextField';
import { useBackend } from '../context/AppProvider';
import { useAsyncData } from '../hooks/useAsyncData';
import { createRecipe, listRecipes } from '../services/api';
import { formatDate, plural } from '../utils/format';
import { colors, spacing, type } from '../utils/theme';

const TEXT_MAX_LENGTH = 20000; // the backend's limit for recipe text
const TITLE_MAX_LENGTH = 200;

const EXAMPLE = {
  title: 'Chicken Alfredo',
  text: [
    '1 lb fettuccine',
    '2 chicken breasts',
    '2 cups heavy cream',
    '1 stick butter',
    '3 cloves garlic, minced',
    '1 1/2 cups grated parmesan',
    '2 tbsp olive oil',
    'salt and pepper to taste',
  ].join('\n'),
};

// Home screen: enter a recipe, or open one entered earlier.
export default function HomeScreen() {
  const router = useRouter();
  const backend = useBackend();

  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [textError, setTextError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const recipes = useAsyncData(listRecipes, 'recipes');

  // Refresh the list whenever the user comes back to this screen. The first
  // focus is skipped: useAsyncData has already started that load.
  const focusedBefore = useRef(false);
  const reloadRecipes = recipes.reload;
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) reloadRecipes();
      focusedBefore.current = true;
    }, [reloadRecipes]),
  );

  const submit = async () => {
    if (text.trim() === '') {
      setTextError('Paste or type the ingredients first, one per line.');
      return;
    }
    setTextError(null);
    setSubmitError(null);
    setSubmitting(true);

    try {
      const recipe = await createRecipe({ title: title.trim(), text });
      setTitle('');
      setText('');
      router.push(`/recipes/${recipe.id}`);
    } catch (error) {
      setSubmitError(error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      {backend.status === 'error' ? (
        <View style={styles.status}>
          <BackendStatusCard status={backend.status} health={backend.health} error={backend.error} onRetry={backend.refresh} />
        </View>
      ) : null}
      <MockDataNotice dataSource={backend.health?.dataSource} />

      <Text style={styles.title} accessibilityRole="header">
        Find the best store for your recipe
      </Text>
      <Text style={styles.subtitle}>Paste a recipe's ingredients. You can check and correct them on the next screen.</Text>

      <Card>
        <TextField
          label="Recipe name (optional)"
          value={title}
          onChangeText={setTitle}
          maxLength={TITLE_MAX_LENGTH}
          placeholder="Chicken Alfredo"
          returnKeyType="next"
          testID="recipe-title"
        />
        <TextField
          label="Ingredients"
          value={text}
          onChangeText={(value) => {
            setText(value);
            if (textError) setTextError(null);
          }}
          multiline
          maxLength={TEXT_MAX_LENGTH}
          placeholder={'2 cups flour\n3 cloves garlic, minced\nsalt to taste'}
          help="One ingredient per line. A whole pasted recipe works too: the steps are ignored."
          error={textError}
          autoCapitalize="none"
          autoCorrect={false}
          testID="recipe-text"
        />

        {submitError ? <ErrorView error={submitError} title="The recipe could not be read" /> : null}

        <Button label="Read ingredients" onPress={submit} loading={submitting} testID="submit-recipe" />
        {text === '' ? (
          <View style={styles.example}>
            <Button
              label="Fill in an example"
              variant="quiet"
              compact
              onPress={() => {
                setTitle(EXAMPLE.title);
                setText(EXAMPLE.text);
                setTextError(null);
              }}
            />
          </View>
        ) : null}
      </Card>

      <SectionHeading>Previous recipes</SectionHeading>
      {recipes.status === 'loading' ? <LoadingView label="Loading recipes…" /> : null}
      {recipes.status === 'error' ? <ErrorView error={recipes.error} onRetry={recipes.reload} title="The recipes could not be loaded" /> : null}
      {recipes.status === 'ready' && recipes.data.length === 0 ? (
        <EmptyView title="No recipes yet" message="Recipes you enter will be listed here." testID="no-recipes" />
      ) : null}
      {recipes.status === 'ready'
        ? recipes.data.map((recipe) => (
            <Pressable
              key={recipe.id}
              onPress={() => router.push(`/recipes/${recipe.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${recipe.title}, ${plural(recipe.ingredientCount, 'ingredient')}, ${formatDate(recipe.createdAt)}`}
              testID="recipe-link"
              style={({ pressed }) => [styles.recipe, pressed && styles.recipePressed]}
            >
              <View style={styles.recipeText}>
                <Text style={styles.recipeTitle}>{recipe.title}</Text>
                <Text style={styles.recipeMeta}>
                  {plural(recipe.ingredientCount, 'ingredient')} {'·'} {formatDate(recipe.createdAt)}
                </Text>
              </View>
              <Text style={styles.chevron}>{'›'}</Text>
            </Pressable>
          ))
        : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  status: { marginBottom: spacing.md },
  title: { fontSize: type.title, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  subtitle: { fontSize: type.body, lineHeight: 21, color: colors.textMuted, marginBottom: spacing.lg },
  example: { marginTop: spacing.sm, alignItems: 'center' },
  recipe: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  recipePressed: { backgroundColor: colors.neutralBackground },
  recipeText: { flex: 1 },
  recipeTitle: { fontSize: type.large, fontWeight: '600', color: colors.text },
  recipeMeta: { fontSize: type.small, color: colors.textMuted, marginTop: 2 },
  chevron: { fontSize: 28, color: colors.textSubtle, marginLeft: spacing.sm },
});
