/**
 * Nearwave design tokens.
 *
 * Direction: "night-time city". A deep ink canvas, warm ivory type, and one signature gradient
 * (ember → rose → violet) that marks every primary action and the brand. Mint is reserved for
 * one meaning only: someone is online right now.
 */

export const palette = {
  ink950: '#07070B',
  ink900: '#0C0C12',
  ink850: '#111118',
  ink800: '#16161F',
  ink700: '#1E1E29',
  ink600: '#2A2A37',
  ink500: '#3A3A4A',

  ivory: '#F5F2EC',
  mist: '#B9B6C3',
  fog: '#8A8797',
  smoke: '#5E5C6B',

  ember: '#FF7A45',
  rose: '#FF3D7F',
  violet: '#8B5CFF',
  mint: '#3DF5A8',
  amber: '#FFC85C',
  red: '#FF4D5E',
  sky: '#5AB8FF',
} as const;

export const colors = {
  background: palette.ink950,
  backgroundRaised: palette.ink900,
  surface: palette.ink850,
  surfaceRaised: palette.ink800,
  surfaceHigh: palette.ink700,
  surfacePressed: palette.ink600,

  border: 'rgba(255,255,255,0.07)',
  borderStrong: 'rgba(255,255,255,0.14)',
  divider: 'rgba(255,255,255,0.05)',

  text: palette.ivory,
  textSecondary: palette.mist,
  textMuted: palette.fog,
  textFaint: palette.smoke,
  textOnAccent: '#FFFFFF',

  accent: palette.rose,
  accentSoft: 'rgba(255,61,127,0.14)',
  accentBorder: 'rgba(255,61,127,0.35)',
  online: palette.mint,
  onlineSoft: 'rgba(61,245,168,0.14)',
  verified: palette.sky,
  warning: palette.amber,
  danger: palette.red,
  dangerSoft: 'rgba(255,77,94,0.12)',

  scrim: 'rgba(4,4,8,0.72)',
  glass: 'rgba(17,17,24,0.72)',
} as const;

/** The signature gradient. Use for primary actions, the brand mark and active states only. */
export const gradients = {
  brand: [palette.ember, palette.rose, palette.violet] as const,
  brandSoft: ['rgba(255,122,69,0.18)', 'rgba(255,61,127,0.14)', 'rgba(139,92,255,0.16)'] as const,
  /** Bottom-of-photo fade so text on images stays legible. */
  photoScrim: ['rgba(7,7,11,0)', 'rgba(7,7,11,0.25)', 'rgba(7,7,11,0.92)'] as const,
  canvas: ['#14101C', palette.ink950] as const,
  /** The community spectrum: a thin accent (stripes, rings), never a fill behind text. */
  pride: ['#FF4D5E', '#FF9F45', '#FFD84D', '#3DF5A8', '#5AB8FF', '#8B5CFF'] as const,
  /** Warm glow behind hero areas (profile covers, the Me tab). */
  heroGlow: ['rgba(255,61,127,0.32)', 'rgba(139,92,255,0.18)', 'rgba(7,7,11,0)'] as const,
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const radii = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const fonts = {
  display: 'InstrumentSerif_400Regular',
  displayItalic: 'InstrumentSerif_400Regular_Italic',
  regular: 'InterTight_400Regular',
  medium: 'InterTight_500Medium',
  semibold: 'InterTight_600SemiBold',
  bold: 'InterTight_700Bold',
} as const;

/** Type scale. Display styles use the serif; everything functional uses Inter Tight. */
export const type = {
  hero: { fontFamily: fonts.display, fontSize: 52, lineHeight: 54, letterSpacing: -1 },
  display: { fontFamily: fonts.display, fontSize: 38, lineHeight: 42, letterSpacing: -0.6 },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  subheading: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, letterSpacing: -0.1 },
  bodyStrong: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, letterSpacing: -0.1 },
  callout: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, letterSpacing: -0.05 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  overline: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase' as const },
  button: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 20, letterSpacing: -0.1 },
} as const;

export type TypeVariant = keyof typeof type;

export const shadows = {
  card: {
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  glow: {
    shadowColor: palette.rose,
    shadowOpacity: 0.45,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
} as const;

export const motion = {
  fast: 160,
  base: 240,
  slow: 380,
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
  springSoft: { damping: 22, stiffness: 140, mass: 1 },
} as const;

/** Minimum touch target (WCAG 2.5.5 / platform guidelines). */
export const HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 };
export const MIN_TOUCH = 44;
