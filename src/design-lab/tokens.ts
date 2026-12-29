// Design lab tokens (SPEC-v2 §1). One accent, one neutral grey family, a stated radius rule.
import { Easing } from 'react-native-reanimated';

export type Scheme = 'light' | 'dark';

const light = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  raised: '#FFFFFF',
  tint: '#F7F7F7',
  bookPage: '#F7F7F7',
  chip: '#F2F2F2',
  hairline: '#DDDDDD',
  divider: '#EBEBEB',
  text: '#222222',
  text2: '#6A6A6A',
  disabled: '#B0B0B0',
  disabledFill: '#EBEBEB',
  accent: '#D0450A',
  accentText: '#D0450A',
  onAccent: '#FFFFFF',
  ink: '#222222',
  onInk: '#FFFFFF',
  success: '#1E7A3C',
  successTint: '#E8F3EC',
  danger: '#C0183D',
  band: '#F2F2F2',
  press: '#F7F7F7',
  dashed: '#B0B0B0',
  field: '#B0B0B0',
  thumb: '#FFFFFF',
  backdrop: 'rgba(0,0,0,0.4)',
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#121212',
  surface: '#1E1E1E',
  raised: '#2A2A2A',
  tint: '#1E1E1E',
  bookPage: '#121212',
  chip: '#3A3A3A',
  hairline: '#333333',
  divider: '#333333',
  text: '#F7F7F7',
  text2: '#A0A0A0',
  disabled: '#5C5C5C',
  disabledFill: '#2A2A2A',
  accent: '#D0450A',
  accentText: '#FF7A3D',
  onAccent: '#FFFFFF',
  ink: '#F7F7F7',
  onInk: '#121212',
  success: '#5BCB82',
  successTint: '#15301F',
  danger: '#FF6B8A',
  band: '#3A3A3A',
  press: '#2A2A2A',
  dashed: '#5C5C5C',
  field: '#5C5C5C',
  thumb: '#5C5C5C',
  backdrop: 'rgba(0,0,0,0.6)',
};

export const palettes: Record<Scheme, Palette> = { light, dark };

/** Radius rule: 12 inputs/tiles, 16 cards, 24 sheets + expanded card, pill for every button/chip, circle for avatars/days. */
export const radius = {
  input: 12,
  card: 16,
  sheet: 24,
  pill: 999,
  /** Named exception: the 24pt checkbox (SPEC-v2 Who's coming). */
  checkbox: 6,
} as const;

export const space = {
  gutter: 24,
  gutterExpanded: 12,
  cardPad: 20,
  listPad: 16,
  cardGap: 16,
  sectionGap: 32,
} as const;

/** Level 1 only, for floating things. Dark uses the raised surface instead of a shadow. */
export const shadow1 = '0px 6px 20px rgba(0,0,0,0.12)';

export type TypeRole =
  | 'largeTitle'
  | 'title1'
  | 'title2'
  | 'headline'
  | 'body'
  | 'bodyStrong'
  | 'callout'
  | 'calloutStrong'
  | 'subhead'
  | 'subheadStrong'
  | 'switcher'
  | 'footnote'
  | 'footnoteStrong'
  | 'tab'
  | 'button'
  | 'price';

export const typeRamp: Record<
  TypeRole,
  { fontSize: number; fontWeight: '400' | '500' | '600' | '700'; lineHeight: number }
> = {
  largeTitle: { fontSize: 32, fontWeight: '700', lineHeight: 38 },
  title1: { fontSize: 26, fontWeight: '700', lineHeight: 32 },
  title2: { fontSize: 22, fontWeight: '600', lineHeight: 28 },
  headline: { fontSize: 17, fontWeight: '600', lineHeight: 22 },
  body: { fontSize: 17, fontWeight: '400', lineHeight: 24 },
  bodyStrong: { fontSize: 17, fontWeight: '600', lineHeight: 24 },
  callout: { fontSize: 16, fontWeight: '500', lineHeight: 22 },
  calloutStrong: { fontSize: 16, fontWeight: '600', lineHeight: 22 },
  subhead: { fontSize: 15, fontWeight: '400', lineHeight: 20 },
  subheadStrong: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  switcher: { fontSize: 14, fontWeight: '500', lineHeight: 18 },
  footnote: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
  footnoteStrong: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  tab: { fontSize: 13, fontWeight: '500', lineHeight: 16 },
  button: { fontSize: 17, fontWeight: '600', lineHeight: 22 },
  price: { fontSize: 20, fontWeight: '700', lineHeight: 26 },
};

/** The one ease-out curve (SPEC-v2 §1.8). */
export const EASE = Easing.bezier(0.23, 1, 0.32, 1);
export const PRESS_IN_MS = 120;
export const EXPAND_MS = 250;
