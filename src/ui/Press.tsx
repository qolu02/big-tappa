import type { ComponentProps } from 'react';
import { Pressable as Plain } from 'react-native';
import { pop } from './sound';

type Props = ComponentProps<typeof Plain> & {
  /** Set when this press will change nothing (the tab already open, the option already chosen): no pop. */
  quiet?: boolean;
};

/**
 * React Native's Pressable, with the app's pop when it is pressed. Android's own click is turned off, so
 * the Sound switch in Settings is the one thing that decides whether a press is heard.
 */
export function Pressable({ quiet, ...props }: Props) {
  const { onPress } = props;
  return (
    <Plain
      android_disableSound
      {...props}
      onPress={
        onPress
          ? (event) => {
              if (!quiet) pop();
              onPress(event);
            }
          : undefined
      }
    />
  );
}
