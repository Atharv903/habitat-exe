export type TimeMood = 'dawn' | 'noon' | 'dusk' | 'night' | 'empty';

export function getTimeMood(date: Date = new Date()): TimeMood {
  const h = date.getHours();
  if (h >= 2 && h < 5) return 'empty';
  if (h >= 5 && h < 9) return 'dawn';
  if (h >= 9 && h < 17) return 'noon';
  if (h >= 17 && h < 21) return 'dusk';
  return 'night';
}

const DAWN_LINES = [
  'pale light under the door.',
  'the sprinklers just turned off.',
  'early shift. nobody at the desk.',
  'cold carpet. fresh day.',
  'the vending machine is still humming.',
  'fog on the second-floor glass.',
  'the parking deck is mostly empty.',
  'janitor cart at the end of the hall.',
  'first elevator check.',
  'daylight barely reaches corridor b.',
  'quiet before the lobby opens.',
  'the clock synced ten minutes ago.',
];

const NOON_LINES = [
  'fluorescent fixture 4 is humming.',
  '0 others online.',
  'you have been here before.',
  'hallway 1 of 1.',
  'the waiting room magazines are from 2002.',
  'someone left the light on.',
  'signal: 4 bars. nobody called.',
  'the escalator is stopped.',
  'carpet pattern repeats every four tiles.',
  'office 204 is unlocked.',
  'air conditioning steady at 68.',
  'no new messages.',
  'the fountain is turned off.',
  'stairwell b smells like rain.',
  'ceiling tile 12 is slightly ajar.',
];

const DUSK_LINES = [
  'amber light across the empty cubicles.',
  'everyone clocked out at five.',
  'the atrium shadows are getting long.',
  'shuttle bus already left.',
  'the glass doors reflect only the hall.',
  'sodium lamps warming up outside.',
  'evening maintenance window.',
  'the mailroom is locked for the night.',
  'signal: 2 bars. fading light.',
  'almost dark in parking level p2.',
  'the skylight turned slate grey.',
  'last train sound in the distance.',
];

const NIGHT_LINES = [
  'the mall closed hours ago.',
  'exit sign hums above the double doors.',
  '0 others online.',
  'the security desk is empty.',
  'fluorescent ballast steady.',
  'a pool of light on blue-grey carpet.',
  'no footstep echo in wing c.',
  'the pool room tiles look damp.',
  'elevator stays on floor 1.',
  'no new messages.',
  'locked glass storefront. lights still on.',
  'quiet night shift.',
];

const LATE_3AM_LINES = [
  'the hallway is empty. your habits are still here.',
  'fluorescent fixture 4 is the only one awake.',
  'parking level p2. all spaces open.',
  'nobody else is online.',
  'the building is empty until dawn.',
  'you have been here before.',
  'exit sign flickers once, then holds.',
  'empty classroom. chairs stacked.',
  'water in the indoor pool is completely flat.',
  'the night janitor already finished this floor.',
  '3 am terminal still warm.',
  'hallway 1 of 1. keep going.',
];

export interface AmbientContext {
  allDone?: boolean;
  empty?: boolean;
  offline?: boolean;
  seedOffset?: number;
  timeFormat?: '12h' | '24h';
}

/**
 * Selects a single deadpan lowercase ambient line based on local time,
 * special-clock triggers (03:33, 11:11, 00:00), and app state.
 */
export function getAmbientPhrase(
  date: Date = new Date(),
  ctx: AmbientContext = {}
): string {
  const h = date.getHours();
  const m = date.getMinutes();

  // Special-time triggers
  if (h === 3 && m === 33) {
    return "it's 3:33 am. the hallway is completely still.";
  }
  if ((h === 11 || h === 23) && m === 11) {
    return '11:11. all fluorescent fixtures aligned.';
  }
  if (h === 0 && m === 0) {
    return '00:00. the building rolled over to another floor.';
  }

  if (ctx.offline) {
    return 'signal: 0 bars. local cache is holding.';
  }
  if (ctx.allDone) {
    return 'all tasks cleared. the lights can stay on a little longer.';
  }
  if (ctx.empty) {
    return 'the room is empty. add your first routine.';
  }

  const mood = getTimeMood(date);
  const timeStr = date
    .toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      hour12: (ctx.timeFormat ?? '12h') === '12h',
    })
    .toLowerCase();

  if (mood === 'empty' && (m + (ctx.seedOffset ?? 0)) % 4 === 0) {
    return `it's ${timeStr}. the hallway is empty.`;
  }

  const pool =
    mood === 'empty'
      ? LATE_3AM_LINES
      : mood === 'dawn'
        ? DAWN_LINES
        : mood === 'dusk'
          ? DUSK_LINES
          : mood === 'night'
            ? NIGHT_LINES
            : NOON_LINES;

  const idx = Math.abs(h * 7 + m + (ctx.seedOffset ?? 0)) % pool.length;
  return pool[idx];
}

export const TOTAL_AMBIENT_LINE_COUNT =
  DAWN_LINES.length +
  NOON_LINES.length +
  DUSK_LINES.length +
  NIGHT_LINES.length +
  LATE_3AM_LINES.length +
  6;
