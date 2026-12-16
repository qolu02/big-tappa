import { isDayText, isYearText } from '../birthdays';

describe('birthday text', () => {
  it('accepts only days the month has', () => {
    expect(isDayText('31', 10, null)).toBe(true);
    expect(isDayText('34', 10, null)).toBe(false);
    expect(isDayText('31', 11, null)).toBe(false);
    expect(isDayText('29', 2, null)).toBe(true);
    expect(isDayText('29', 2, 2023)).toBe(false);
    expect(isDayText('29', 2, 2024)).toBe(true);
    expect(isDayText('31', null, null)).toBe(true);
    expect(isDayText('32', null, null)).toBe(false);
    expect(isDayText('0', 5, null)).toBe(false);
    expect(isDayText('', 5, null)).toBe(false);
    expect(isDayText('7', 5, null)).toBe(true);
  });
  it('accepts only whole birth years', () => {
    expect(isYearText('1996', 2026)).toBe(true);
    expect(isYearText('2026', 2026)).toBe(true);
    expect(isYearText('2031', 2026)).toBe(false);
    expect(isYearText('1899', 2026)).toBe(false);
    expect(isYearText('20', 2026)).toBe(false);
    expect(isYearText('', 2026)).toBe(false);
  });
});
