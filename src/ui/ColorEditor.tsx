import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { type ColorMode, DIAL_LIMITS, type HSL, PALETTE_COLUMNS, freeCell, fromRgb, parseColor, placeColor, readSavedColors, toHex, toRgb } from '../domain/theme';
import { Pressable } from './Press';
import { Button, Input, Segmented, Slider, Txt, cut, pop, useTheme } from './kit';
import { saveSetting, useSettings } from './useSettings';
import { font } from './theme';

const HUES = [0, 60, 120, 180, 240, 300, 360];
const EMPTY = readSavedColors(undefined);

/** The boxes a color is typed into, by mode: one for hex, and one per value for the others. */
const BOXES: Record<ColorMode, { name: string; max: number }[]> = {
  hex: [{ name: 'hex', max: 0 }],
  rgb: [
    { name: 'R', max: 255 },
    { name: 'G', max: 255 },
    { name: 'B', max: 255 },
  ],
  hsl: [
    { name: 'H', max: 360 },
    { name: 'S', max: 100 },
    { name: 'L', max: 100 },
  ],
};

const write = (c: HSL, mode: ColorMode): string[] =>
  mode === 'hex' ? [toHex(c).slice(1)] : mode === 'rgb' ? toRgb(c).map(String) : [c.h, c.s, c.l].map((n) => String(Math.round(n)));

const goodBox = (text: string, mode: ColorMode, at: number) =>
  mode === 'hex' ? /^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(text) : /^\d{1,3}$/.test(text) && Number(text) <= BOXES[mode][at].max;

/** The color the boxes spell, or null while any of them cannot be read. */
function read(texts: string[], mode: ColorMode): HSL | null {
  if (!texts.every((text, at) => goodBox(text, mode, at))) return null;
  const n = texts.map(Number);
  const c = mode === 'hex' ? parseColor(texts[0], 'hex') : mode === 'rgb' ? fromRgb([n[0], n[1], n[2]]) : { h: n[0], s: n[1], l: n[2] };
  if (!c) return null;
  const within = (v: number, lim: { min: number; max: number }) => Math.max(lim.min, Math.min(lim.max, v));
  return { h: c.h, s: within(c.s, DIAL_LIMITS.s), l: within(c.l, DIAL_LIMITS.l) };
}

/** Chooses how a color is written in its text box. */
export function ColorModePicker(props: { value: ColorMode; onChange: (mode: ColorMode) => void }) {
  return (
    <Segmented<ColorMode>
      value={props.value}
      onChange={props.onChange}
      options={[
        { value: 'hex', label: 'HEX' },
        { value: 'rgb', label: 'RGB' },
        { value: 'hsl', label: 'HSL' },
      ]}
    />
  );
}

/**
 * One color, edited two ways: boxes to type it into (one for hex, one per value for
 * RGB and HSL), and under them three tracks (hue, richness, lightness) to tap or drag.
 * Under those is the palette of saved colors, the same in every editor. One place in it is always chosen,
 * shown by its outline: the button under the palette saves this color there, over whatever it held.
 */
export function ColorEditor(props: {
  color: HSL;
  mode: ColorMode;
  /** While a knob is being dragged. */
  onChange: (color: HSL) => void;
  /** When a choice is finished: a tap, the end of a drag, or a typed color. */
  onDone: (color: HSL) => void;
  name: string;
}) {
  const c = props.color;
  const t = useTheme();
  const db = useSQLiteContext();
  const saved = useSettings()?.savedColors ?? EMPTY;
  // The place tapped, if any; otherwise the first empty one is chosen.
  const [picked, setPicked] = useState<number | null>(null);
  const chosen = picked ?? freeCell(saved);
  const written = write(c, props.mode);
  const [texts, setTexts] = useState(written);
  const [typing, setTyping] = useState(false);
  const key = written.join(',') + props.mode;
  useEffect(() => {
    if (!typing) setTexts(written);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, typing]);
  // Another way of writing the color has its own boxes: start them from the color, not from the old text.
  useEffect(() => {
    setTyping(false);
    setTexts(write(c, props.mode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.mode]);

  // What is typed is taken once every box can be read, without waiting for the box to be left: leaving the
  // screen does not always blur it. Nothing typed is taken away; a bad box is red.
  const type = (at: number, text: string) => {
    const next = texts.map((old, i) => (i === at ? text : old));
    setTexts(next);
    const color = read(next, props.mode);
    if (color) {
      props.onChange(color);
      props.onDone(color);
    }
  };
  const finish = () => {
    const color = read(texts, props.mode);
    if (!color) return;
    setTyping(false);
    props.onDone(color);
  };

  const track = (key: keyof HSL, label: string, min: number, max: number, colors: string[]) => (
    <Slider
      label={`${props.name} ${label}`}
      value={c[key]}
      min={min}
      max={max}
      track={colors}
      onChange={(v) => {
        // The tracks take over from anything left in the boxes, including text that could not be read.
        setTyping(false);
        props.onChange({ ...c, [key]: v });
      }}
      onDone={(v) => props.onDone({ ...c, [key]: v })}
    />
  );
  // A hue track painted at very low saturation would be a gray bar, so it is shown a little richer than chosen.
  const hueSample = { s: Math.max(c.s, 35), l: Math.min(Math.max(c.l, 38), 62) };
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 6 }}>
        {BOXES[props.mode].map((box, at) => {
          const text = texts[at] ?? '';
          return (
            <View key={props.mode + box.name} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {/* Hex needs no letter. The letters are of different widths (an R is wider than an L), so each gets
                  the same room, and the boxes sit in the same place in RGB and in HSL. */}
              {props.mode === 'hex' ? null : (
                <Txt w="semibold" size={13} color={t.muted} style={{ width: 12, textAlign: 'center' }}>
                  {box.name}
                </Txt>
              )}
              <Input
                value={text}
                onFocus={() => setTyping(true)}
                onChangeText={(next) => type(at, props.mode === 'hex' ? next.replace(/[^0-9a-fA-F]/g, '').slice(0, 6) : next.replace(/\D/g, '').slice(0, 3))}
                onBlur={finish}
                onSubmitEditing={finish}
                autoCapitalize="none"
                autoCorrect={false}
                selectTextOnFocus
                keyboardType={props.mode === 'hex' ? 'default' : 'number-pad'}
                maxLength={props.mode === 'hex' ? 6 : 3}
                accessibilityLabel={`${props.name} ${box.name}`}
                style={{ flex: 1, fontFamily: font.mono, fontSize: 15.5, color: goodBox(text, props.mode, at) ? undefined : t.danger }}
              />
            </View>
          );
        })}
      </View>
      {track('h', 'hue', 0, 360, HUES.map((h) => toHex({ h, ...hueSample })))}
      {track('s', 'richness', DIAL_LIMITS.s.min, DIAL_LIMITS.s.max, [toHex({ ...c, s: 0 }), toHex({ ...c, s: 100 })])}
      {track('l', 'lightness', DIAL_LIMITS.l.min, DIAL_LIMITS.l.max, [
        toHex({ ...c, l: DIAL_LIMITS.l.min }),
        toHex({ ...c, l: 50 }),
        toHex({ ...c, l: DIAL_LIMITS.l.max }),
      ])}
      <View style={{ gap: 3, marginTop: 14 }}>
        {[0, 1].map((row) => (
          <View key={row} style={{ flexDirection: 'row', gap: 3 }}>
            {Array.from({ length: PALETTE_COLUMNS }, (_, column) => {
              const at = row * PALETTE_COLUMNS + column;
              const color = saved[at] ?? null;
              const hex = color ? toHex(color) : null;
              const on = at === chosen;
              return (
                // Keyed by what it holds, so a place that is filled or emptied is drawn afresh.
                <Pressable
                  key={`${column}-${hex ?? 'empty'}`}
                  quiet={on}
                  onPress={() => {
                    setPicked(at);
                    if (!color) return;
                    setTyping(false);
                    props.onChange(color);
                    props.onDone(color);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${props.name} saved color ${at + 1}${hex ? ` ${hex}` : ''}`}
                  accessibilityState={{ selected: on }}
                  hitSlop={2}
                  // Every place keeps room for the outline round it, so choosing one changes no size and moves nothing.
                  style={{ flex: 1, aspectRatio: 1, borderRadius: 999, borderWidth: 2, padding: 2, borderColor: on ? t.ink : 'transparent' }}>
                  {/* The chosen color lies flat: a drop shadow inside the outline makes the gap between them look
                      uneven. Keyed by that, so the shadow is never added to a view already on screen. */}
                  <View key={on ? 'flat' : 'raised'} style={[{ flex: 1, borderRadius: 999, backgroundColor: hex ?? t.sunk }, hex ? (on ? null : pop(t)) : cut(t)]} />
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Button
        label="Save color"
        icon="plus"
        onPress={() => {
          const next = placeColor(saved, chosen, c);
          // Move on to the next empty place, so saving twice does not write over the first. When every place
          // is full the choice stays where it is.
          setPicked(next.includes(null) ? null : chosen);
          void saveSetting(db, 'savedColors', next);
        }}
        style={{ marginTop: 14 }}
      />
    </View>
  );
}
