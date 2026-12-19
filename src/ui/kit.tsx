import { type ReactNode, memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Keyboard,
  Modal,
  PanResponder,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  type TextProps,
  View,
  KeyboardAvoidingView,
  type TextStyle,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { Pressable } from './Press';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { type Palette, avatarColors } from '../domain/theme';
import { type IconName, icons, readIcon } from './icons';
import { font, useTheme } from './theme';

export { useTheme } from './theme';
export type { IconName } from './icons';

/**
 * Corner sizes: plainly rounded, well short of a pill. Only the clocks, switches,
 * and the photos and initials of people are fully round.
 */
export const radius = { small: 10, medium: 14, large: 18 } as const;

// ---------- paper effects ----------

/** Paper laid on top of the surface below: a hard edge for its thickness, a soft shadow, a lit top. */
export const pop = (t: Palette, lift: 'low' | 'high' = 'low'): ViewStyle => ({
  boxShadow: [
    { offsetX: 0, offsetY: 1, blurRadius: 0, spreadDistance: 0, color: t.edge },
    { offsetX: 0, offsetY: lift === 'high' ? 5 : 2, blurRadius: lift === 'high' ? 9 : 4, spreadDistance: 0, color: t.shadow },
    { offsetX: 0, offsetY: 1, blurRadius: 0, spreadDistance: 0, color: t.glint, inset: true },
    // Soft light falling on the top of the sheet, fading out toward the middle.
    { offsetX: 0, offsetY: 12, blurRadius: 16, spreadDistance: -8, color: t.lit, inset: true },
  ],
});

/** A shape cut out of the surface: shadow falls inside from the top edge. */
export const cut = (t: Palette): ViewStyle => ({
  boxShadow: [
    { offsetX: 0, offsetY: 2, blurRadius: 4, spreadDistance: 0, color: t.shadow, inset: true },
    { offsetX: 0, offsetY: 1, blurRadius: 0, spreadDistance: 0, color: t.edge, inset: true },
    { offsetX: 0, offsetY: -1, blurRadius: 0, spreadDistance: 0, color: t.glint, inset: true },
  ],
});

const GRAIN = require('../../assets/textures/grain.png');

/** Fine paper grain over whatever is behind it, laid lightly over the whole app. Never takes touches. */
export function Grain(props: { opacity?: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: props.opacity ?? 1 }]}>
      <Image source={GRAIN} resizeMode="repeat" style={{ flex: 1, width: undefined, height: undefined }} />
    </View>
  );
}

const DOT_GAP = 19;
const DOT_MAX = 7.5;

/**
 * A printed decoration: a field of large halftone dots that are biggest in one
 * corner and shrink away from it along the band, like a screen-printed poster. `corner` says
 * which corner the big dots sit in.
 */
export const Halftone = memo(function Halftone(props: {
  width: number;
  height: number;
  color: string;
  corner: 'topRight' | 'bottomLeft';
}) {
  const { width, height } = props;
  const ox = props.corner === 'topRight' ? width : 0;
  const oy = props.corner === 'topRight' ? 0 : height;
  const dots: { x: number; y: number; r: number }[] = [];
  for (let row = 0; row * DOT_GAP <= height + DOT_GAP; row++) {
    for (let col = 0; col * DOT_GAP <= width + DOT_GAP; col++) {
      // Every other row is shifted half a step, as on a print screen.
      const x = col * DOT_GAP + (row % 2 ? DOT_GAP / 2 : 0);
      const y = row * DOT_GAP;
      // The field is stretched sideways: it runs most of the way along the band and fades out.
      const r = DOT_MAX * (1 - Math.hypot((x - ox) / width, (y - oy) / (height * 1.9)));
      if (r > 0.7) dots.push({ x, y, r });
    }
  }
  return (
    <Svg width={width} height={height} pointerEvents="none">
      {dots.map((d, i) => (
        <Circle key={i} cx={d.x} cy={d.y} r={d.r} fill={props.color} />
      ))}
    </Svg>
  );
});

// ---------- text and icons ----------

type Weight = keyof typeof font;

export function Txt(props: TextProps & { w?: Weight; size?: number; color?: string }) {
  const t = useTheme();
  const { w = 'regular', size = 15, color, style, ...rest } = props;
  // The text face carries a lot of air above and below its letters; a set line height keeps stacked lines close.
  const tight = w === 'regular' || w === 'italic' || w === 'hint' ? { lineHeight: Math.round(size * 1.22), includeFontPadding: false } : null;
  return <Text {...rest} style={[{ fontFamily: font[w], fontSize: size, color: color ?? t.ink }, tight, style]} />;
}

export function Icon(props: { name: IconName; size?: number; color?: string; stroke?: number }) {
  const t = useTheme();
  const Glyph = icons[props.name];
  return <Glyph size={props.size ?? 20} color={props.color ?? t.ink} strokeWidth={props.stroke ?? 2.2} />;
}

// ---------- screen furniture ----------

export function Screen(props: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ flex: 1, backgroundColor: t.bg }}>{props.children}</View>;
}

/**
 * The band across the top of every screen. It is the same dark strip of paper
 * as the tab bar at the bottom, with the screen's title and its actions.
 */
export function Header(props: { title: string; onBack?: () => void; right?: ReactNode }) {
  const t = useTheme();
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        { backgroundColor: t.deep, paddingTop: insets.top, zIndex: 2 },
        { boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 6, spreadDistance: 0, color: t.shadow }] },
      ]}>
      <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: 0, opacity: 0.19 }}>
        <Halftone width={Math.round(screen.width * 0.86)} height={insets.top + 58} color={t.accentInk} corner="topRight" />
      </View>
      <View style={{ height: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 }}>
        {props.onBack ? <IconButton icon="back" onPress={props.onBack} label="Back" /> : null}
        {/* The underline hangs below the title without taking room, so the title's own middle lines up with the buttons. */}
        <View style={{ flex: 1, marginLeft: props.onBack ? 0 : 2, justifyContent: 'center' }}>
          <Txt w="bold" size={22} numberOfLines={1}>
            {props.title}
          </Txt>
          <View style={{ position: 'absolute', left: 0, bottom: -8, width: 26, height: 4, borderRadius: 2, backgroundColor: t.accent }} />
        </View>
        {props.right}
      </View>
    </View>
  );
}

/** A bar pinned to the bottom of a screen, for the one action that finishes it. */
export function BottomBar(props: { children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // With the keyboard up, the bar sits on the keyboard and needs no room for the phone's own bottom edge.
  const [keyboardUp, setKeyboardUp] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardUp(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return (
    <View
      style={[
        { backgroundColor: t.deep, padding: 12, paddingBottom: 12 + (keyboardUp ? 0 : insets.bottom), flexDirection: 'row', gap: 10 },
        { boxShadow: [{ offsetX: 0, offsetY: -2, blurRadius: 6, spreadDistance: 0, color: t.shadow }] },
      ]}>
      {props.children}
    </View>
  );
}

// ---------- buttons ----------

/**
 * A button that is only an icon. It has no outline of its own: it is just the
 * icon until it is pressed, when it sinks into the paper. The one exception is
 * `accent`, the single main action of a screen, which is a raised accent tile.
 */
export function IconButton(props: {
  icon: IconName;
  onPress: () => void;
  label: string;
  kind?: 'plain' | 'accent' | 'danger';
  size?: number;
  /** Drawn faintly: a placeholder for a choice not made yet. */
  faded?: boolean;
  /** Drawn faintly and does nothing: there is nothing valid to act on yet. */
  disabled?: boolean;
  /** Drawn in the brand color, like the icons beside field names. */
  brand?: boolean;
  /** Makes it a switch: raised accent paper while on, a well while off. */
  on?: boolean;
  /** A switch that cannot be changed just now: a press shakes it, quietly, and does nothing else. */
  locked?: boolean;
}) {
  const t = useTheme();
  const size = props.size ?? 40;
  const accent = props.kind === 'accent' || props.on === true;
  const off = props.on === false;
  const shake = useRef(new Animated.Value(0)).current;
  const refuse = () => {
    shake.setValue(0);
    Animated.sequence(
      [1.5, -1.5, 1, -1, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 45, useNativeDriver: true })),
    ).start();
  };
  return (
    <Animated.View style={{ transform: [{ translateX: shake }] }}>
    <Pressable
      quiet={props.locked}
      onPress={props.locked ? refuse : props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!props.disabled, selected: props.on }}
      accessibilityLabel={props.label}
      hitSlop={8}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: radius.medium, alignItems: 'center', justifyContent: 'center' },
        accent
          ? [{ backgroundColor: t.accent }, pressed ? cut(t) : pop(t), pressed && { transform: [{ translateY: 1 }] }]
          : off
            ? [{ backgroundColor: t.sunk }, cut(t)]
          : // Always carries a shadow list, even an invisible one, so pressing never adds a shadow to a view that had none.
            pressed
            ? [{ backgroundColor: t.sunk }, cut(t)]
            : { boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 0, spreadDistance: 0, color: 'transparent' }] },
      ]}>
      <Icon
        name={props.icon}
        // A switch's icon is drawn smaller, with more of the button round it.
        size={props.on === undefined ? Math.min(26, size * 0.62) : size * 0.5}
        color={accent ? t.onAccent : off ? (props.disabled ? t.off : t.muted) : props.kind === 'danger' ? t.danger : props.faded || props.disabled ? t.off : props.brand ? t.accentInk : t.ink}
        stroke={2.4}
      />
    </Pressable>
    </Animated.View>
  );
}

export function Button(props: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  kind?: 'primary' | 'plain' | 'danger';
  style?: ViewStyle;
}) {
  const t = useTheme();
  const kind = props.kind ?? 'plain';
  const color = kind === 'primary' ? t.onAccent : kind === 'danger' ? t.danger : t.ink;
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: kind === 'primary' ? t.accent : t.raised },
        pressed ? cut(t) : pop(t),
        pressed && { transform: [{ translateY: 1 }] },
        props.style,
      ]}>
      {props.icon ? <Icon name={props.icon} size={18} color={color} /> : null}
      <Txt w="semibold" size={15} color={color}>
        {props.label}
      </Txt>
    </Pressable>
  );
}

/** A small choice. Unselected it is a well in the paper; selected it is a piece of accent paper on top. */
export function Chip(props: { label: string; selected?: boolean; onPress?: () => void; onLongPress?: () => void; icon?: IconName; width?: number; fill?: boolean }) {
  const t = useTheme();
  const color = props.selected ? t.onAccent : t.muted;
  return (
    <Pressable
      onPress={props.onPress}
      onLongPress={props.onLongPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!props.selected }}
      style={[styles.chip, props.width ? { width: props.width, justifyContent: 'center' } : null, props.fill ? { flex: 1, paddingHorizontal: 0, justifyContent: 'center' } : null, props.selected ? [{ backgroundColor: t.accent }, pop(t)] : [{ backgroundColor: t.sunk }, cut(t)]]}>
      {props.icon ? <Icon name={props.icon} size={14} color={color} /> : null}
      <Txt w="medium" size={13} color={color}>
        {props.label}
      </Txt>
    </Pressable>
  );
}

/**
 * The strip of switches and search under a tab's header. Every tab uses this one, so the controls sit at the
 * same height on each and do not jump when the tab changes. It stays put while the list under it scrolls.
 */
export function FilterBar(props: { children: ReactNode }) {
  return <View style={{ height: 58, paddingTop: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>{props.children}</View>;
}
/** The size of a switch in the filter bar. */
export const FILTER = 34;

/** One choice out of a few, shown as a track with the chosen option raised out of it. */
export function Segmented<T extends string>(props: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const t = useTheme();
  return (
    <View style={[{ flexDirection: 'row', backgroundColor: t.sunk, borderRadius: radius.medium, padding: 4, gap: 4 }, cut(t)]}>
      {props.options.map((o) => {
        const on = o.value === props.value;
        return (
          <Pressable
            key={o.value}
            quiet={on}
            onPress={() => props.onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[
              { flex: 1, paddingVertical: 9, paddingHorizontal: 6, borderRadius: radius.small, alignItems: 'center' },
              // Flat: the chosen option is a piece of accent paper lying in the track, with no shadow of its own.
              on && { backgroundColor: t.accent },
            ]}>
            <Txt w={on ? 'semibold' : 'medium'} size={13.5} color={on ? t.onAccent : t.muted} numberOfLines={1}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const SWITCH = { width: 52, height: 30, knob: 22, gap: 4 } as const;

/** An on/off switch: a light knob sliding in a slot. The slot fills with the accent color when it is on. */
export function Toggle(props: { value: boolean; onChange: (value: boolean) => void; label?: string }) {
  const t = useTheme();
  const slide = useRef(new Animated.Value(props.value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(slide, { toValue: props.value ? 1 : 0, duration: 130, useNativeDriver: true }).start();
  }, [props.value, slide]);
  const travel = SWITCH.width - SWITCH.knob - SWITCH.gap * 2;
  return (
    <Pressable
      onPress={() => props.onChange(!props.value)}
      accessibilityRole="switch"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: props.value }}
      hitSlop={8}
      style={[
        { width: SWITCH.width, height: SWITCH.height, borderRadius: SWITCH.height / 2, backgroundColor: props.value ? t.accent : t.slot },
        // A shallow, even inner shadow: a deep one-sided one made the knob look off-center.
        { boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 3, spreadDistance: 0, color: t.shadow, inset: true }] },
      ]}>
      <Animated.View
        style={[
          { position: 'absolute', top: SWITCH.gap, left: SWITCH.gap, width: SWITCH.knob, height: SWITCH.knob },
          // Round and flat: a shadow under the knob made it look off-center in its slot.
          { borderRadius: SWITCH.knob / 2, backgroundColor: t.knob },
          { transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, travel] }) }] },
        ]}
      />
    </Pressable>
  );
}

/**
 * A number with minus and plus buttons on either side. The number itself can
 * be tapped and typed over; `parse` reads what was typed (whole numbers by default).
 */
export function Stepper(props: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  parse?: (text: string) => number | null;
  width?: number;
  label?: string;
}) {
  const t = useTheme();
  const step = props.step ?? 1;
  const set = (v: number) => props.onChange(Math.max(props.min, Math.min(props.max, v)));
  const shown = props.format ? props.format(props.value) : String(props.value);
  // While it is being typed in, the box holds the raw text; otherwise it shows the value.
  const [typing, setTyping] = useState<string | null>(null);
  // A button press starts from the stored value, and drops any half-typed text so it cannot undo the press later.
  const press = (v: number) => {
    setTyping(null);
    set(v);
  };
  const finish = () => {
    if (typing === null) return;
    const read = props.parse ? props.parse(typing) : /^\s*\d+\s*$/.test(typing) ? Number(typing) : null;
    if (read !== null && read !== props.value) set(read);
    setTyping(null);
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <IconButton icon="minus" label="Less" size={36} onPress={() => press(props.value - step)} />
      <TextInput
        value={typing ?? shown}
        onFocus={() => setTyping(props.format && !props.parse ? String(props.value) : shown)}
        onChangeText={setTyping}
        onBlur={finish}
        onSubmitEditing={finish}
        selectTextOnFocus
        keyboardType={props.parse ? 'default' : 'number-pad'}
        accessibilityLabel={props.label}
        selectionColor={t.select}
        cursorColor={t.accentInk}
        style={[
          { minWidth: props.width ?? 48, height: 38, borderRadius: radius.small, paddingHorizontal: 8, paddingVertical: 0 },
          { backgroundColor: t.sunk, color: t.ink, fontFamily: font.semibold, fontSize: 16, textAlign: 'center' },
          cut(t),
        ]}
      />
      <IconButton icon="plus" label="More" size={36} onPress={() => press(props.value + step)} />
    </View>
  );
}

/**
 * A dial: a strip of colored paper in a groove, pinned by a round paper
 * fastener as the marker. Tap anywhere on the strip, or drag the fastener. `track` is the colors to paint
 * the strip with, left to right.
 */
export function Slider(props: {
  value: number;
  min: number;
  max: number;
  /** Leave out for a plain groove showing the page behind it. */
  track?: string[];
  onChange: (value: number) => void;
  onDone: (value: number) => void;
  label: string;
  /** No press sound on a tap: for a dial that makes its own. */
  quiet?: boolean;
}) {
  const t = useTheme();
  const KNOB = props.track ? 28 : 22;
  const STRIP = props.track ? 18 : 8;
  const [width, setWidth] = useState(0);
  const latest = useRef(props);
  latest.current = props;
  const widthRef = useRef(0);
  widthRef.current = width;
  const startX = useRef(0);
  const last = useRef(props.value);

  const at = (x: number) => {
    const p = latest.current;
    const span = Math.max(1, widthRef.current - KNOB);
    const share = Math.max(0, Math.min(1, (x - KNOB / 2) / span));
    last.current = Math.round(p.min + share * (p.max - p.min));
    return last.current;
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        // Only a sideways drag is claimed, so scrolling the page past a dial changes nothing. A tap is handled below.
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e, g) => {
          startX.current = e.nativeEvent.locationX - g.dx;
          latest.current.onChange(at(e.nativeEvent.locationX));
        },
        onPanResponderMove: (_e, g) => latest.current.onChange(at(startX.current + g.dx)),
        onPanResponderRelease: () => latest.current.onDone(last.current),
        onPanResponderTerminate: () => latest.current.onDone(last.current),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const share = Math.max(0, Math.min(1, (props.value - props.min) / (props.max - props.min)));
  return (
    <View {...responder.panHandlers} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Pressable
        quiet={props.quiet}
        onPress={(e) => props.onDone(at(e.nativeEvent.locationX))}
        accessibilityRole="adjustable"
        accessibilityLabel={props.label}
        accessibilityValue={{ min: props.min, max: props.max, now: props.value }}
        style={{ height: STRIP + 16, justifyContent: 'center' }}>
        {/* A strip of colored paper lying in a groove. The gradient is clipped by a rounded parent; rounding
            the gradient itself is unreliable on Android. */}
        <View pointerEvents="none" style={{ height: STRIP, borderRadius: STRIP / 2, overflow: 'hidden', backgroundColor: t.bg }}>
          {props.track ? <View style={{ flex: 1, experimental_backgroundImage: `linear-gradient(90deg, ${props.track.join(', ')})` }} /> : null}
          <View style={[StyleSheet.absoluteFill, { borderRadius: STRIP / 2 }, cut(t)]} />
        </View>
        {/* The marker is a paper fastener: a round head pinned through the strip, with a dot of accent at its center. */}
        <View
          pointerEvents="none"
          style={[
            { position: 'absolute', width: KNOB, height: KNOB, borderRadius: KNOB / 2, left: share * Math.max(0, width - KNOB) },
            { backgroundColor: t.knob, borderWidth: 1.5, borderColor: t.edge, alignItems: 'center', justifyContent: 'center' },
          ]}>
          <View style={{ width: KNOB * 0.36, height: KNOB * 0.36, borderRadius: KNOB, backgroundColor: t.accent }} />
        </View>
      </Pressable>
    </View>
  );
}

// ---------- form pieces ----------

/** A quiet caption. Use one only where a control cannot explain itself. */
export function Label(props: { children: ReactNode; first?: boolean }) {
  const t = useTheme();
  return (
    <Txt w="semibold" size={13} color={t.muted} style={{ marginBottom: 7, marginTop: props.first ? 0 : 16 }}>
      {props.children}
    </Txt>
  );
}

export function Note(props: { children: ReactNode }) {
  const t = useTheme();
  return (
    <Txt size={13} color={t.muted} style={{ lineHeight: 19, marginTop: 8 }}>
      {props.children}
    </Txt>
  );
}

/** A text box: a well cut into the paper. Its hint, shown while it is empty, is smaller and slanted. */
export function Input(props: TextInputProps) {
  const t = useTheme();
  const empty = !props.value;
  // The well is a plain view, because Android does not draw an inset shadow on a text box itself (and draws
  // it as a drop shadow on a multi-line one). The caller's style places the well; only type settings (face, size, color) reach the text.
  const { fontFamily, fontSize, color, textAlign, ...box } = (StyleSheet.flatten(props.style) ?? {}) as TextStyle;
  return (
    <View style={[{ borderRadius: radius.small, backgroundColor: t.sunk, minHeight: 46, justifyContent: 'center' }, cut(t), box as ViewStyle]}>
      <TextInput
        placeholderTextColor={t.hint}
        selectionColor={t.select}
        cursorColor={t.accentInk}
        {...props}
        style={[
          styles.input,
          { color: color ?? t.ink, fontFamily: fontFamily ?? (empty ? font.hint : font.regular) },
          fontSize ? { fontSize } : empty ? { fontSize: 14 } : null,
          textAlign ? { textAlign } : null,
        ]}
      />
    </View>
  );
}

/** A sheet of paper lying on the ground, holding related things. */
export function Card(props: { children: ReactNode; style?: ViewStyle; pad?: number }) {
  const t = useTheme();
  return (
    <View style={[{ borderRadius: radius.large, padding: props.pad ?? 14, backgroundColor: t.raised }, pop(t), props.style]}>
      {props.children}
    </View>
  );
}

export function Section(props: { title?: string; children: ReactNode; pad?: number }) {
  return (
    <View style={{ marginTop: props.title ? 20 : 14 }}>
      {props.title ? (
        <Txt w="bold" size={16} style={{ marginBottom: 9, marginLeft: 2 }}>
          {props.title}
        </Txt>
      ) : null}
      <Card pad={props.pad}>{props.children}</Card>
    </View>
  );
}

/** A thin line between rows inside a card. */
export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.faint, marginVertical: 10 }} />;
}

/** A line inside a card: words on the left, a control on the right. */
export function Line(props: { title: string; icon?: IconName; children?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 38 }}>
      {props.icon ? <Icon name={props.icon} size={18} color={t.accentInk} /> : null}
      <Txt w="medium" size={15.5} style={{ flex: 1 }}>
        {props.title}
      </Txt>
      {props.children}
    </View>
  );
}

/** The mark of a one-of-many choice: a round well, filled when it is the one chosen. */
export function Radio(props: { on: boolean }) {
  const t = useTheme();
  return (
    <View style={[{ width: 24, height: 24, borderRadius: 12, backgroundColor: t.sunk, alignItems: 'center', justifyContent: 'center' }, cut(t)]}>
      {props.on ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: t.accent }} /> : null}
    </View>
  );
}

/** A row that opens something: an icon on an accent tile, a title, and a chevron. */
export function NavRow(props: { icon: IconName; title: string; detail?: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: radius.large, padding: 12, backgroundColor: t.raised },
        pressed ? cut(t) : pop(t),
        pressed && { transform: [{ translateY: 1 }] },
      ]}>
      <View
        style={[
          { width: 40, height: 40, borderRadius: radius.medium, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent },
          pop(t),
        ]}>
        <Icon name={props.icon} size={21} color={t.onAccent} />
      </View>
      <Txt w="semibold" size={16} style={{ flex: 1 }}>
        {props.title}
      </Txt>
      {props.detail ? (
        <Txt size={13.5} color={t.muted} numberOfLines={1} style={{ maxWidth: '45%' }}>
          {props.detail}
        </Txt>
      ) : null}
      <Icon name="forward" size={20} color={t.muted} />
    </Pressable>
  );
}

// ---------- people ----------

/**
 * A person's photo as a circle, or their initials on a disc of paper when there
 * is no photo. The disc's color is the one chosen for the person (`color`), or,
 * for someone who has none, a theme tone picked from their id (`seed`). It never
 * depends on their name, so it holds still while the name is typed.
 */
export function Avatar(props: {
  photoUri: string | null;
  firstName: string;
  lastName: string;
  size: number;
  color: string | null;
  seed: string;
  /** An icon from the picker, shown instead of initials. */
  icon?: string | null;
  /** Light it gently from above, all within the disc: no shadow under it. For discs lying on a card; not inside a clock ring. */
  shaded?: boolean;
}) {
  const t = useTheme();
  const { size } = props;
  const glyph = readIcon(props.icon);
  if (props.photoUri) {
    return <Image source={{ uri: props.photoUri }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  const initials = `${props.firstName.trim().charAt(0)}${props.lastName.trim().charAt(0)}`.toUpperCase();
  const { paper, ink } = avatarColors(t, props.color, props.seed);
  return (
    <View
      // Remounted when shading changes: a shadow added to a view already on screen is drawn square on Android.
      key={props.shaded ? 'shaded' : 'flat'}
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: paper, alignItems: 'center', justifyContent: 'center' },
        props.shaded && {
          boxShadow: [
            { offsetX: 0, offsetY: 1, blurRadius: 0, spreadDistance: 0, color: t.glint, inset: true },
            { offsetX: 0, offsetY: size * 0.3, blurRadius: size * 0.4, spreadDistance: -size * 0.18, color: t.lit, inset: true },
          ],
        },
      ]}>
      {glyph ? (
        <Icon name={glyph} size={size * 0.5} color={ink} />
      ) : initials ? (
        <Txt w="bold" size={size * 0.36} color={ink}>
          {initials}
        </Txt>
      ) : (
        <Icon name="person" size={size * 0.46} color={ink} />
      )}
    </View>
  );
}

// ---------- empty states and sheets ----------

/** What a list shows when it has nothing in it: a small paper collage, a line, and the way out. */
export function Empty(props: { icon: IconName; title: string; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 34, paddingTop: 56, gap: 8 }}>
      <View style={{ width: 150, height: 112, marginBottom: 12 }}>
        <View
          style={[
            { position: 'absolute', left: 4, top: 14, width: 118, height: 86, borderRadius: radius.large, transform: [{ rotate: '-5deg' }] },
            { padding: 16, gap: 9, justifyContent: 'flex-end', backgroundColor: t.raised },
            pop(t),
          ]}>
          <View style={{ width: 58, height: 6, borderRadius: 3, backgroundColor: t.faint }} />
          <View style={{ width: 82, height: 6, borderRadius: 3, backgroundColor: t.faint }} />
        </View>
        <View
          style={[
            { position: 'absolute', right: 0, top: 0, width: 72, height: 72, borderRadius: 36 },
            { alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent },
            pop(t, 'high'),
          ]}>
          <Icon name={props.icon} size={32} color={t.onAccent} />
        </View>
      </View>
      <Txt w="bold" size={18} style={{ textAlign: 'center' }}>
        {props.title}
      </Txt>
      {/* One width for the button on every empty screen, whatever its label. */}
      {props.action ? <View style={{ marginTop: 10, width: 190 }}>{props.action}</View> : null}
    </View>
  );
}

/** A sheet of paper that slides up from the bottom over the screen. */
export function Sheet(props: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={props.visible} animationType="slide" transparent statusBarTranslucent navigationBarTranslucent onRequestClose={props.onClose}>
      {/* Lifts the sheet above the keyboard, so a box being typed into stays in view. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={props.onClose} accessibilityLabel="Close" />
      <View
        style={{
          backgroundColor: t.bg,
          maxHeight: '78%',
          borderTopLeftRadius: radius.large + 3,
          borderTopRightRadius: radius.large + 3,
          marginTop: -(radius.large + 3),
          padding: 16,
          paddingBottom: 16 + insets.bottom,
          overflow: 'hidden',
        }}>
        <Grain />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
          <Txt w="bold" size={19} style={{ flex: 1 }}>
            {props.title}
          </Txt>
          <IconButton icon="close" label="Close" size={36} onPress={props.onClose} />
        </View>
        {props.children}
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A small piece of paper in the middle of the screen, over everything. A press outside it, or going back, closes it. */
export function Popup(props: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const t = useTheme();
  return (
    <Modal visible={props.visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={props.onClose}>
      <Pressable onPress={props.onClose} accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 28 }}>
        {/* A press on the paper itself must not count as a press outside it. */}
        <Pressable
          quiet
          onPress={() => {}}
          style={[{ maxHeight: '70%', borderRadius: radius.large, backgroundColor: t.raised, padding: 16, overflow: 'hidden' }, pop(t, 'high')]}>
          <Grain />
          {props.children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radius.medium,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.small,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // A set height for one line, so the box does not change size between its smaller hint and typed text.
  input: { borderRadius: radius.small, paddingHorizontal: 18, paddingVertical: 10, fontSize: 16, minHeight: 46, textAlignVertical: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
});
