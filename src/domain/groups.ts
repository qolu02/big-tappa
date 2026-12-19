/** How the Loops grid shows a person's group color: not at all, as a small badge on the ring, or as the color of the face. */
export const GROUP_COLOR_MODES = ['off', 'badge', 'face'] as const;
export type GroupColorMode = (typeof GROUP_COLOR_MODES)[number];

/** A stored choice, or off when it is missing or is not one. */
export const readGroupColorMode = (stored: unknown): GroupColorMode =>
  GROUP_COLOR_MODES.includes(stored as GroupColorMode) ? (stored as GroupColorMode) : 'off';

/**
 * The color a person's loop takes from their groups, or null. Someone in several colored groups takes the
 * first, in the order the groups are listed. `shown` is the groups the grid is narrowed to; when there are
 * any, the color comes from one of those.
 */
export function groupColorOf(groupIds: string[], groups: { id: string; color: string | null }[], shown: string[]): string | null {
  for (const g of groups) {
    if (g.color && groupIds.includes(g.id) && (shown.length === 0 || shown.includes(g.id))) return g.color;
  }
  return null;
}
