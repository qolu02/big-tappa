import Svg, { G, Path } from 'react-native-svg';

/**
 * A single capital A, for "first name only": the A out of Lucide's "Aa" icon, moved to the middle of the box,
 * so the two sit side by side as one letter and two. Takes the same props as a Lucide icon.
 */
export function LetterIcon(props: { size?: number | string; color?: string; strokeWidth?: number | string }) {
  return (
    <Svg width={props.size ?? 24} height={props.size ?? 24} viewBox="0 0 24 24" fill="none">
      <G stroke={props.color ?? 'currentColor'} strokeWidth={props.strokeWidth ?? 2} strokeLinecap="round" strokeLinejoin="round" transform="translate(5.5 0.5)">
        <Path d="m2 16 4.039-9.69a.5.5 0 0 1 .923 0L11 16" />
        <Path d="M3.304 13h6.392" />
      </G>
    </Svg>
  );
}
