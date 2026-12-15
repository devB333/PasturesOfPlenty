import { createContext, useContext } from 'react';
import { Platform, StyleSheet, Text as NativeText } from 'react-native';
import { colors, fontName, type } from '../utils/theme';

/**
 * The app's font. On the web a list can name fallbacks for the moment before
 * the pixel font arrives; a phone takes one name and falls back by itself.
 */
export const fontFamily = Platform.select({ web: `${fontName}, "Courier New", monospace`, default: fontName });

const InsideText = createContext(false);

/**
 * Use this instead of React Native's Text: it sets the pixel font and the
 * default text color and size. Text nested inside other text inherits from
 * its parent instead, so "<Text>one <Text style={bold}>two</Text></Text>"
 * keeps the outer color.
 */
export function Text({ style, ...props }) {
  const nested = useContext(InsideText);
  const text = <NativeText {...props} style={[nested ? styles.nested : styles.base, style, styles.oneWeight]} />;
  return nested ? text : <InsideText.Provider value={true}>{text}</InsideText.Provider>;
}

const styles = StyleSheet.create({
  base: { fontFamily, color: colors.text, fontSize: type.body },
  nested: { fontFamily },
  // The font has a single weight. A browser or phone asked for bold would
  // fake it by smearing the pixels, so emphasis is done with color instead.
  oneWeight: { fontWeight: 'normal' },
});
