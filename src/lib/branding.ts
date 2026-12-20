import { z } from 'zod';

export function imageDataUrlSchema(label: string) {
  return z.string()
    .max(2_800_000, label + ' image must be under 2 MB')
    .regex(
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/,
      label + ' must be a valid PNG, JPEG, or WebP image'
    );
}

const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a six-digit hex color').nullish();

export const wallColorsSchema = z.object({
  board_color: color,
  card_color: color,
  ink_color: color,
  accent_color: color,
});

export const kioskBrandingSchema = z.object({
  background_color: color,
  surface_color: color,
  text_color: color,
  accent_color: color,
  heading: z.string().trim().max(120).optional(),
  welcome_text: z.string().trim().max(320).optional(),
  submit_label: z.string().trim().max(32).optional(),
  background_data_url: imageDataUrlSchema('Kiosk background').nullish(),
  logo_data_url: imageDataUrlSchema('Kiosk logo').nullish(),
});

export type WallColors = z.infer<typeof wallColorsSchema>;
export type KioskBranding = z.infer<typeof kioskBrandingSchema>;

/** Choose black or white for the higher contrast on a custom surface. */
export function foreground(hex: string): string {
  const [r, g, b] = [1, 3, 5].map(i => {
    const value = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#FFFFFF';
}

export function kioskPresentation(config: KioskBranding) {
  return {
    rating: config.accent_color ?? undefined,
    panel: Boolean(config.background_data_url || config.surface_color || config.background_color),
  };
}

export function kioskColors(config: KioskBranding) {
  const { surface_color: surface, background_color: background, text_color, accent_color: primary } = config;
  const text = text_color || (surface && foreground(surface));
  return {
    ...(background && { surface: background }),
    ...(surface && {
      'surface-container': surface, 'surface-container-low': surface,
      'surface-container-lowest': surface, 'surface-container-high': surface,
      'surface-container-highest': surface,
    }),
    ...(text && { 'on-surface': text, 'on-surface-variant': text }),
    ...(primary && {
      primary, 'on-primary': foreground(primary),
      'primary-container': primary, 'on-primary-container': foreground(primary),
    }),
  };
}

export function canFloat(config: { wall_style?: string; card_color?: string | null }) {
  return (!config.wall_style || config.wall_style === 'classic') && !config.card_color;
}

// A Classic spotlight needs its own surface even when the wall shows floating ink.
export function classicSurface(colors: WallColors, floating: boolean) {
  return colors.card_color || (floating && colors.board_color) ||
    (colors.ink_color ? foreground(colors.ink_color) : undefined);
}

export function wallInk(colors: WallColors, floating = false) {
  const surface = colors.card_color || (floating && colors.board_color);
  return colors.ink_color || (surface ? foreground(surface) : undefined);
}

export function wallColorOptions(preview: { board: string; card: string; ink: string; accent: string }) {
  return [
    ['board_color', 'Board', preview.board],
    ['card_color', 'Card', preview.card],
    ['ink_color', 'Text and ink', preview.ink],
    ['accent_color', 'Accent', preview.accent],
  ] as const;
}

export const kioskColorOptions = [
  ['background_color', 'Kiosk background', '#FDF8FF'],
  ['surface_color', 'Kiosk form', '#FFFFFF'],
  ['text_color', 'Kiosk text', '#1D1B20'],
  ['accent_color', 'Kiosk accent', '#6750A4'],
] as const;

export const kioskTextOptions = [
  ['heading', 'Kiosk heading', 120],
  ['welcome_text', 'Welcome text', 320],
  ['submit_label', 'Submit button label', 32],
] as const;
