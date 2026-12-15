import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { type ClockState, ringColor } from '../domain/clock';
import { Avatar, useTheme } from './kit';

/**
 * The clock itself: a ring around the person's photo. The ring's arc is the
 * share of the cycle remaining; its color runs green to red, gray when satisfied.
 */
export function ClockRing(props: {
  size: number;
  state: ClockState;
  fraction: number;
  photoUri: string | null;
  firstName: string;
  lastName: string;
  /** Show the undo arrow over the face. */
  offerUndo?: boolean;
}) {
  const t = useTheme();
  const { size, state } = props;
  const stroke = Math.max(5, Math.round(size * 0.075));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  // Overdue keeps a full red ring; otherwise the arc shrinks as time runs out.
  const shown = state === 'overdue' ? 1 : props.fraction;
  const inner = size - stroke * 2 - 6;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={t.track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ringColor(state, props.fraction)}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference * shown} ${circumference}`}
          // Start at twelve o'clock and run clockwise.
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={{ opacity: state === 'satisfied' ? 0.45 : 1 }}>
        <Avatar photoUri={props.photoUri} firstName={props.firstName} lastName={props.lastName} size={inner} />
      </View>
      {state === 'satisfied' && !props.offerUndo ? (
        <View style={{ position: 'absolute' }}>
          <Ionicons name="checkmark-circle" size={inner * 0.5} color="#ffffff" />
        </View>
      ) : null}
      {props.offerUndo ? (
        <View
          style={{
            position: 'absolute',
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            backgroundColor: 'rgba(0,0,0,0.62)',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name="arrow-undo" size={inner * 0.45} color="#ffffff" />
        </View>
      ) : null}
    </View>
  );
}
