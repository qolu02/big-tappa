import type { Day } from './days';

/**
 * An occasion: a list of people to reach once, ticked off one by one. It may belong to one holiday on one
 * date. The app sends nothing; this only keeps track of how far along the owner is.
 */
export interface OccasionPerson {
  personId: string;
  /** When they were ticked off, in ms; null while still to do. */
  doneAt: number | null;
}

export interface Occasion {
  id: string;
  /** The holiday it was started from, and that holiday's start day; both null when it was started on its own. */
  holidayName: string | null;
  holidayDay: Day | null;
  /** The day it was started. */
  startedDay: Day;
  createdAt: number;
  people: OccasionPerson[];
}

/** The people the picker shows: those in any chosen group, or everyone when none is chosen. */
export function shownFor<T extends { groupIds: string[] }>(people: T[], chosen: string[]): T[] {
  if (chosen.length === 0) return people;
  return people.filter((p) => p.groupIds.some((id) => chosen.includes(id)));
}

/**
 * Who is ticked when the picker opens: everyone in the group chosen to begin with. With no such group everyone
 * is shown and nobody is ticked.
 */
export function tickedOnArrival<T extends { id: string }>(shown: T[], chosen: string[]): string[] {
  return chosen.length > 0 ? shown.map((p) => p.id) : [];
}

/** Who goes on the list: those shown who are ticked. Someone a change of groups brings in is not, until pressed. */
export function pickedFrom<T extends { id: string }>(shown: T[], ticked: string[]): T[] {
  return shown.filter((p) => ticked.includes(p.id));
}

/** The groups chosen when the picker opens: the one named Family, if there is one. */
export function familyChoice(groups: { id: string; name: string }[]): string[] {
  const family = groups.find((g) => g.name.trim().toLowerCase() === 'family');
  return family ? [family.id] : [];
}

export function progressOf(occasion: Pick<Occasion, 'people'>): { done: number; total: number; label: string; finished: boolean } {
  const total = occasion.people.length;
  const done = occasion.people.filter((p) => p.doneAt !== null).length;
  return { done, total, label: `${done} of ${total}`, finished: total > 0 && done === total };
}

/** The rows of an occasion: those still to do in the order given, then those ticked, latest first. */
export function orderRows<T extends { doneAt: number | null }>(rows: T[]): T[] {
  const todo = rows.filter((r) => r.doneAt === null);
  const done = rows.filter((r) => r.doneAt !== null).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
  return [...todo, ...done];
}

/**
 * Where occasions sit in the Calendar's upcoming list. `entries` are the birthdays and holidays in order,
 * before the list is cut to `limit`. A holiday's occasion rides on that holiday's row. One whose holiday has
 * no row (it has passed, holidays are hidden, or the limit cut it off) is `pinned` to the top, earliest
 * holiday first, so it can always be reached. The ones started without a holiday are `loose`, in the order
 * started.
 */
export function placeOccasions<E extends { holiday?: { name: string; day: Day } }>(
  entries: E[],
  occasions: Occasion[],
  limit: number,
): { pinned: Occasion[]; rows: { entry: E; occasion: Occasion | null }[]; loose: Occasion[] } {
  const ofHoliday = occasions.filter((o) => o.holidayName !== null && o.holidayDay !== null);
  const rows = entries.slice(0, limit).map((entry) => ({
    entry,
    occasion: (entry.holiday && ofHoliday.find((o) => o.holidayName === entry.holiday?.name && o.holidayDay === entry.holiday?.day)) || null,
  }));
  const placed = new Set(rows.map((r) => r.occasion?.id));
  const byDay = (a: Occasion, b: Occasion) => ((a.holidayDay ?? '') < (b.holidayDay ?? '') ? -1 : (a.holidayDay ?? '') > (b.holidayDay ?? '') ? 1 : 0);
  return {
    pinned: ofHoliday.filter((o) => !placed.has(o.id)).sort(byDay),
    rows,
    loose: occasions.filter((o) => o.holidayName === null || o.holidayDay === null).sort((a, b) => a.createdAt - b.createdAt),
  };
}
