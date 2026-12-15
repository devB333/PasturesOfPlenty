import { Image, StyleSheet } from 'react-native';
import { DITHER_TILES } from '../utils/ditherTiles';

// Phones tile an image at its own size, so each pattern has a file for each
// screen density (see scripts/buildDither.js). The web build uses
// Dither.web.js instead of this file.
const IMAGES = {
  fadeGlow: require('../assets/dither/fadeGlow.png'),
  fadeSurface: require('../assets/dither/fadeSurface.png'),
  fadeLight: require('../assets/dither/fadeLight.png'),
  fadeDark: require('../assets/dither/fadeDark.png'),
  stippleDark: require('../assets/dither/stippleDark.png'),
};

/**
 * A dither pattern, drawn behind whatever follows it in the same parent.
 *
 * By default it is a strip across the top of its parent, as tall as the
 * pattern, repeating sideways: a gradient that fades downward.
 *
 * @param {{
 *   name: 'fadeGlow' | 'fadeSurface' | 'fadeLight' | 'fadeDark' | 'stippleDark',
 *   edge?: 'top' | 'bottom',   // 'bottom' puts the strip at the bottom, fading upward
 *   fill?: boolean,            // cover the whole parent, repeating both ways
 * }} props
 */
export function Dither({ name, edge = 'top', fill = false }) {
  const tile = DITHER_TILES[name];
  return (
    <Image
      source={IMAGES[name]}
      resizeMode="repeat"
      fadeDuration={0}
      accessible={false}
      pointerEvents="none"
      style={[
        fill ? StyleSheet.absoluteFill : [styles.strip, { height: tile.height }],
        !fill && edge === 'bottom' && styles.bottom,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  strip: { position: 'absolute', top: 0, left: 0, right: 0, width: '100%' },
  bottom: { top: undefined, bottom: 0, transform: [{ scaleY: -1 }] },
});
