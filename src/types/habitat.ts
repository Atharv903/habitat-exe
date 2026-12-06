/**
 * Core domain types for HABITAT.EXE.
 * Dates are always stored as local calendar strings (`YYYY-MM-DD`) so timezone
 * shifts never move historical check-ins onto adjacent days.
 */

export type ThemeVariant = 'teal' | 'terminal' | 'fluorescent' | 'amber';

export type LensPreset = 'off' | 'subtle' | 'pov120' | 'extreme';

export type GlitchIntensity = 'off' | 'whisper' | 'light';

export type OpticsTier = 'tier1' | 'tier2' | 'tier3';

export interface InboxMessage {
  id: string;
  sender: string;
  subject: string;
  body: string;
  kind: 'reminder' | 'achievement' | 'weekly_review' | 'system';
  createdAt: number;
  read: boolean;
}

export type HabitType = 'boolean' | 'count' | 'timer' | 'checklist';

export type FrequencyKind =
  | 'daily'
  | 'weekdays'
  | 'x_per_week'
  | 'every_n_days'
  | 'monthly';

export interface HabitFrequency {
  kind: FrequencyKind;
  /** 0 (Sun) - 6 (Sat) for `weekdays` */
  weekdays?: number[];
  /** Target completions per week for `x_per_week` */
  targetPerWeek?: number;
  /** Repeat every N days from startDate for `every_n_days` */
  intervalDays?: number;
  /** 1-31 days of month for `monthly` */
  monthDays?: number[];
}

export interface ChecklistItem {
  id: string;
  label: string;
}

export type PixelIconName =
  | 'sun'
  | 'moon'
  | 'water'
  | 'book'
  | 'heart'
  | 'terminal'
  | 'clock'
  | 'walk'
  | 'leaf'
  | 'pill'
  | 'coffee'
  | 'ban'
  | 'star'
  | 'floppy'
  | 'key'
  | 'door'
  | 'trophy';

export interface Habit {
  id: string;
  name: string;
  icon: PixelIconName;
  color: string;
  category: string;
  description: string;
  type: HabitType;
  /** True for "quit" habits where we track days avoided */
  isQuit: boolean;
  /** Numeric goal (1 for boolean, e.g. 8 for count, seconds for timer, item count for checklist) */
  target: number;
  unit: string;
  checklistItems?: ChecklistItem[];
  frequency: HabitFrequency;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  reminderTimes: string[]; // HH:mm
  graceDaysPerWeek: number;
  sortOrder: number;
  archived: boolean;
  createdAt: number; // ms epoch
  updatedAt: number; // ms epoch
}

export type CompletionStatus = 'completed' | 'partial' | 'skipped' | 'missed';

export type MoodTag = 'calm' | 'focused' | 'tired' | 'anxious' | 'good';

export interface Completion {
  /** Document ID format: `${habitId}_${date}` */
  id: string;
  habitId: string;
  date: string; // YYYY-MM-DD (rollover-adjusted local day)
  status: CompletionStatus;
  value: number;
  checkedItemIds?: string[];
  note?: string;
  mood?: MoodTag;
  updatedAt: number; // ms epoch
}

export interface UserSettings {
  theme: ThemeVariant;
  soundEnabled: boolean;
  masterVolume: number; // 0..1 (default 0.6)
  uiVolume: number; // 0..1
  feedbackVolume: number; // 0..1
  ambienceVolume: number; // 0..1
  ambienceEnabled: boolean; // off by default
  hapticsEnabled: boolean;
  reduceAudioIntensity: boolean;
  crtEnabled: boolean;
  reduceMotion: boolean;
  // Optics, Glitch & Liminal v2 settings + feature flags
  lensPreset: LensPreset;
  lensStrength: number; // 0..100
  glitchIntensity: GlitchIntensity; // default 'whisper'
  grainEnabled: boolean;
  bloomEnabled: boolean;
  hotspotEnabled: boolean;
  idleDimmingEnabled: boolean;
  atmosphereIntensity: number; // 0..100
  performanceModeAuto: boolean;
  cleanMode: boolean; // one-tap disable lens, glitches, grain, dimming
  featureFlags: {
    amberLcd: boolean;
    opticsEngine: boolean;
    glitchEngine: boolean;
    liminalV2: boolean;
  };
  weekStartsOn: 0 | 1; // 0 = Sun, 1 = Mon
  rolloverHour: number; // 0..12, default 4 (4:00 AM)
  timeFormat: '12h' | '24h';
  onboardingCompleted: boolean;
  fcmTokens?: string[];
  updatedAt: number;
}

export type SyncState = 'synced' | 'syncing' | 'offline' | 'error';

export interface BalloonToastItem {
  id: string;
  title: string;
  message: string;
  kind?: 'info' | 'success' | 'warning' | 'error';
  createdAt: number;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  icon: PixelIconName;
  requirementText: string;
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: number;
  habitId?: string;
}
