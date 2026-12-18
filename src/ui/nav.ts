import { router } from 'expo-router';

/**
 * Moving between screens from a press. While one screen is sliding in, further presses are ignored
 * (see Press.tsx), so a quick double tap cannot open the same page twice or go back two steps.
 */
const HOLD = 300; // milliseconds: long enough to swallow the second tap of a double tap

let until = 0;

/** True while a screen opened by a press is still arriving. */
export const moving = (): boolean => Date.now() < until;

export function open(href: Parameters<typeof router.push>[0]): void {
  if (moving()) return;
  until = Date.now() + HOLD;
  router.push(href);
}

export function back(): void {
  if (moving()) return;
  until = Date.now() + HOLD;
  router.back();
}
