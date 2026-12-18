import Svg, { Path } from 'react-native-svg';

/**
 * The app's own mark, as a line icon: a ring with part of it used up, clockwise from twelve, like the app
 * icon. Drawn the way Lucide draws (a 24 box, a round-ended line) and taking the same props, so it sits in the
 * icon set beside them. A bare ring reads lighter than Lucide's busier icons at the same line width, so its line
 * is heavier; and the gap is wider than the app icon's tenth, because the round ends close it up.
 */
export function LoopIcon(props: { size?: number | string; color?: string; strokeWidth?: number | string }) {
  return (
    <Svg width={props.size ?? 24} height={props.size ?? 24} viewBox="0 0 24 24" fill="none">
      <Path
        d="M18.47 7.3A8 8 0 1 1 12 4"
        stroke={props.color ?? 'currentColor'}
        strokeWidth={Number(props.strokeWidth ?? 2) * 1.275}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
