import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { type ClockState, OVERDUE_GLOW, ringColor } from '../domain/clock';
import { Avatar, Icon, cut, useTheme } from './kit';
import { HOLD_MS } from './useCheckTap';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * The clock itself: a ring around the person's photo. The ring is a groove cut
 * into the paper; a strip of colored paper lies in it for the share of the
 * cycle remaining. The strip runs green to red, and is a neutral gray once the
 * clock is satisfied. Its ends are cut straight.
 */
export function ClockRing(props: {
  size: number;
  state: ClockState;
  fraction: number;
  photoUri: string | null;
  firstName: string;
  lastName: string;
  /** The person's chosen initials color and their id; see Avatar. */
  color: string | null;
  seed: string;
  icon?: string | null;
  /** A restart is being held: the face offers undo and the ring runs down as a gray timer. */
  hold?: boolean;
}) {
  const t = useTheme();
  const { size, state } = props;
  // The strip runs right up to the face: no gap is left between them. Its width is a fixed share of the
  // ring, so a ring looks the same at every size: in the grid and on the person page.
  const stroke = Math.max(5, Math.round(size * 0.155));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  // Overdue and satisfied keep a full ring; otherwise the strip shortens as time runs out.
  const shown = state === 'counting' ? props.fraction : 1;
  const inner = size - stroke * 2;
  // Where the strip starts, as a share of the way round from three o'clock (where a circle's outline begins).
  const start = (0.75 + (1 - shown)) % 1;
  // The hold timer: 0 when the hold begins, 1 when it has run out.
  const run = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!props.hold) return;
    run.setValue(0);
    const timer = Animated.timing(run, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false });
    timer.start();
    return () => timer.stop();
  }, [props.hold, run]);
  const color = state === 'satisfied' ? t.quiet : ringColor(state, props.fraction);

  const dash = `${circumference * shown} ${circumference * (1 - shown)}`;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {/* An overdue ring glows. Drawn only then, so the shadow is there from the view's first frame. */}
      {state === 'overdue' && !props.hold ? (
        <View
          style={{
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: size / 2,
            boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: Math.max(8, size * 0.16), spreadDistance: Math.max(1, size * 0.015), color: OVERDUE_GLOW }],
          }}
        />
      ) : null}
      <View
        style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: t.sunk }, cut(t)]}
      />
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          {/* Light from above: the top of the strip is a little brighter and the bottom a little darker. Kept faint. */}
          <LinearGradient id="lit" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity={0.07} />
            <Stop offset="0.5" stopColor="#fff" stopOpacity={0} />
            <Stop offset="0.5" stopColor="#000" stopOpacity={0} />
            <Stop offset="1" stopColor="#000" stopOpacity={0.1} />
          </LinearGradient>
        </Defs>
        {/* The strip is used up clockwise from twelve o'clock, the way a clock hand travels: what is left runs
            from the hand's position round to twelve. The face is flat; the strip is lit, so that a full ring,
            with none of the groove showing, still has depth. */}
        {props.hold ? (
          // Starts at twelve and is used up clockwise, like the strip, as the hold runs out.
          <AnimatedCircle cx={size / 2} cy={size / 2} r={radius} stroke={t.quiet} strokeWidth={stroke} strokeLinecap="butt" fill="none" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={run.interpolate({ inputRange: [0, 1], outputRange: [0, -circumference] })} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ) : (
          <Circle cx={size / 2} cy={size / 2} r={radius} stroke={color} strokeWidth={stroke} strokeLinecap="butt" fill="none" strokeDasharray={dash} strokeDashoffset={-circumference * start} />
        )}
        {props.hold ? null : (
          <>
            <Circle cx={size / 2} cy={size / 2} r={radius} stroke="url(#lit)" strokeWidth={stroke} strokeLinecap="butt" fill="none" strokeDasharray={dash} strokeDashoffset={-circumference * start} />
          </>
        )}
        {/* A thin line round the outside of the groove. */}
        <Circle cx={size / 2} cy={size / 2} r={size / 2 - 0.5} stroke={t.edge} strokeWidth={1} fill="none" />
      </Svg>
      {/* No shadow under the face. */}
      <View style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: t.raised }}>
        <View style={{ opacity: state === 'satisfied' ? 0.45 : 1 }}>
          <Avatar photoUri={props.photoUri} firstName={props.firstName} lastName={props.lastName} size={inner} color={props.color} seed={props.seed} icon={props.icon} />
        </View>
      </View>
      {state === 'satisfied' && !props.hold ? (
        // Done: the person stays recognisable, a little faded, and a tick sits on the corner like a badge.
        <View style={{ position: 'absolute', right: -size * 0.02, bottom: -size * 0.02, width: size * 0.38, height: size * 0.38, borderRadius: size * 0.19, backgroundColor: t.accent, borderWidth: Math.max(1.5, size * 0.03), borderColor: t.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={size * 0.22} color={t.onAccent} stroke={3.2} />
        </View>
      ) : null}
      {props.hold ? (
        <View style={{ position: 'absolute', width: inner, height: inner, borderRadius: inner / 2, backgroundColor: t.muted, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="undo" size={inner * 0.5} color={t.raisedHi} stroke={2.6} />
        </View>
      ) : null}
    </View>
  );
}
