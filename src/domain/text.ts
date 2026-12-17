// Small conversions between what people type and what the app stores.

/** 1 → "1st", 22 → "22nd", 13 → "13th". */
export function ordinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/** Minutes after midnight as a time of day: 540 → "9:00 AM". */
export function formatTime(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${hour % 12 === 0 ? 12 : hour % 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/**
 * Read a time of day someone typed, as minutes after midnight. Accepts "9",
 * "9am", "9:30 pm", "930", "21:15", "9.30". Returns null when it is not a time.
 */
export function parseTime(text: string): number | null {
  const m = /^(\d{1,2})(?:[:.\s]?(\d{2}))?\s*(a|p)?\.?m?\.?$/.exec(text.trim().toLowerCase());
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  if (minute > 59) return null;
  if (m[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (m[3] === 'p' ? 12 : 0);
  } else if (hour > 23) {
    return null;
  }
  return hour * 60 + minute;
}

/** Minutes after midnight as a clock reading without its half of the day: 540 → "9:00", 780 → "1:00". */
export function formatClock(minutes: number): string {
  return formatTime(minutes).replace(/ [AP]M$/, '');
}

/**
 * Read a clock time typed beside an AM/PM switch, as minutes after midnight. "9" or "9:30" land in the half
 * of the day the switch shows; "9pm" or "21:15" say which half themselves and win over the switch.
 */
export function parseClock(text: string, pm: boolean): number | null {
  const read = parseTime(text);
  if (read === null) return null;
  const saysHalf = /[ap]/i.test(text) || read >= 13 * 60;
  if (saysHalf) return read;
  const hour = Math.floor(read / 60) % 12;
  return (hour + (pm ? 12 : 0)) * 60 + (read % 60);
}

export type LeadUnit = 'days' | 'weeks' | 'months';
/** Lead times are kept in days. A month before is thirty days before. */
export const LEAD_DAYS: Record<LeadUnit, number> = { days: 1, weeks: 7, months: 30 };

/** A lead time in its largest whole unit: 14 → 2 weeks, 60 → 2 months, 10 → 10 days. */
export function splitLead(days: number): { amount: number; unit: LeadUnit } {
  if (days > 0 && days % 30 === 0) return { amount: days / 30, unit: 'months' };
  if (days > 0 && days % 7 === 0) return { amount: days / 7, unit: 'weeks' };
  return { amount: days, unit: 'days' };
}

/** How long before the day an alert comes: 0 → "On the day", 7 → "1 week before". */
export function leadLabel(days: number): string {
  if (days === 0) return 'On the day';
  const { amount, unit } = splitLead(days);
  return `${amount} ${amount === 1 ? unit.slice(0, -1) : unit} before`;
}

/** The whole number in what someone typed, such as "10" or "10 days", or null when there is none. */
export function parseCount(text: string): number | null {
  const m = /^\s*(\d{1,4})\b/.exec(text);
  return m ? Number(m[1]) : null;
}

/**
 * Whether a name can be written on one line of the given width without being cut short.
 * A guess from the letter count: the medium weight of Archivo runs a little over half its size per letter.
 */
export function fitsOneLine(name: string, size: number, width: number): boolean {
  return name.length * size * 0.58 <= width;
}
