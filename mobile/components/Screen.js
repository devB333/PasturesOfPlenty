import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, pixel, spacing } from '../utils/theme';
import { Dither } from './Dither';

// Keeps text lines a readable length on wide screens (the web build, tablets).
const MAX_CONTENT_WIDTH = 720;

/**
 * The frame every screen sits in: a scrolling area and, optionally, a footer
 * that stays at the bottom for the screen's main action.
 *
 * @param {{ children: React.ReactNode, footer?: React.ReactNode, refreshControl?: React.ReactElement }} props
 */
export function Screen({ children, footer, refreshControl }) {
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* The navigation bar's color, dithering away behind the content as it scrolls. */}
      <Dither name="fadeGlow" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, !footer && { paddingBottom: spacing.xl + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
      >
        <View style={styles.column}>{children}</View>
      </ScrollView>

      {footer ? (
        <View style={[styles.footer, { paddingBottom: spacing.md + insets.bottom }]}>
          <View style={styles.column}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xl },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: pixel,
    borderTopColor: colors.bevelLight,
  },
});
