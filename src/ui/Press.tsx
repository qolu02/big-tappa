import type { ComponentProps } from 'react';
import { Pressable as Plain } from 'react-native';
import { pop } from './sound';

/**
 * React Native's Pressable, with the app's pop when it is pressed. Android's own click is turned off, so
 * the Sound switch in Settings is the one thing that decides whether a press is heard.
 */
export function Pressable(props: ComponentProps<typeof Plain>) {
  const { onPress } = props;
  return (
    <Plain
      android_disableSound
      {...props}
      onPress={
        onPress
          ? (event) => {
              pop();
              onPress(event);
            }
          : undefined
      }
    />
  );
}
