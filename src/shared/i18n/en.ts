/**
 * English copy catalog for HABITAT.EXE.
 * Voice: calm, deadpan, quietly warm; lowercase ambient lines; verb-led actions; zero exclamation marks.
 */
export const EN_STRINGS = {
  'app.name': 'HABITAT.EXE',
  'nav.today': 'Today',
  'nav.habits': 'Habits',
  'nav.calendar': 'Calendar',
  'nav.insights': 'Insights',
  'nav.settings': 'Settings',
  'checkin.complete': 'Check',
  'checkin.done': 'Done',
  'checkin.skip': 'Skip',
  'checkin.undo': 'Undo',
  'empty.today.title': 'the corridor is quiet.',
  'empty.today.body': 'add one routine or pick another day on the strip.',
  'empty.today.cta': 'Add habit',
  'error.generic.title': 'Something stalled.',
  'error.generic.body': 'Your local entries are safe. Try refreshing or copying the error log.',
  'onboarding.title': 'Set up your terminal',
  'onboarding.skip': 'Skip setup',
  'sync.synced': 'synced',
  'sync.syncing': 'syncing',
  'sync.offline': 'offline, queued locally',
  'sync.error': 'sync paused',
} as const;

export type TranslationKey = keyof typeof EN_STRINGS;
