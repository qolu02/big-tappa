import {
  DEFAULT_THEME,
  PRESETS,
  avatarColors,
  contrast,
  derive,
  formatColor,
  fromRgb,
  parseColor,
  presetOf,
  readSavedThemes,
  readTheme,
  toHex,
  toRgb,
  toneFor,
} from '../theme';

const rgbOf = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

describe('theme colors', () => {
  it('converts HSL to hex', () => {
    expect(toHex({ h: 0, s: 0, l: 100 })).toBe('#ffffff');
    expect(toHex({ h: 0, s: 100, l: 50 })).toBe('#ff0000');
    expect(toRgb({ h: 120, s: 100, l: 25 })).toEqual([0, 128, 0]);
  });

  it.each(PRESETS)('$name keeps text readable', (preset) => {
    const p = derive(preset);
    expect(contrast(rgbOf(p.ink), rgbOf(p.bg))).toBeGreaterThan(7);
    expect(contrast(rgbOf(p.ink), rgbOf(p.raised))).toBeGreaterThan(6);
    expect(contrast(rgbOf(p.muted), rgbOf(p.bg))).toBeGreaterThan(3);
    expect(contrast(rgbOf(p.onAccent), rgbOf(p.accent))).toBeGreaterThan(3);
  });

  it('picks light text on a dark ground and dark text on a light one', () => {
    expect(derive({ ground: { h: 24, s: 26, l: 20 }, accent: { h: 176, s: 36, l: 40 } }).dark).toBe(true);
    expect(derive({ ground: { h: 42, s: 38, l: 87 }, accent: { h: 12, s: 46, l: 46 } }).dark).toBe(false);
  });

  it('recognizes a preset and falls back on bad stored values', () => {
    expect(presetOf(DEFAULT_THEME)?.key).toBe('teal-coffee');
    expect(presetOf({ ...DEFAULT_THEME, accent: { h: 1, s: 2, l: 3 } })).toBeUndefined();
    expect(readTheme(undefined)).toEqual(DEFAULT_THEME);
    expect(readTheme({ ground: { h: 'x' }, accent: null })).toEqual(DEFAULT_THEME);
    expect(readTheme({ ground: { h: 400, s: 10, l: 10 }, accent: { h: 5, s: 5, l: 5 } }).ground.h).toBe(360);
  });
});

describe('colors as text', () => {
  it('reads hex, rgb and hsl', () => {
    expect(parseColor('#ff0000')).toEqual({ h: 0, s: 100, l: 50 });
    expect(parseColor('0f0')).toEqual({ h: 120, s: 100, l: 50 });
    expect(parseColor('rgb(0, 0, 255)')).toEqual({ h: 240, s: 100, l: 50 });
    expect(parseColor('rgba(0 0 255 / 0.5)')).toEqual({ h: 240, s: 100, l: 50 });
    expect(parseColor('hsla(176, 36%, 40%, 1)')).toEqual({ h: 176, s: 36, l: 40 });
    expect(parseColor('176, 36, 40', 'hsl')).toEqual({ h: 176, s: 36, l: 40 });
    expect(parseColor('255, 255, 255', 'rgb')).toEqual({ h: 0, s: 0, l: 100 });
  });

  it('rejects what is not a color', () => {
    expect(parseColor('teal-ish')).toBeNull();
    expect(parseColor('rgb(300, 0, 0)')).toBeNull();
    expect(parseColor('hsl(10, 140%, 20%)')).toBeNull();
    expect(parseColor('12, 13', 'rgb')).toBeNull();
    expect(parseColor('')).toBeNull();
  });

  it('writes a color in each mode, and reads its own writing back', () => {
    const teal = { h: 176, s: 36, l: 40 };
    expect(formatColor(teal, 'hsl')).toBe('hsl(176, 36%, 40%)');
    expect(formatColor(teal, 'hex')).toBe(toHex(teal));
    expect(parseColor(formatColor(teal, 'hsl'))).toEqual(teal);
    expect(toHex(parseColor(formatColor(teal, 'rgb'))!)).toBe(toHex(teal));
    expect(fromRgb([128, 128, 128])).toEqual({ h: 0, s: 0, l: 50 });
  });
});

describe('initials disc', () => {
  const p = derive(DEFAULT_THEME);
  it('does not depend on the name, only on the id or the chosen color', () => {
    expect(toneFor('abc')).toBe(toneFor('abc'));
    expect(avatarColors(p, null, 'abc')).toEqual(avatarColors(p, null, 'abc'));
    expect(avatarColors(p, 'accent', 'anything').paper).toBe(p.accent);
  });
  it('keeps initials readable on a color of their own', () => {
    expect(avatarColors(p, '#ffffff', 'x').ink).toBe('#261e18');
    expect(avatarColors(p, '#101010', 'x').ink).toBe('#f5f0e8');
    expect(avatarColors(p, '#12', 'x')).toEqual(avatarColors(p, null, 'x'));
  });
});

describe('saved themes', () => {
  const mine = { key: 'a', name: ' Mine ', ground: { h: 10, s: 20, l: 30 }, accent: { h: 200, s: 40, l: 50 } };
  it('keeps good ones and drops the rest', () => {
    expect(readSavedThemes([mine, { ...mine }, { key: 'b', name: '', ground: mine.ground, accent: mine.accent }, { key: 'c', name: 'x', ground: null }, 7])).toEqual([
      { ...mine, name: 'Mine' },
    ]);
    expect(readSavedThemes(undefined)).toEqual([]);
  });
});

describe('line color on the bands', () => {
  it('stands out from the header and tab bar in every preset', () => {
    for (const preset of PRESETS) {
      const p = derive(preset);
      expect(contrast(rgbOf(p.accentInk), rgbOf(p.deep))).toBeGreaterThanOrEqual(3.2);
    }
  });
});

test('selected text stays readable on its highlight in every built-in theme', () => {
  const { PRESETS, derive, contrast, parseColor, toRgb } = require('../theme');
  const rgb = (hex: string) => toRgb(parseColor(hex));
  for (const preset of PRESETS) {
    const p = derive(preset);
    expect(contrast(rgb(p.ink), rgb(p.select))).toBeGreaterThanOrEqual(4.5);
    // And it is not simply the well's own color: there is a highlight to see.
    expect(p.select).not.toBe(p.sunk);
  }
});
