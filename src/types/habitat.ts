/**
 * Core domain types for HABITAT.EXE.
 * Dates are always stored as local calendar strings (`YYYY-MM-DD`) so timezone
 * shifts never move historical check-ins onto adjacent days.
 */

export type ThemeVariant = 'teal' | 'terminal' | 'fluorescent' | 'amber' | 'olive';

export function isLcdTheme(theme: ThemeVariant | string): boolean {
  return theme === 'amber' || theme === 'olive';
}

export type LensPreset = 'off' | 'subtle' | 'pov120' | 'extreme';

export type GlitchIntensity = 'off' | 'whisper' | 'light';

export type OpticsTier = 'tier1' | 'tier2' | 'tier3';

export type AvatarGlyph =
  | 'computer'
  | 'sun'
  | 'moon'
  | 'star'
  | 'leaf'
  | 'trophy'
  | 'key'
  | 'terminal'
  | 'book'
  | 'heart';

export interface UserProfile {
  displayName?: string;
  handle?: string;
  identityStatement?: string;
  bio?: string;
  avatarIcon?: AvatarGlyph;
  avatarPhotoDataUrl?: string;
  featuredAchievementIds?: string[];
  seasonGoal?: string;
}

export type LeagueTier =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'sapphire'
  | 'ruby'
  | 'emerald'
  | 'amethyst'
  | 'pearl'
  | 'obsidian'
  | 'diamond';

export interface FriendRecord {
  id: string;
  displayName: string;
  handle: string;
  avatarIcon: AvatarGlyph;
  weeklyXp: number;
  currentStreak: number;
  friendStreakDays: number;
  checkedInToday: boolean;
  lastNudgedDate?: string;
  lastHighFivedDate?: string;
  addedAt: number;
}

export interface FriendQuestState {
  weekKey: string;
  partnerId: string;
  partnerName: string;
  title: string;
  target: number;
  partnerProgress: number;
  claimed: boolean;
}

export interface UserSocialState {
  friends: FriendRecord[];
  leagueTier: LeagueTier;
  highestLeagueTier: LeagueTier;
  leagueWeeksCompleted: number;
  lastEvaluatedWeekKey?: string;
  friendQuest?: FriendQuestState;
  questBonusXp: number;
  nudgesSentCount: number;
  highFivesSentCount: number;
}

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

export type EffortTier = 'mini' | 'normal' | 'elite';

export type SkipReason = 'tired' | 'sick' | 'travel' | 'busy' | 'forgot' | 'rest';

export interface ElasticTiers {
  mini: string;
  normal: string;
  elite: string;
}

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
  pinned?: boolean;
  timeBlock?: 'morning' | 'afternoon' | 'evening' | 'anytime';
  /** Habit stacking cue, e.g. "After I pour morning coffee" */
  cue?: string;
  /** Elastic Habits vertical tiers (Mini / Normal / Elite) */
  elasticTiers?: ElasticTiers;
  trashedAt?: number; // Recycle Bin soft-delete timestamp (30-day retention)
  pausedUntil?: string; // YYYY-MM-DD vacation/pause mode resume date
  pauseReason?: string;
  deletedAt?: number; // soft-delete tombstone ms epoch
  createdAt: number; // ms epoch
  updatedAt: number; // ms epoch
  clientUpdatedAt?: number;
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
  effortTier?: EffortTier;
  skipReason?: SkipReason;
  note?: string;
  mood?: MoodTag;
  deletedAt?: number; // soft-delete tombstone ms epoch
  updatedAt: number; // ms epoch
  clientUpdatedAt?: number;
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
    uiV2?: boolean;
  };
  density?: 'comfortable' | 'compact';
  leftHandedMode?: boolean;
  screensaverEnabled?: boolean;
  showTipOfDay?: boolean;
  defragHeatmap?: boolean;
  hideCompletedToday?: boolean;
  lowEnergyMode?: boolean;
  originIslandEnabled?: boolean;
  originIslandOverlayEnabled?: boolean;
  profile?: UserProfile;
  social?: UserSocialState;
  weekStartsOn: 0 | 1; // 0 = Sun, 1 = Mon
  rolloverHour: number; // 0..12, default 4 (4:00 AM)
  timeFormat: '12h' | '24h';
  onboardingCompleted: boolean;
  fcmTokens?: string[];
  dedupeMigrationVersion?: number;
  updatedAt: number;
  clientUpdatedAt?: number;
}

export type SyncState = 'synced' | 'syncing' | 'offline' | 'error';

export type SyncCollectionName = 'habits' | 'completions' | 'settings' | 'achievements';

export interface SyncCollectionDiag {
  status: 'idle' | 'attached' | 'error' | 'detached';
  fromCache: boolean;
  hasPendingWrites: boolean;
  lastSnapshotAt: number | null;
  lastServerSnapshotAt: number | null;
  localCount: number;
  serverCount: number | null;
  errorMessage: string | null;
}

export interface SyncEventEntry {
  id: string;
  ts: number;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface SyncReportState {
  projectId: string;
  authProvider: string;
  authState: 'initializing' | 'authenticated' | 'preview' | 'signed-out';
  uid: string | null;
  email: string | null;
  appBuildVersion: string;
  swVersion: string;
  swUpdateAvailable: boolean;
  emulatorActive: boolean;
  firstServerHandshakeDone: boolean;
  serverHandshakeStatus: 'pending' | 'synced' | 'offline' | 'timeout' | 'error';
  pendingQueueSize: number;
  inFlightWrites: number;
  collections: Record<SyncCollectionName, SyncCollectionDiag>;
  events: SyncEventEntry[];
}

export interface BalloonToastItem {
  id: string;
  title: string;
  message: string;
  kind?: 'info' | 'success' | 'warning' | 'error';
  actionLabel?: string;
  onAction?: () => void;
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

export interface SocialProfileNode {
  uid: string;
  verified: boolean;
  displayName: string;
  handle: string;
  handleLower: string;
  displayNameLower: string;
  avatarIcon: AvatarGlyph;
  avatarPhotoDataUrl?: string;
  inviteCode: string;
  weeklyXp: number;
  weeklyCheckIns: number;
  currentStreak: number;
  lastCheckInDate?: string;
  leagueTier: LeagueTier;
  weekKey: string;
  updatedAt: number;
}

export interface SocialInviteDoc {
  code: string;
  uid: string;
  displayName: string;
  handle: string;
  avatarIcon: AvatarGlyph;
  createdAt: number;
  updatedAt: number;
}

export type FriendEdgeStatus = 'pending' | 'accepted';

export interface FriendEdgeDoc {
  id: string;
  participants: [string, string];
  requesterUid: string;
  recipientUid: string;
  status: FriendEdgeStatus;
  viaInvite?: boolean;
  inviteCode?: string;
  friendStreakDays: number;
  lastBothCheckedInDate?: string;
  lastActivityByUid?: Record<string, string>;
  createdAt: number;
  acceptedAt?: number;
  updatedAt: number;
}

export type SocialPingKind = 'nudge' | 'high_five';

export interface SocialPingDoc {
  id: string;
  fromUid: string;
  fromDisplayName: string;
  fromHandle: string;
  toUid: string;
  kind: SocialPingKind;
  date: string;
  read: boolean;
  createdAt: number;
}

export interface TwoHopSuggestion {
  profile: SocialProfileNode;
  mutualFriendUids: string[];
  mutualFriendNames: string[];
  mutualCount: number;
}
