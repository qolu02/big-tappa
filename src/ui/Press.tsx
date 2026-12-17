import type { ComponentProps } from 'react';
import { Pressable as Plain } from 'react-native';
import { moving } from './nav';
import { pop } from './sound';

type Props = ComponentProps<typeof Plain> & {
  /** Set when this press will change nothing (the tab already open, the option already chosen): no sound. */
  quiet?: boolean;
};

/**
 * React Native's Pressable, with the app's sound when it is pressed. Android's own click is turned off, so
 * Settings > Sound is the one thing that decides whether a press is heard.
 * A press that lands while a screen is still sliding in does nothing and makes no sound.
 */
export function Pressable({ quiet, ...props }: Props) {
  const { onPress, onLongPress } = props;
  return (
    <Plain
      android_disableSound
      {...props}
      onPress={
        onPress
          ? (event) => {
              if (moving()) return;
              if (!quiet) pop();
              onPress(event);
            }
          : undefined
      }
      onLongPress={
        onLongPress
          ? (event) => {
              if (!moving()) onLongPress(event);
            }
          : undefined
      }
    />
  );
}
