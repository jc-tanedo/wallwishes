import {
  argbFromHex,
  Hct,
  hexFromArgb,
  MaterialDynamicColors,
  SchemeExpressive,
} from '@material/material-color-utilities';
import type { ThemeMode } from '@wallwishes/types';

export const DEFAULT_M3_SEED_COLOR = '#4A3B8C';

const HEX_SEED_RE = /^#[0-9a-fA-F]{6}$/;

export interface M3Palette {
  seedColor: string;
  mode: ThemeMode;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  surface: string;
  surfaceDim: string;
  surfaceBright: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  onSurface: string;
  onSurfaceVariant: string;
  background: string;
  onBackground: string;
  outline: string;
  outlineVariant: string;
  error: string;
  errorContainer: string;
  onError: string;
  onErrorContainer: string;
  inverseSurface: string;
  inverseOnSurface: string;
  inversePrimary: string;
  scrim: string;
  shadow: string;
}

const dynamicColors = new MaterialDynamicColors();

export function normalizeSeedColor(seedColor: string): string {
  if (typeof seedColor === 'string') {
    const trimmed = seedColor.trim();
    if (HEX_SEED_RE.test(trimmed)) return trimmed;
  }
  return DEFAULT_M3_SEED_COLOR;
}

export function buildM3Palette(seedColor: string, mode: ThemeMode): M3Palette {
  const safeSeed = normalizeSeedColor(seedColor);
  const hct = Hct.fromInt(argbFromHex(safeSeed));
  const scheme = new SchemeExpressive(hct, mode === 'dark', 0);
  const pick = (color: ReturnType<MaterialDynamicColors['primary']>) =>
    hexFromArgb(color.getArgb(scheme));

  return {
    seedColor: safeSeed,
    mode,
    primary: pick(dynamicColors.primary()),
    onPrimary: pick(dynamicColors.onPrimary()),
    primaryContainer: pick(dynamicColors.primaryContainer()),
    onPrimaryContainer: pick(dynamicColors.onPrimaryContainer()),
    secondary: pick(dynamicColors.secondary()),
    onSecondary: pick(dynamicColors.onSecondary()),
    secondaryContainer: pick(dynamicColors.secondaryContainer()),
    onSecondaryContainer: pick(dynamicColors.onSecondaryContainer()),
    tertiary: pick(dynamicColors.tertiary()),
    onTertiary: pick(dynamicColors.onTertiary()),
    tertiaryContainer: pick(dynamicColors.tertiaryContainer()),
    onTertiaryContainer: pick(dynamicColors.onTertiaryContainer()),
    surface: pick(dynamicColors.surface()),
    surfaceDim: pick(dynamicColors.surfaceDim()),
    surfaceBright: pick(dynamicColors.surfaceBright()),
    surfaceContainerLowest: pick(dynamicColors.surfaceContainerLowest()),
    surfaceContainerLow: pick(dynamicColors.surfaceContainerLow()),
    surfaceContainer: pick(dynamicColors.surfaceContainer()),
    surfaceContainerHigh: pick(dynamicColors.surfaceContainerHigh()),
    surfaceContainerHighest: pick(dynamicColors.surfaceContainerHighest()),
    onSurface: pick(dynamicColors.onSurface()),
    onSurfaceVariant: pick(dynamicColors.onSurfaceVariant()),
    background: pick(dynamicColors.background()),
    onBackground: pick(dynamicColors.onBackground()),
    outline: pick(dynamicColors.outline()),
    outlineVariant: pick(dynamicColors.outlineVariant()),
    error: pick(dynamicColors.error()),
    errorContainer: pick(dynamicColors.errorContainer()),
    onError: pick(dynamicColors.onError()),
    onErrorContainer: pick(dynamicColors.onErrorContainer()),
    inverseSurface: pick(dynamicColors.inverseSurface()),
    inverseOnSurface: pick(dynamicColors.inverseOnSurface()),
    inversePrimary: pick(dynamicColors.inversePrimary()),
    scrim: pick(dynamicColors.scrim()),
    shadow: pick(dynamicColors.shadow()),
  };
}
