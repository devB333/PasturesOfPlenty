import { StyleSheet, View } from 'react-native';
import { DITHER_TILES } from '../utils/ditherTiles';

/**
 * The web version of Dither.js: same props, same result.
 *
 * A browser can scale a tiny image up without smoothing it, so the pattern is
 * drawn from one small image as a CSS background, whatever the screen density.
 */
export function Dither({ name, edge = 'top', fill = false }) {
  const tile = DITHER_TILES[name];
  return (
    <View
      aria-hidden={true}
      style={[
        fill ? StyleSheet.absoluteFill : [styles.strip, { height: tile.height }],
        !fill && edge === 'bottom' && styles.bottom,
        styles.noTouch,
        {
          backgroundImage: `url(${tile.uri})`,
          backgroundRepeat: fill ? 'repeat' : 'repeat-x',
          backgroundSize: `${tile.width}px ${tile.height}px`,
          imageRendering: 'pixelated',
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  strip: { position: 'absolute', top: 0, left: 0, right: 0 },
  bottom: { top: 'auto', bottom: 0, transform: [{ scaleY: -1 }] },
  noTouch: { pointerEvents: 'none' },
});
