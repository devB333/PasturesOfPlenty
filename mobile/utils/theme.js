// Colors, spacing, and type sizes shared by every screen, so the app looks
// like one thing and a change is made in one place.

export const colors = {
  background: '#f3f4f6',
  surface: '#ffffff',
  border: '#d1d5db',
  text: '#111827',
  textMuted: '#4b5563',
  textSubtle: '#6b7280',

  primary: '#1d4ed8',
  primaryPressed: '#1e40af',
  onPrimary: '#ffffff',

  // Each tone is a readable text color on its own tinted background.
  success: '#166534',
  successBackground: '#dcfce7',
  warning: '#92400e',
  warningBackground: '#fef3c7',
  danger: '#991b1b',
  dangerBackground: '#fee2e2',
  info: '#075985',
  infoBackground: '#e0f2fe',
  neutral: '#374151',
  neutralBackground: '#e5e7eb',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export const radius = { sm: 6, md: 10, pill: 999 };

export const type = { small: 13, body: 15, large: 17, title: 22 };

/** Text and background colors for a tone name. */
export function tone(name) {
  const known = ['success', 'warning', 'danger', 'info', 'neutral'].includes(name) ? name : 'neutral';
  return { color: colors[known], backgroundColor: colors[`${known}Background`] };
}
