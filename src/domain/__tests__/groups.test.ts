import { GROUP_COLOR_MODES, groupColorOf, readGroupColorMode } from '../groups';

const groups = [
  { id: 'c', name: 'College', color: null },
  { id: 'f', name: 'Family', color: '#aa0000' },
  { id: 'w', name: 'Work', color: '#0000aa' },
];

describe('the color a group gives a loop', () => {
  it('is the first colored group the person is in, in the order the groups are listed', () => {
    expect(groupColorOf(['w', 'f'], groups, [])).toBe('#aa0000');
    expect(groupColorOf(['c', 'w'], groups, [])).toBe('#0000aa');
  });
  it('is none for someone in no colored group', () => {
    expect(groupColorOf(['c'], groups, [])).toBeNull();
    expect(groupColorOf([], groups, [])).toBeNull();
    expect(groupColorOf(['gone'], groups, [])).toBeNull();
  });
  it('comes from the groups being shown, when only some are', () => {
    expect(groupColorOf(['w', 'f'], groups, ['w'])).toBe('#0000aa');
    expect(groupColorOf(['f'], groups, ['w'])).toBeNull();
  });
});

describe('how group colors are shown', () => {
  it('reads a stored choice, and anything else as off', () => {
    for (const mode of GROUP_COLOR_MODES) expect(readGroupColorMode(mode)).toBe(mode);
    expect(readGroupColorMode('loud')).toBe('off');
    expect(readGroupColorMode(undefined)).toBe('off');
  });
});
