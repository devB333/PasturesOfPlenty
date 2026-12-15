// Colors, spacing, and type sizes shared by every screen, so the app looks
// like one thing and a change is made in one place.
//
// The look is a dark, PlayStation-era menu: a small palette, square corners,
// beveled edges, a pixel font, and gradients drawn as ordered-dither patterns
// instead of smooth blends (see scripts/buildDither.js).
//
// This file imports nothing, so the tests can load it without React Native.

export const colors = {
  background: '#080818',
  surface: '#141430',
  // Dithered into the top of a panel, so panels are lit from above.
  surfaceGlow: '#28286c',
  // The navigation bar, and the top of every screen where it dithers away
  // into the background.
  glow: '#30209c',
  // A field the user types in: darker than the panel it is set into.
  inset: '#04040c',

  border: '#484880',
  // Beveled edges: light from the top left.
  bevelLight: '#8080c8',
  bevelDark: '#000008',

  text: '#e8e8f8',
  textMuted: '#b0b0d0',
  textSubtle: '#8c8cb4',

  primary: '#f8c030',
  primaryPressed: '#d09818',
  primaryLight: '#f8e890',
  primaryDark: '#785008',
  onPrimary: '#101020',

  // Each tone is a readable text color on its own dark tinted background.
  success: '#50e890',
  successBackground: '#0c2c1c',
  warning: '#f8d048',
  warningBackground: '#302408',
  danger: '#ff7070',
  dangerBackground: '#380c14',
  info: '#70c8f8',
  infoBackground: '#0c2438',
  neutral: '#c0c0d8',
  neutralBackground: '#28284c',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

// Square corners everywhere. The names stay so components need not change.
export const radius = { sm: 0, md: 0, pill: 0 };

// The pixel font is narrow and small for its size, so sizes are larger than
// they would be for a system font.
export const type = { small: 16, body: 18, large: 21, title: 30 };

/** Line height for running text at a given size. */
export const lineHeight = (size) => Math.round(size * 1.2);

/** Width of every border, and of one "pixel" of the dither patterns, in dp. */
export const pixel = 2;

/** The pixel font, loaded in app/_layout.js. Use components/Text, which adds fallbacks. */
export const fontName = 'VT323';

/** A hard-edged shadow one pixel down and right, for titles. */
export const titleShadow = {
  textShadowColor: colors.bevelDark,
  textShadowOffset: { width: pixel, height: pixel },
  textShadowRadius: 0,
};

/** Labels on controls and headings: capitals, slightly spaced. */
export const caps = { textTransform: 'uppercase', letterSpacing: 1 };

/** A raised edge: light on the top and left, dark on the bottom and right. */
export const raised = {
  borderWidth: pixel,
  borderTopColor: colors.bevelLight,
  borderLeftColor: colors.bevelLight,
  borderBottomColor: colors.bevelDark,
  borderRightColor: colors.bevelDark,
};

/** A sunken edge: the reverse. */
export const sunken = {
  borderWidth: pixel,
  borderTopColor: colors.bevelDark,
  borderLeftColor: colors.bevelDark,
  borderBottomColor: colors.border,
  borderRightColor: colors.border,
};

/** Text and background colors for a tone name. */
export function tone(name) {
  const known = ['success', 'warning', 'danger', 'info', 'neutral'].includes(name) ? name : 'neutral';
  return { color: colors[known], backgroundColor: colors[`${known}Background`] };
}

/** The same color on all four edges, for a style that must override a bevel. */
export const edges = (color) => ({
  borderTopColor: color,
  borderLeftColor: color,
  borderBottomColor: color,
  borderRightColor: color,
});
