import { z } from 'zod';
import type { Completion, Habit, UserSettings } from '../../types/habitat';

export const PixelIconSchema = z.enum([
  'sun',
  'moon',
  'water',
  'book',
  'heart',
  'terminal',
  'clock',
  'walk',
  'leaf',
  'pill',
  'coffee',
  'ban',
  'star',
  'floppy',
  'key',
  'door',
  'trophy',
]);

export const HabitFrequencySchema = z.object({
  kind: z.enum(['daily', 'weekdays', 'x_per_week', 'every_n_days', 'monthly']),
  weekdays: z.array(z.number().int().min(0).max(6)).optional(),
  targetPerWeek: z.number().int().min(1).max(7).optional(),
  intervalDays: z.number().int().min(1).max(365).optional(),
  monthDays: z.array(z.number().int().min(1).max(31)).optional(),
});

export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
});

export const ElasticTiersSchema = z.object({
  mini: z.string(),
  normal: z.string(),
  elite: z.string(),
});

export const EffortTierSchema = z.enum(['mini', 'normal', 'elite']);

export const SkipReasonSchema = z.enum([
  'tired',
  'sick',
  'travel',
  'busy',
  'forgot',
  'rest',
]);

export const DateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date');

export const HabitSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Habit name is required'),
  icon: PixelIconSchema.default('star'),
  color: z.string().default('#1084d0'),
  category: z.string().default('General'),
  description: z.string().default(''),
  type: z.enum(['boolean', 'count', 'timer', 'checklist']).default('boolean'),
  isQuit: z.boolean().default(false),
  target: z.number().min(0).default(1),
  unit: z.string().default('times'),
  checklistItems: z.array(ChecklistItemSchema).optional(),
  frequency: HabitFrequencySchema.default({ kind: 'daily' }),
  startDate: DateKeySchema,
  endDate: DateKeySchema.optional(),
  reminderTimes: z.array(z.string()).default([]),
  graceDaysPerWeek: z.number().int().min(0).max(7).default(0),
  sortOrder: z.number().int().default(0),
  archived: z.boolean().default(false),
  pinned: z.boolean().optional(),
  timeBlock: z.enum(['morning', 'afternoon', 'evening', 'anytime']).optional(),
  cue: z.string().optional(),
  elasticTiers: ElasticTiersSchema.optional(),
  trashedAt: z.number().optional(),
  pausedUntil: DateKeySchema.optional(),
  pauseReason: z.string().optional(),
  deletedAt: z.number().optional(),
  createdAt: z.number().default(() => Date.now()),
  updatedAt: z.number().default(() => Date.now()),
  clientUpdatedAt: z.number().optional(),
});

export const CompletionSchema = z.object({
  id: z.string().min(1),
  habitId: z.string().min(1),
  date: DateKeySchema,
  status: z.enum(['completed', 'partial', 'skipped', 'missed']),
  value: z.number().min(0).default(0),
  checkedItemIds: z.array(z.string()).optional(),
  effortTier: EffortTierSchema.optional(),
  skipReason: SkipReasonSchema.optional(),
  note: z.string().optional(),
  mood: z.enum(['calm', 'focused', 'tired', 'anxious', 'good']).optional(),
  deletedAt: z.number().optional(),
  updatedAt: z.number().default(() => Date.now()),
  clientUpdatedAt: z.number().optional(),
});

export const AvatarGlyphSchema = z.enum([
  'computer',
  'sun',
  'moon',
  'star',
  'leaf',
  'trophy',
  'key',
  'terminal',
  'book',
  'heart',
]);

export const LeagueTierSchema = z.enum([
  'bronze',
  'silver',
  'gold',
  'sapphire',
  'ruby',
  'emerald',
  'amethyst',
  'pearl',
  'obsidian',
  'diamond',
]);

export const FriendRecordSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().trim().min(1).max(60),
  handle: z.string().trim().min(1).max(32),
  avatarIcon: AvatarGlyphSchema,
  weeklyXp: z.number().int().min(0),
  currentStreak: z.number().int().min(0),
  friendStreakDays: z.number().int().min(0),
  checkedInToday: z.boolean(),
  lastNudgedDate: z.string().optional(),
  lastHighFivedDate: z.string().optional(),
  addedAt: z.number(),
});

export const FriendQuestStateSchema = z.object({
  weekKey: z.string().min(1),
  partnerId: z.string().min(1),
  partnerName: z.string().trim().min(1).max(60),
  title: z.string().trim().min(1).max(120),
  target: z.number().int().min(1),
  partnerProgress: z.number().int().min(0),
  claimed: z.boolean(),
});

export const UserSocialStateSchema = z.object({
  friends: z.array(FriendRecordSchema).max(50),
  leagueTier: LeagueTierSchema,
  highestLeagueTier: LeagueTierSchema,
  leagueWeeksCompleted: z.number().int().min(0),
  lastEvaluatedWeekKey: z.string().optional(),
  friendQuest: FriendQuestStateSchema.optional(),
  questBonusXp: z.number().int().min(0),
  nudgesSentCount: z.number().int().min(0),
  highFivesSentCount: z.number().int().min(0),
});

export const UserProfileSchema = z.object({
  displayName: z.string().trim().max(60).optional(),
  handle: z.string().trim().max(32).optional(),
  identityStatement: z.string().trim().max(160).optional(),
  bio: z.string().trim().max(240).optional(),
  avatarIcon: AvatarGlyphSchema.optional(),
  avatarPhotoDataUrl: z.string().max(80000).optional(),
  featuredAchievementIds: z.array(z.string().min(1)).max(3).optional(),
  seasonGoal: z.string().trim().max(140).optional(),
});

export const UserSettingsSchema = z
  .object({
    theme: z.enum(['teal', 'terminal', 'fluorescent', 'amber', 'olive']),
    soundEnabled: z.boolean(),
    masterVolume: z.number().min(0).max(1),
    uiVolume: z.number().min(0).max(1),
    feedbackVolume: z.number().min(0).max(1),
    ambienceVolume: z.number().min(0).max(1),
    ambienceEnabled: z.boolean(),
    hapticsEnabled: z.boolean(),
    reduceAudioIntensity: z.boolean(),
    crtEnabled: z.boolean(),
    reduceMotion: z.boolean(),
    lensPreset: z.enum(['off', 'subtle', 'pov120', 'extreme']),
    lensStrength: z.number().min(0).max(100),
    glitchIntensity: z.enum(['off', 'whisper', 'light']),
    grainEnabled: z.boolean(),
    bloomEnabled: z.boolean(),
    hotspotEnabled: z.boolean(),
    idleDimmingEnabled: z.boolean(),
    atmosphereIntensity: z.number().min(0).max(100),
    performanceModeAuto: z.boolean(),
    cleanMode: z.boolean(),
    featureFlags: z.object({
      amberLcd: z.boolean(),
      opticsEngine: z.boolean(),
      glitchEngine: z.boolean(),
      liminalV2: z.boolean(),
      uiV2: z.boolean().optional(),
    }),
    density: z.enum(['comfortable', 'compact']).optional(),
    leftHandedMode: z.boolean().optional(),
    screensaverEnabled: z.boolean().optional(),
    showTipOfDay: z.boolean().optional(),
    defragHeatmap: z.boolean().optional(),
    hideCompletedToday: z.boolean().optional(),
    lowEnergyMode: z.boolean().optional(),
    originIslandEnabled: z.boolean().optional(),
    originIslandOverlayEnabled: z.boolean().optional(),
    profile: UserProfileSchema.optional(),
    social: UserSocialStateSchema.optional(),
    weekStartsOn: z.union([z.literal(0), z.literal(1)]),
    rolloverHour: z.number().int().min(0).max(12),
    timeFormat: z.enum(['12h', '24h']),
    onboardingCompleted: z.boolean(),
    fcmTokens: z.array(z.string()).optional(),
    dedupeMigrationVersion: z.number().optional(),
    updatedAt: z.number(),
    clientUpdatedAt: z.number().optional(),
  })
  .partial();

export const BackupExportSchema = z.object({
  app: z.string().optional(),
  version: z.number().optional(),
  exportedAt: z.string().optional(),
  habits: z.array(HabitSchema),
  completions: z.union([z.record(z.string(), CompletionSchema), z.array(CompletionSchema)]),
  settings: UserSettingsSchema.optional(),
});

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; error: string };

function formatZodError(err: z.ZodError): string {
  const first = err.issues[0];
  if (!first) return 'Invalid data payload.';
  const path = first.path.length > 0 ? `${first.path.join('.')}: ` : '';
  return `${path}${first.message}`;
}

export function validateHabit(input: unknown): ValidationResult<Habit> {
  const res = HabitSchema.safeParse(input);
  if (!res.success) return { ok: false, error: formatZodError(res.error) };
  return { ok: true, data: res.data as Habit };
}

export function validateCompletion(input: unknown): ValidationResult<Completion> {
  const res = CompletionSchema.safeParse(input);
  if (!res.success) return { ok: false, error: formatZodError(res.error) };
  return { ok: true, data: res.data as Completion };
}

export function parseBackupPayload(rawJson: string): ValidationResult<{
  habits: Habit[];
  completions: Record<string, Completion>;
  settings?: Partial<UserSettings>;
}> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Malformed JSON backup file.' };
  }

  const res = BackupExportSchema.safeParse(parsed);
  if (!res.success) return { ok: false, error: formatZodError(res.error) };

  const completionMap: Record<string, Completion> = Array.isArray(res.data.completions)
    ? Object.fromEntries(res.data.completions.map((c) => [c.id, c as Completion]))
    : (res.data.completions as Record<string, Completion>);

  return {
    ok: true,
    data: {
      habits: res.data.habits as Habit[],
      completions: completionMap,
      settings: res.data.settings as Partial<UserSettings> | undefined,
    },
  };
}
