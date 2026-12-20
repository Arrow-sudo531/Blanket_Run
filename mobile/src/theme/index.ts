/** The colours of the WarmMesh portal, with larger type and touch targets for use outdoors. */
export const colors = {
  background: '#f8fafc',
  surface: '#ffffff',
  text: '#0f172a',
  muted: '#526077',
  border: '#e2e8f0',
  input: '#94a3b8',
  subtle: '#f1f5f9',
  slate: '#0f172a',
  slateRaised: '#1e293b',
  onSlate: '#ffffff',
  onSlateMuted: '#cbd5e1',
  primary: '#b45309',
  primaryPressed: '#92400e',
  primarySoft: '#fef3c7',
  onPrimary: '#ffffff',
  amber: '#f59e0b',
  good: '#166534',
  goodSoft: '#dcfce7',
  critical: '#b91c1c',
  criticalSoft: '#fee2e2',
  info: '#1e40af',
  infoSoft: '#dbeafe',
  scrim: 'rgba(15, 23, 42, 0.6)',
} as const

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const
export const radius = { sm: 6, md: 10, lg: 14, full: 999 } as const
/** Larger than Android's minimum of 48, for cold or gloved hands. */
export const touch = 52

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const

export const type = {
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  heading: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  strong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  smallStrong: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
} as const

export type Tone = 'neutral' | 'primary' | 'info' | 'good' | 'critical'
export const tones: Record<Tone, { text: string; soft: string }> = {
  neutral: { text: '#334155', soft: colors.subtle },
  primary: { text: colors.primaryPressed, soft: colors.primarySoft },
  info: { text: colors.info, soft: colors.infoSoft },
  good: { text: colors.good, soft: colors.goodSoft },
  critical: { text: colors.critical, soft: colors.criticalSoft },
}
