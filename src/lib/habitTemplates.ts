import type { HabitFrequency, HabitType, PixelIconName } from '../types/habitat';

export interface HabitTemplate {
  id: string;
  name: string;
  icon: PixelIconName;
  category: string;
  type: HabitType;
  target: number;
  unit: string;
  isQuit?: boolean;
  frequency: HabitFrequency;
  timeBlock: 'morning' | 'afternoon' | 'evening' | 'anytime';
  reminderTimes: string[];
}

export const HABIT_TEMPLATES: HabitTemplate[] = [
  { id: 'tpl_water', name: 'Hydrate', icon: 'water', category: 'Health', type: 'count', target: 8, unit: 'glasses', frequency: { kind: 'daily' }, timeBlock: 'anytime', reminderTimes: ['10:00', '15:00'] },
  { id: 'tpl_sleep', name: 'Sleep by 11pm', icon: 'moon', category: 'Rest', type: 'boolean', target: 1, unit: 'night', frequency: { kind: 'daily' }, timeBlock: 'evening', reminderTimes: ['22:30'] },
  { id: 'tpl_read', name: 'Read 20 Pages', icon: 'book', category: 'Mind', type: 'count', target: 20, unit: 'pages', frequency: { kind: 'daily' }, timeBlock: 'evening', reminderTimes: ['21:00'] },
  { id: 'tpl_workout', name: 'Workout', icon: 'heart', category: 'Fitness', type: 'timer', target: 1800, unit: 'min', frequency: { kind: 'weekdays', weekdays: [1, 3, 5] }, timeBlock: 'morning', reminderTimes: ['07:00'] },
  { id: 'tpl_meditate', name: 'Meditate', icon: 'leaf', category: 'Mind', type: 'timer', target: 600, unit: 'min', frequency: { kind: 'daily' }, timeBlock: 'morning', reminderTimes: ['07:30'] },
  { id: 'tpl_stretch', name: 'Stretch', icon: 'walk', category: 'Fitness', type: 'timer', target: 600, unit: 'min', frequency: { kind: 'daily' }, timeBlock: 'morning', reminderTimes: ['08:00'] },
  { id: 'tpl_journal', name: 'Journal', icon: 'floppy', category: 'Mind', type: 'boolean', target: 1, unit: 'entry', frequency: { kind: 'daily' }, timeBlock: 'evening', reminderTimes: ['21:30'] },
  { id: 'tpl_nosugar', name: 'No Sugar', icon: 'ban', category: 'Health', type: 'boolean', target: 1, unit: 'day', isQuit: true, frequency: { kind: 'daily' }, timeBlock: 'anytime', reminderTimes: [] },
  { id: 'tpl_walk', name: 'Daily Walk', icon: 'walk', category: 'Fitness', type: 'count', target: 8000, unit: 'steps', frequency: { kind: 'daily' }, timeBlock: 'afternoon', reminderTimes: ['17:30'] },
  { id: 'tpl_vitamins', name: 'Take Vitamins', icon: 'pill', category: 'Health', type: 'boolean', target: 1, unit: 'dose', frequency: { kind: 'daily' }, timeBlock: 'morning', reminderTimes: ['08:30'] },
  { id: 'tpl_deepwork', name: 'Deep Work', icon: 'clock', category: 'Work', type: 'timer', target: 2700, unit: 'min', frequency: { kind: 'weekdays', weekdays: [1, 2, 3, 4, 5] }, timeBlock: 'morning', reminderTimes: ['09:30'] },
  { id: 'tpl_sunlight', name: 'Morning Sunlight', icon: 'sun', category: 'Health', type: 'timer', target: 600, unit: 'min', frequency: { kind: 'daily' }, timeBlock: 'morning', reminderTimes: ['07:45'] },
  { id: 'tpl_caffeine', name: 'No Coffee After 2pm', icon: 'coffee', category: 'Rest', type: 'boolean', target: 1, unit: 'day', isQuit: true, frequency: { kind: 'daily' }, timeBlock: 'afternoon', reminderTimes: ['14:00'] },
  { id: 'tpl_study', name: 'Study Session', icon: 'terminal', category: 'Work', type: 'timer', target: 1800, unit: 'min', frequency: { kind: 'daily' }, timeBlock: 'afternoon', reminderTimes: ['16:00'] },
  { id: 'tpl_budget', name: 'Check Budget', icon: 'key', category: 'Life', type: 'boolean', target: 1, unit: 'check', frequency: { kind: 'x_per_week', targetPerWeek: 2 }, timeBlock: 'evening', reminderTimes: [] },
  { id: 'tpl_tidy', name: 'Tidy Desk', icon: 'door', category: 'Life', type: 'boolean', target: 1, unit: 'reset', frequency: { kind: 'daily' }, timeBlock: 'evening', reminderTimes: ['19:00'] },
  { id: 'tpl_screenfree', name: 'Screen-Free Hour', icon: 'moon', category: 'Rest', type: 'timer', target: 3600, unit: 'min', frequency: { kind: 'daily' }, timeBlock: 'evening', reminderTimes: ['21:30'] },
  { id: 'tpl_protein', name: 'Hit Protein Goal', icon: 'star', category: 'Health', type: 'boolean', target: 1, unit: 'day', frequency: { kind: 'daily' }, timeBlock: 'afternoon', reminderTimes: [] },
  { id: 'tpl_floss', name: 'Floss', icon: 'star', category: 'Health', type: 'boolean', target: 1, unit: 'session', frequency: { kind: 'daily' }, timeBlock: 'evening', reminderTimes: ['22:00'] },
  { id: 'tpl_call', name: 'Call Family', icon: 'heart', category: 'Life', type: 'boolean', target: 1, unit: 'call', frequency: { kind: 'x_per_week', targetPerWeek: 2 }, timeBlock: 'evening', reminderTimes: [] },
];
