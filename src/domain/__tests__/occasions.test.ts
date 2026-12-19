import {
  type Occasion,
  familyChoice,
  orderRows,
  pickedFrom,
  placeOccasions,
  progressOf,
  shownFor,
  tickedOnArrival,
} from '../occasions';

const people = [
  { id: 'mom', groupIds: ['fam'] },
  { id: 'dad', groupIds: ['fam'] },
  { id: 'ben', groupIds: ['school'] },
  { id: 'kai', groupIds: [] },
  { id: 'lin', groupIds: ['fam', 'work'] },
];
const ids = (list: { id: string }[]) => list.map((p) => p.id);

describe('who the picker shows', () => {
  it('is everyone when no group is chosen', () => {
    expect(ids(shownFor(people, []))).toEqual(['mom', 'dad', 'ben', 'kai', 'lin']);
  });
  it('is the people in any chosen group, in their own order, each once', () => {
    expect(ids(shownFor(people, ['fam']))).toEqual(['mom', 'dad', 'lin']);
    expect(ids(shownFor(people, ['work', 'school', 'fam']))).toEqual(['mom', 'dad', 'ben', 'lin']);
  });
});

describe('who goes on the list', () => {
  it('starts as everyone in the group chosen to begin with', () => {
    expect(tickedOnArrival(shownFor(people, ['fam']), ['fam'])).toEqual(['mom', 'dad', 'lin']);
  });
  it('starts as nobody when no group is chosen to begin with, though everyone is shown', () => {
    expect(tickedOnArrival(shownFor(people, []), [])).toEqual([]);
  });
  it('is only those ticked: someone a change of groups brings in starts unticked', () => {
    expect(ids(pickedFrom(shownFor(people, ['fam', 'school']), ['mom', 'dad', 'lin']))).toEqual(['mom', 'dad', 'lin']);
    expect(ids(pickedFrom(shownFor(people, []), ['mom', 'ben']))).toEqual(['mom', 'ben']);
  });
  it('leaves out someone ticked who is no longer shown', () => {
    expect(ids(pickedFrom(shownFor(people, ['school']), ['mom', 'ben']))).toEqual(['ben']);
  });
});

describe('the group chosen to begin with', () => {
  it('is the one named Family, however it is written', () => {
    expect(familyChoice([{ id: 'a', name: 'Work' }, { id: 'b', name: ' family ' }])).toEqual(['b']);
  });
  it('is none when there is no such group', () => {
    expect(familyChoice([{ id: 'a', name: 'Work' }])).toEqual([]);
  });
});

const occasion = (id: string, holiday: [string, string] | null, done: (number | null)[] = [null], createdAt = 0): Occasion => ({
  id,
  holidayName: holiday?.[0] ?? null,
  holidayDay: holiday?.[1] ?? null,
  startedDay: '2026-12-18',
  createdAt,
  people: done.map((doneAt, n) => ({ personId: `p${n}`, doneAt })),
});

describe('progress', () => {
  it('counts who is ticked', () => {
    expect(progressOf(occasion('a', null, [1, null, 5]))).toEqual({ done: 2, total: 3, label: '2 of 3', finished: false });
    expect(progressOf(occasion('a', null, [1, 2])).finished).toBe(true);
  });
});

describe('the order of the rows', () => {
  it('keeps those still to do as they were, then those ticked, latest first', () => {
    const rows = [
      { id: 'a', doneAt: 10 },
      { id: 'b', doneAt: null },
      { id: 'c', doneAt: 30 },
      { id: 'd', doneAt: null },
    ];
    expect(ids(orderRows(rows))).toEqual(['b', 'd', 'c', 'a']);
  });
});

describe('where occasions sit in the upcoming list', () => {
  const entries = [
    { key: 'b1' },
    { key: 'h1', holiday: { name: 'Hanukkah', day: '2026-12-04' } },
    { key: 'h2', holiday: { name: 'Christmas Day', day: '2026-12-25' } },
    { key: 'h3', holiday: { name: "New Year's Day", day: '2027-01-01' } },
  ];
  it('puts a holiday\'s occasion on that holiday\'s row', () => {
    const xmas = occasion('x', ['Christmas Day', '2026-12-25']);
    const placed = placeOccasions(entries, [xmas], 12);
    expect(placed.rows.map((r) => [r.entry.key, r.occasion?.id ?? null])).toEqual([['b1', null], ['h1', null], ['h2', 'x'], ['h3', null]]);
    expect(placed.pinned).toEqual([]);
    expect(placed.loose).toEqual([]);
  });
  it('matches the date as well as the name', () => {
    const last = occasion('x', ['Christmas Day', '2025-12-25']);
    const placed = placeOccasions(entries, [last], 12);
    expect(placed.rows.every((r) => r.occasion === null)).toBe(true);
    expect(placed.pinned).toEqual([last]);
  });
  it('keeps at the top an occasion whose holiday has no row: passed, hidden, or cut off by the limit', () => {
    const gone = occasion('g', ['Thanksgiving Day', '2026-11-26']);
    const cut = occasion('c', ["New Year's Day", '2027-01-01']);
    const placed = placeOccasions(entries, [cut, gone], 3);
    expect(placed.rows.map((r) => r.entry.key)).toEqual(['b1', 'h1', 'h2']);
    expect(ids(placed.pinned)).toEqual(['g', 'c']);
  });
  it('lists the ones started without a holiday apart, in the order started', () => {
    const second = occasion('s', null, [null], 20);
    const first = occasion('f', null, [null], 10);
    expect(ids(placeOccasions(entries, [second, first], 12).loose)).toEqual(['f', 's']);
  });
});
