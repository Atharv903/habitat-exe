export type TimeMood = 'dawn' | 'noon' | 'dusk' | 'night' | 'empty';

export function getTimeMood(date: Date = new Date()): TimeMood {
  const h = date.getHours();
  if (h >= 2 && h < 5) return 'empty'; // 2:00 AM - 4:59 AM sickly fluorescent
  if (h >= 5 && h < 9) return 'dawn';
  if (h >= 9 && h < 17) return 'noon';
  if (h >= 17 && h < 21) return 'dusk';
  return 'night';
}

export function getAmbientPhrase(
  date: Date = new Date(),
  seedOffset = 0,
  timeFormat: '12h' | '24h' = '12h'
): string {
  const mood = getTimeMood(date);
  const timeStr = date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: timeFormat === '12h',
  });

  const lateNightLines = [
    `It's ${timeStr}. The hallway is empty. Your habits are still here.`,
    'Fluorescent fixture #4 is humming. Nobody else is online.',
    'The building is closed until morning. Keep checking in.',
    'Hallway 1 of 1. You have been here before.',
  ];

  const generalLines = [
    'Nobody else is online.',
    'You have been here before.',
    'Hallway 1 of 1.',
    'Floor 2: quiet carpet, steady progress.',
    'Terminal ready. Waiting for your next entry.',
  ];

  const pool =
    mood === 'empty' || mood === 'night'
      ? [...lateNightLines, ...generalLines]
      : generalLines;

  const idx = Math.abs(date.getMinutes() + seedOffset) % pool.length;
  return pool[idx];
}
