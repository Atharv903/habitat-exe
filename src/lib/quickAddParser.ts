import type { HabitFrequency, HabitType } from '../types/habitat';

export interface ParsedQuickAdd {
  name: string;
  type: HabitType;
  target: number;
  unit: string;
  frequency: HabitFrequency;
  reminderTimes: string[];
  isQuit: boolean;
  timeBlock: 'morning' | 'afternoon' | 'evening' | 'anytime';
}

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function capitalize(s: string): string {
  const trimmed = s.trim().replace(/\s+/g, ' ');
  if (!trimmed) return 'New Habit';
  return trimmed[0].toUpperCase() + trimmed.slice(1);
}

function parseTimeTo24(input: string): { time: string; raw: string } | null {
  const m = input.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (m) {
    let h = Number(m[1]);
    const min = Number(m[2] ?? '0');
    const ap = m[3].toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      return { time: `${pad2(h)}:${pad2(min)}`, raw: m[0] };
    }
  }
  const m24 = input.match(/\bat\s+(\d{1,2}):(\d{2})\b/i);
  if (m24) {
    const h = Number(m24[1]);
    const min = Number(m24[2]);
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      return { time: `${pad2(h)}:${pad2(min)}`, raw: m24[0] };
    }
  }
  return null;
}

function inferTimeBlock(reminderTimes: string[], text: string): ParsedQuickAdd['timeBlock'] {
  if (/\b(morning|breakfast|wake|sunrise)\b/i.test(text)) return 'morning';
  if (/\b(afternoon|lunch|midday)\b/i.test(text)) return 'afternoon';
  if (/\b(evening|night|bed|sleep|dinner)\b/i.test(text)) return 'evening';
  if (reminderTimes.length > 0) {
    const hour = Number(reminderTimes[0].split(':')[0]);
    if (hour < 12) return 'morning';
    if (hour < 17) return 'afternoon';
    return 'evening';
  }
  return 'anytime';
}

/**
 * Local zero-network natural-language habit quick-add parser.
 * Examples:
 * - "read 20 pages every day"
 * - "run 5km mon wed fri 7am"
 * - "water 8 glasses"
 * - "meditate 15 min daily 6:30am"
 * - "stretch 3x a week"
 * - "no sugar daily"
 */
export function parseQuickAdd(rawInput: string): ParsedQuickAdd {
  let working = rawInput.trim();
  const original = working;

  const isQuit = /^\s*(no|quit|avoid|stop|skip)\s+/i.test(working);

  // 1. Reminder time
  const reminderTimes: string[] = [];
  const timeMatch = parseTimeTo24(working);
  if (timeMatch) {
    reminderTimes.push(timeMatch.time);
    working = working.replace(timeMatch.raw, ' ');
  }

  // 2. Frequency
  let frequency: HabitFrequency = { kind: 'daily' };
  const xPerWeek = working.match(/\b(\d+)\s*(?:x|times?)\s*(?:a|per)?\s*week\b/i);
  const everyNDays = working.match(/\bevery\s+(\d+)\s*days?\b/i);
  const weekdayTokens = Array.from(
    working.matchAll(/\b(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/gi)
  );

  if (xPerWeek) {
    frequency = { kind: 'x_per_week', targetPerWeek: Math.max(1, Math.min(7, Number(xPerWeek[1]))) };
    working = working.replace(xPerWeek[0], ' ');
  } else if (everyNDays) {
    frequency = { kind: 'every_n_days', intervalDays: Math.max(1, Number(everyNDays[1])) };
    working = working.replace(everyNDays[0], ' ');
  } else if (/\bweekdays?\b/i.test(working)) {
    frequency = { kind: 'weekdays', weekdays: [1, 2, 3, 4, 5] };
    working = working.replace(/\b(?:on\s+)?weekdays?\b/i, ' ');
  } else if (/\bweekends?\b/i.test(working)) {
    frequency = { kind: 'weekdays', weekdays: [0, 6] };
    working = working.replace(/\b(?:on\s+)?weekends?\b/i, ' ');
  } else if (weekdayTokens.length > 0) {
    const days = Array.from(
      new Set(weekdayTokens.map((m) => WEEKDAY_MAP[m[1].toLowerCase()]).filter((n) => n !== undefined))
    ).sort((a, b) => a - b);
    if (days.length > 0) {
      frequency = { kind: 'weekdays', weekdays: days };
      working = working.replace(
        /\b(?:on\s+)?(?:sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/gi,
        ' '
      );
    }
  } else if (/\b(every\s*day|everyday|daily)\b/i.test(working)) {
    frequency = { kind: 'daily' };
    working = working.replace(/\b(every\s*day|everyday|daily)\b/gi, ' ');
  }

  // 3. Target & Type (timer vs count vs boolean)
  let type: HabitType = 'boolean';
  let target = 1;
  let unit = 'session';

  const timerMatch = working.match(/\b(\d+)\s*(min|mins|minute|minutes|sec|secs|seconds|hr|hrs|hour|hours)\b/i);
  const countMatch = working.match(/\b(\d+(?:\.\d+)?)\s*(pages?|glasses?|cups?|km|miles?|mi|reps?|steps?|liters?|l|ml|oz|sets?|chapters?)\b/i);

  if (timerMatch) {
    const n = Number(timerMatch[1]);
    const u = timerMatch[2].toLowerCase();
    type = 'timer';
    if (u.startsWith('h')) {
      target = n * 3600;
      unit = 'hr';
    } else if (u.startsWith('s')) {
      target = n;
      unit = 'sec';
    } else {
      target = n * 60;
      unit = 'min';
    }
  } else if (countMatch) {
    type = 'count';
    target = Math.max(1, Math.round(Number(countMatch[1])));
    unit = countMatch[2].toLowerCase();
  }

  const name = capitalize(working.replace(/\b(?:on|at|for)\s*$/i, '').replace(/\s+/g, ' '));
  const timeBlock = inferTimeBlock(reminderTimes, original);

  return {
    name,
    type,
    target,
    unit,
    frequency,
    reminderTimes,
    isQuit,
    timeBlock,
  };
}
