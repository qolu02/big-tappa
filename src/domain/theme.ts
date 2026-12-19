/**
 * The look is built from two colors only: a ground (the paper everything sits
 * on) and an accent (the paper cut out and laid on top). Every other color on
 * screen is worked out from those two, so any pair the user dials in still
 * gives a readable, two-tone result.
 */

export interface HSL {
  /** Hue, 0 to 360. */
  h: number;
  /** Saturation, 0 to 100. */
  s: number;
  /** Lightness, 0 to 100. */
  l: number;
}

export interface ThemeChoice {
  ground: HSL;
  accent: HSL;
}

export interface ThemePreset extends ThemeChoice {
  key: string;
  name: string;
}

export const PRESETS: ThemePreset[] = [
  { key: 'teal-coffee', name: 'Teal on coffee', ground: { h: 24, s: 26, l: 20 }, accent: { h: 176, s: 36, l: 40 } },
  { key: 'ink-oat', name: 'Ink', ground: { h: 35, s: 28, l: 83 }, accent: { h: 0, s: 0, l: 20 } },
  { key: 'mustard-navy', name: 'Mustard on navy', ground: { h: 222, s: 28, l: 20 }, accent: { h: 42, s: 50, l: 52 } },
  { key: 'olive-charcoal', name: 'Olive on charcoal', ground: { h: 60, s: 4, l: 17 }, accent: { h: 72, s: 32, l: 46 } },
  { key: 'emerald-oat', name: 'Emerald on oat', ground: { h: 36, s: 28, l: 83 }, accent: { h: 155, s: 37, l: 51 } },
  { key: 'plum-oat', name: 'Plum on oat', ground: { h: 36, s: 28, l: 83 }, accent: { h: 318, s: 26, l: 38 } },
  { key: 'forest-sand', name: 'Forest on sand', ground: { h: 46, s: 30, l: 80 }, accent: { h: 150, s: 30, l: 30 } },
];

/** Teal on coffee: the colors of the app's icon. */
const FIRST = PRESETS.find((p) => p.key === 'teal-coffee') ?? PRESETS[0];
export const DEFAULT_THEME: ThemeChoice = { ground: FIRST.ground, accent: FIRST.accent };

/** Limits for the color dials. */
export const DIAL_LIMITS = { s: { min: 0, max: 100 }, l: { min: 5, max: 95 } } as const;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

type RGB = [number, number, number];

export function toRgb({ h, s, l }: HSL): RGB {
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
  const hue = (((h % 360) + 360) % 360) / 60;
  const chroma = (1 - Math.abs(2 * light - 1)) * sat;
  const x = chroma * (1 - Math.abs((hue % 2) - 1));
  const m = light - chroma / 2;
  const [r, g, b] =
    hue < 1 ? [chroma, x, 0]
    : hue < 2 ? [x, chroma, 0]
    : hue < 3 ? [0, chroma, x]
    : hue < 4 ? [0, x, chroma]
    : hue < 5 ? [x, 0, chroma]
    : [chroma, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

const hexOf = (rgb: RGB) => `#${rgb.map((v) => clamp(v, 0, 255).toString(16).padStart(2, '0')).join('')}`;

export const toHex = (c: HSL) => hexOf(toRgb(c));

const lighten = (c: HSL, by: number): HSL => ({ ...c, l: clamp(c.l + by, 0, 100) });

const mix = (a: RGB, b: RGB, share: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * share),
  Math.round(a[1] + (b[1] - a[1]) * share),
  Math.round(a[2] + (b[2] - a[2]) * share),
];

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(rgb: RGB): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: RGB, b: RGB): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export interface Palette {
  /** True when the ground is dark, so text is light. */
  dark: boolean;
  /** The ground paper. */
  bg: string;
  /** A darker band of the ground, for the header and the tab bar. */
  deep: string;
  /** Paper laid on top of the ground. */
  raised: string;
  /** The lit top edge of raised paper, for gradients. */
  raisedHi: string;
  /** A well cut into the ground. */
  sunk: string;
  ink: string;
  muted: string;
  /** Hairlines and inactive marks. */
  faint: string;
  /** Marks that are switched off or not chosen yet: faint, but always told apart from the card they sit on. */
  off: string;
  accent: string;
  accentHi: string;
  accentLo: string;
  /** Text and icons sitting on the accent. */
  onAccent: string;
  danger: string;
  /** The neutral used for a satisfied clock. */
  quiet: string;
  shadow: string;
  /** A hard, short shadow that reads as the thickness of the paper. */
  edge: string;
  glint: string;
  /** Soft light on the top of raised paper. */
  lit: string;
  /** The slot a switch slides in when it is off: the ground color itself, sunk well below a card. */
  slot: string;
  /** The knob of a switch: always the lightest paper on screen. */
  knob: string;
  /** Hint text in an empty box: the page color itself, deepened (or lifted) until it reads. */
  hint: string;
  /** The accent as a line color on the ground: same hue, lightened or darkened until it stands out, as text is. */
  accentInk: string;
  /** Behind selected text in a box: the accent, thinned into the well's own color until the text on it still reads. */
  select: string;
  /** The accent's opposite on the color wheel, for a second kind of mark (holidays on the calendar). */
  counter: string;
}

/** Shift a color's lightness, away from the surface it sits on, until it contrasts with that surface. */
function readable(color: HSL, surface: RGB, lighter: boolean): HSL {
  let c = color;
  while (contrast(toRgb(c), surface) < 3.2 && c.l > 4 && c.l < 96) c = { ...c, l: c.l + (lighter ? 3 : -3) };
  return c;
}

/** Ink faded toward the ground as far as it can go while still standing out from the card. */
function offMark(ink: RGB, ground: RGB, card: RGB): RGB {
  let share = 0.82;
  while (share > 0.3 && contrast(mix(ink, ground, share), card) < 1.9) share -= 0.04;
  return mix(ink, ground, share);
}

/**
 * The highlight behind selected text. It is the accent laid thinly over the well, so it belongs to the theme,
 * and it is thinned further for as long as the ink on top of it would be hard to read.
 */
function selection(accent: RGB, well: RGB, ink: RGB): RGB {
  let share = 0.5;
  let color = mix(well, accent, share);
  while (contrast(ink, color) < 4.5 && share > 0.1) {
    share -= 0.05;
    color = mix(well, accent, share);
  }
  return color;
}

export function derive(choice: ThemeChoice): Palette {
  const { ground, accent } = choice;
  const groundRgb = toRgb(ground);
  // Ink keeps a little of the ground's hue so the screen stays two-tone.
  const lightInk: HSL = { h: ground.h, s: Math.min(ground.s, 30), l: 93 };
  const darkInk: HSL = { h: ground.h, s: Math.min(ground.s, 35), l: 13 };
  const dark = contrast(toRgb(lightInk), groundRgb) >= contrast(toRgb(darkInk), groundRgb);
  const inkRgb = toRgb(dark ? lightInk : darkInk);

  const accentRgb = toRgb(accent);
  const onAccent =
    contrast(toRgb(lightInk), accentRgb) >= contrast(toRgb(darkInk), accentRgb) ? lightInk : darkInk;

  return {
    dark,
    bg: toHex(ground),
    deep: toHex(lighten(ground, dark ? -6 : -9)),
    raised: toHex(lighten(ground, dark ? 6 : 7)),
    raisedHi: toHex(lighten(ground, dark ? 9 : 10)),
    sunk: toHex(lighten(ground, dark ? -4 : -6)),
    ink: hexOf(inkRgb),
    muted: hexOf(mix(inkRgb, groundRgb, 0.4)),
    faint: hexOf(mix(inkRgb, groundRgb, 0.8)),
    off: hexOf(offMark(inkRgb, groundRgb, toRgb(lighten(ground, dark ? 6 : 7)))),
    accent: toHex(accent),
    accentHi: toHex(lighten(accent, 7)),
    accentLo: toHex(lighten(accent, -10)),
    onAccent: toHex(onAccent),
    danger: toHex({ h: 6, s: 46, l: dark ? 60 : 44 }),
    quiet: hexOf(mix(inkRgb, groundRgb, 0.62)),
    shadow: dark ? 'rgba(0,0,0,0.42)' : 'rgba(40,25,10,0.24)',
    edge: dark ? 'rgba(0,0,0,0.5)' : 'rgba(40,25,10,0.3)',
    glint: dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.65)',
    slot: toHex(lighten(ground, dark ? -9 : -15)),
    knob: dark ? hexOf(inkRgb) : toHex(lighten(ground, 11)),
    hint: toHex({ h: ground.h, s: clamp(ground.s + 6, 0, 45), l: dark ? clamp(ground.l + 32, 48, 66) : clamp(ground.l - 36, 36, 50) }),
    accentInk: toHex(readable(accent, toRgb(lighten(ground, dark ? -6 : -9)), dark)),
    // The opposite of the accent. A gray accent has no opposite, so it borrows the ground's own hue instead.
    counter: toHex(
      accent.s < 12
        ? { h: ground.h, s: clamp(ground.s + 14, 0, 48), l: dark ? 64 : 46 }
        : { h: (accent.h + 180) % 360, s: clamp(accent.s, 30, 48), l: dark ? 64 : 46 },
    ),
    select: hexOf(selection(accentRgb, toRgb(lighten(ground, dark ? -4 : -6)), inkRgb)),
    lit: dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.45)',
  };
}

export const sameColor = (a: HSL, b: HSL) => a.h === b.h && a.s === b.s && a.l === b.l;

/** The preset a choice matches exactly, if any. */
export const presetOf = (choice: ThemeChoice): ThemePreset | undefined =>
  PRESETS.find((p) => sameColor(p.ground, choice.ground) && sameColor(p.accent, choice.accent));

/** The themes someone has saved for themselves, cleaned up; anything unusable is dropped. */
export function readSavedThemes(stored: unknown): ThemePreset[] {
  if (!Array.isArray(stored)) return [];
  const out: ThemePreset[] = [];
  for (const item of stored as Partial<ThemePreset>[]) {
    if (!item || typeof item.key !== 'string' || typeof item.name !== 'string' || !item.name.trim()) continue;
    if (out.some((t) => t.key === item.key)) continue;
    const raw = { ground: item.ground, accent: item.accent };
    const theme = readTheme(raw);
    // readTheme answers bad input with the default; only keep what was really stored.
    if (JSON.stringify(theme) !== JSON.stringify(raw)) continue;
    out.push({ key: item.key, name: item.name.trim(), ...theme });
  }
  return out;
}

/** A stored color, cleaned up, or null when it is not one. */
function readColor(v: unknown): HSL | null {
  const c = v as Partial<HSL> | null;
  if (!c || typeof c.h !== 'number' || typeof c.s !== 'number' || typeof c.l !== 'number') return null;
  if (![c.h, c.s, c.l].every(Number.isFinite)) return null;
  return { h: clamp(Math.round(c.h), 0, 360), s: clamp(Math.round(c.s), 0, 100), l: clamp(Math.round(c.l), 0, 100) };
}

/** Clean up a stored value, falling back to the default when it is not a usable theme. */
export function readTheme(stored: unknown): ThemeChoice {
  const s = stored as Partial<ThemeChoice> | null;
  const ground = readColor(s?.ground);
  const accent = readColor(s?.accent);
  return ground && accent ? { ground, accent } : DEFAULT_THEME;
}

// ---------- saved colors ----------

/** The color editor's palette of saved colors: two rows of nine places, each holding a color or nothing. */
export const PALETTE_COLUMNS = 9;
export const PALETTE_SIZE = PALETTE_COLUMNS * 2;
export type SavedColors = (HSL | null)[];

/**
 * The palette with a color saved into one place, over whatever was there. A color is kept in whole numbers,
 * as it is read back.
 */
export function placeColor(cells: SavedColors, at: number, color: HSL): SavedColors {
  if (at < 0 || at >= cells.length) return cells;
  const whole = { h: Math.round(color.h), s: Math.round(color.s), l: Math.round(color.l) };
  return cells.map((old, i) => (i === at ? whole : old));
}

/** Where a color is saved when no place was chosen: the first empty one, or the first of all when none is. */
export const freeCell = (cells: SavedColors): number => Math.max(0, cells.indexOf(null));

/** The saved colors as stored: always every place, empty where nothing usable was stored. */
export function readSavedColors(stored: unknown): SavedColors {
  const list = Array.isArray(stored) ? stored : [];
  return Array.from({ length: PALETTE_SIZE }, (_, i) => readColor(list[i]));
}

// ---------- recently used colors ----------

/** How many recently used colors the person and task forms offer, in one row. */
export const RECENT_COLORS = 6;
const HEX = /^#[0-9a-f]{6}$/;

/**
 * The recently used colors after one more is used: it goes first, each color is there once, and the oldest
 * drops off the end. A theme tone ("accent") is not a color of its own and leaves the list as it was.
 */
export function withRecentColor(recent: string[], color: string): string[] {
  const hex = color.toLowerCase();
  if (!HEX.test(hex)) return recent;
  return [hex, ...recent.filter((c) => c !== hex)].slice(0, RECENT_COLORS);
}

/** The recently used colors as stored, cleaned up. */
export function readRecentColors(stored: unknown): string[] {
  if (!Array.isArray(stored)) return [];
  return stored.reduce<string[]>((out, item) => (typeof item === 'string' ? withRecentColorLast(out, item) : out), []);
}
const withRecentColorLast = (out: string[], color: string): string[] => {
  const hex = color.toLowerCase();
  return HEX.test(hex) && !out.includes(hex) && out.length < RECENT_COLORS ? [...out, hex] : out;
};

// ---------- colors as text ----------

export type ColorMode = 'hex' | 'rgb' | 'hsl';

export function fromRgb([r, g, b]: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: Math.round(l * 100) };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return { h: Math.round((h * 60 + 360) % 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

/** Write a color the way the given mode spells it: #2f6f5e, rgb(47, 111, 94) or hsl(164, 40%, 31%). */
export function formatColor(c: HSL, mode: ColorMode): string {
  if (mode === 'hex') return toHex(c);
  if (mode === 'rgb') return `rgb(${toRgb(c).join(', ')})`;
  return `hsl(${c.h}, ${c.s}%, ${c.l}%)`;
}

/**
 * Read a color someone typed. Accepts hex (#abc, #aabbcc, with or without the #),
 * rgb()/rgba() and hsl()/hsla(); bare numbers such as "47, 111, 94" are read in
 * the given mode. Any alpha value is ignored. Returns null when it is not a color.
 */
export function parseColor(text: string, mode: ColorMode = 'hex'): HSL | null {
  const t = text.trim().toLowerCase();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(t);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, (ch) => ch + ch) : hex[1];
    return fromRgb([parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]);
  }
  const call = /^(rgba?|hsla?)\s*\((.*)\)$/.exec(t);
  const kind = call ? (call[1].startsWith('rgb') ? 'rgb' : 'hsl') : mode;
  if (!call && kind === 'hex') return null;
  const numbers = (call ? call[2] : t)
    .split(/[\s,\/]+/)
    .filter(Boolean)
    .map((part) => Number(part.replace(/%|deg$/g, '')));
  if (numbers.length < 3 || numbers.slice(0, 3).some((n) => !Number.isFinite(n))) return null;
  const [a, b, c] = numbers;
  if (kind === 'rgb') {
    if ([a, b, c].some((n) => n < 0 || n > 255)) return null;
    return fromRgb([Math.round(a), Math.round(b), Math.round(c)]);
  }
  if (b < 0 || b > 100 || c < 0 || c > 100) return null;
  return { h: Math.round(((a % 360) + 360) % 360), s: Math.round(b), l: Math.round(c) };
}

// ---------- the disc behind a person's initials ----------

/** The papers a person's initials can sit on that follow the theme. */
export const AVATAR_TONES = ['accent', 'accentLo', 'accentHi', 'ink'] as const;
export type AvatarTone = (typeof AVATAR_TONES)[number];

/** A stable tone for someone who has not been given one, from their id (never from their name). */
export function toneFor(seed: string): AvatarTone {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

/**
 * The fill and text colors for a person's initials. `color` is one of the theme
 * tones, a hex color of their own, or null for the tone their id gives them.
 */
export function avatarColors(p: Palette, color: string | null, seed: string): { paper: string; ink: string } {
  const custom = color ? parseColor(color) : null;
  if (color && color.startsWith('#') && custom) {
    const rgb = toRgb(custom);
    const light: RGB = [245, 240, 232];
    const dark: RGB = [38, 30, 24];
    return { paper: toHex(custom), ink: hexOf(contrast(light, rgb) >= contrast(dark, rgb) ? light : dark) };
  }
  const tone = (AVATAR_TONES as readonly string[]).includes(color ?? '') ? (color as AvatarTone) : toneFor(seed);
  const paper = p[tone];
  return { paper, ink: tone === 'ink' ? p.bg : p.onAccent };
}
