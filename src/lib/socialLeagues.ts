import { addDays, diffDays, getWeekStart } from './dates';
import type {
  AvatarGlyph,
  Completion,
  FriendQuestState,
  FriendRecord,
  LeagueTier,
  UserSocialState,
} from '../types/habitat';

export interface LeagueTierMeta {
  id: LeagueTier;
  index: number;
  code: string;
  name: string;
  minBandXp: number;
  maxBandXp: number;
}

export const LEAGUE_TIERS: LeagueTierMeta[] = [
  { id: 'bronze', index: 0, code: '01', name: 'Bronze', minBandXp: 40, maxBandXp: 190 },
  { id: 'silver', index: 1, code: '02', name: 'Silver', minBandXp: 90, maxBandXp: 260 },
  { id: 'gold', index: 2, code: '03', name: 'Gold', minBandXp: 140, maxBandXp: 340 },
  { id: 'sapphire', index: 3, code: '04', name: 'Sapphire', minBandXp: 190, maxBandXp: 420 },
  { id: 'ruby', index: 4, code: '05', name: 'Ruby', minBandXp: 240, maxBandXp: 510 },
  { id: 'emerald', index: 5, code: '06', name: 'Emerald', minBandXp: 300, maxBandXp: 600 },
  { id: 'amethyst', index: 6, code: '07', name: 'Amethyst', minBandXp: 360, maxBandXp: 700 },
  { id: 'pearl', index: 7, code: '08', name: 'Pearl', minBandXp: 430, maxBandXp: 820 },
  { id: 'obsidian', index: 8, code: '09', name: 'Obsidian', minBandXp: 520, maxBandXp: 960 },
  { id: 'diamond', index: 9, code: '10', name: 'Diamond', minBandXp: 640, maxBandXp: 1180 },
];

export function getLeagueMeta(tier: LeagueTier): LeagueTierMeta {
  return LEAGUE_TIERS.find((t) => t.id === tier) ?? LEAGUE_TIERS[0];
}

export function higherLeagueTier(a: LeagueTier, b: LeagueTier): LeagueTier {
  return getLeagueMeta(a).index >= getLeagueMeta(b).index ? a : b;
}

export interface FriendCodePayload {
  displayName: string;
  handle: string;
  avatarIcon: AvatarGlyph;
  weeklyXp: number;
  currentStreak: number;
  checkedInToday: boolean;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeFriendCode(payload: FriendCodePayload): string {
  const compact = {
    n: payload.displayName.trim().slice(0, 32) || 'Resident',
    h: payload.handle.trim().slice(0, 24) || '@resident',
    a: payload.avatarIcon,
    x: Math.max(0, Math.round(payload.weeklyXp)),
    s: Math.max(0, Math.round(payload.currentStreak)),
    c: payload.checkedInToday ? 1 : 0,
  };
  return `HAB-${toBase64Url(JSON.stringify(compact))}`;
}

const VALID_GLYPHS = new Set<AvatarGlyph>([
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

export function decodeFriendCode(code: string): FriendCodePayload | null {
  const trimmed = code.trim();
  if (!trimmed.startsWith('HAB-') || trimmed.length < 10) return null;
  try {
    const raw = fromBase64Url(trimmed.slice(4));
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed.n !== 'string' || typeof parsed.h !== 'string') return null;
    const glyph = VALID_GLYPHS.has(parsed.a as AvatarGlyph)
      ? (parsed.a as AvatarGlyph)
      : 'computer';
    const handle = parsed.h.trim().startsWith('@')
      ? parsed.h.trim().slice(0, 32)
      : `@${parsed.h.trim().slice(0, 31)}`;
    return {
      displayName: parsed.n.trim().slice(0, 60) || 'Resident',
      handle,
      avatarIcon: glyph,
      weeklyXp: Math.max(0, Math.min(20000, Math.round(Number(parsed.x) || 0))),
      currentStreak: Math.max(0, Math.min(3650, Math.round(Number(parsed.s) || 0))),
      checkedInToday: Boolean(parsed.c),
    };
  } catch {
    return null;
  }
}

export function computeUserWeeklyXp(
  completions: Record<string, Completion>,
  weekStart: string,
  todayStr: string,
  questBonusXp = 0
): number {
  let xp = 0;
  for (const c of Object.values(completions)) {
    if (c.deletedAt) continue;
    if (c.date < weekStart || c.date > todayStr) continue;
    if (c.status === 'completed') {
      xp += c.effortTier === 'elite' ? 30 : c.effortTier === 'mini' ? 12 : 20;
    } else if (c.status === 'partial') {
      xp += 8;
    }
  }
  return xp + Math.max(0, Math.round(questBonusXp));
}

export function computeUserWeeklyCheckIns(
  completions: Record<string, Completion>,
  weekStart: string,
  todayStr: string
): number {
  let count = 0;
  for (const c of Object.values(completions)) {
    if (c.deletedAt) continue;
    if (c.date < weekStart || c.date > todayStr) continue;
    if (c.status === 'completed') count += 1;
  }
  return count;
}

export function createStarterFriends(nowTs: number): FriendRecord[] {
  return [
    {
      id: 'buddy_kaito',
      displayName: 'Kaito.sys',
      handle: '@kaito_node',
      avatarIcon: 'terminal',
      weeklyXp: 115,
      currentStreak: 12,
      friendStreakDays: 6,
      checkedInToday: true,
      addedAt: nowTs - 86400000 * 6,
    },
    {
      id: 'buddy_mira',
      displayName: 'Mira Liminal',
      handle: '@mira_crt',
      avatarIcon: 'moon',
      weeklyXp: 85,
      currentStreak: 8,
      friendStreakDays: 4,
      checkedInToday: true,
      addedAt: nowTs - 86400000 * 4,
    },
    {
      id: 'buddy_sol',
      displayName: 'Sol Amber',
      handle: '@sol_lcd',
      avatarIcon: 'sun',
      weeklyXp: 55,
      currentStreak: 5,
      friendStreakDays: 3,
      checkedInToday: false,
      addedAt: nowTs - 86400000 * 3,
    },
  ];
}

export function createDefaultFriendQuest(
  weekKey: string,
  friends: FriendRecord[]
): FriendQuestState {
  const partner = friends[0] ?? {
    id: 'buddy_kaito',
    displayName: 'Kaito.sys',
  };
  return {
    weekKey,
    partnerId: partner.id,
    partnerName: partner.displayName,
    title: 'Clear 14 habits together this week',
    target: 14,
    partnerProgress: 6,
    claimed: false,
  };
}

export function createDefaultSocialState(
  todayStr: string,
  weekStartsOn: 0 | 1 = 1,
  nowTs = 1797240000000
): UserSocialState {
  const weekKey = getWeekStart(todayStr, weekStartsOn);
  const friends = createStarterFriends(nowTs);
  return {
    friends,
    leagueTier: 'bronze',
    highestLeagueTier: 'bronze',
    leagueWeeksCompleted: 0,
    lastEvaluatedWeekKey: weekKey,
    friendQuest: createDefaultFriendQuest(weekKey, friends),
    questBonusXp: 0,
    nudgesSentCount: 0,
    highFivesSentCount: 0,
  };
}

const TERMINAL_RIVAL_NAMES = [
  { name: 'ZeroBit', handle: '@zerobit', icon: 'computer' as AvatarGlyph },
  { name: 'Nora V.', handle: '@nora_v', icon: 'book' as AvatarGlyph },
  { name: 'Flux99', handle: '@flux_99', icon: 'star' as AvatarGlyph },
  { name: 'Halcyon', handle: '@halcyon', icon: 'leaf' as AvatarGlyph },
  { name: 'Unit-04', handle: '@unit04', icon: 'key' as AvatarGlyph },
  { name: 'Kestrel', handle: '@kestrel', icon: 'heart' as AvatarGlyph },
  { name: 'EchoLine', handle: '@echoline', icon: 'moon' as AvatarGlyph },
  { name: 'Soren_K', handle: '@soren_k', icon: 'sun' as AvatarGlyph },
  { name: 'Phosphor', handle: '@phosphor', icon: 'terminal' as AvatarGlyph },
  { name: 'Cassini', handle: '@cassini', icon: 'trophy' as AvatarGlyph },
  { name: 'Tessera', handle: '@tessera', icon: 'star' as AvatarGlyph },
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type LeagueZone = 'promote' | 'safe' | 'demote';

export interface LeagueParticipant {
  id: string;
  displayName: string;
  handle: string;
  avatarIcon: AvatarGlyph;
  avatarPhotoUrl?: string;
  weeklyXp: number;
  streak: number;
  kind: 'self' | 'friend' | 'rival';
  rank: number;
  zone: LeagueZone;
}

export interface WeeklyLeagueBoard {
  tierMeta: LeagueTierMeta;
  weekStart: string;
  weekEnd: string;
  daysLeftInWeek: number;
  participants: LeagueParticipant[];
  userRank: number;
  userZone: LeagueZone;
  xpToPromote: number;
  xpAboveDemote: number;
}

export interface LeagueBoardParams {
  leagueTier: LeagueTier;
  weekStart: string;
  todayStr: string;
  userDisplayName: string;
  userHandle: string;
  userAvatarIcon: AvatarGlyph;
  userAvatarPhotoUrl?: string;
  userWeeklyXp: number;
  userBestStreak: number;
  friends: FriendRecord[];
}

export function computeWeeklyLeagueBoard(
  params: LeagueBoardParams
): WeeklyLeagueBoard {
  const tierMeta = getLeagueMeta(params.leagueTier);
  const weekEnd = addDays(params.weekStart, 6);
  const elapsedDays = Math.max(
    1,
    Math.min(7, diffDays(params.weekStart, params.todayStr) + 1)
  );
  const daysLeftInWeek = Math.max(0, 7 - elapsedDays);
  const paceScale = elapsedDays / 7;

  const entries: Omit<LeagueParticipant, 'rank' | 'zone'>[] = [
    {
      id: 'self',
      displayName: params.userDisplayName,
      handle: params.userHandle,
      avatarIcon: params.userAvatarIcon,
      avatarPhotoUrl: params.userAvatarPhotoUrl,
      weeklyXp: params.userWeeklyXp,
      streak: params.userBestStreak,
      kind: 'self',
    },
  ];

  const friendCap = params.friends.slice(0, 6);
  for (const fr of friendCap) {
    entries.push({
      id: fr.id,
      displayName: fr.displayName,
      handle: fr.handle,
      avatarIcon: fr.avatarIcon,
      weeklyXp: Math.round(fr.weeklyXp * Math.max(0.5, paceScale)),
      streak: fr.currentStreak,
      kind: 'friend',
    });
  }

  let idx = 0;
  while (entries.length < 12 && idx < TERMINAL_RIVAL_NAMES.length) {
    const rival = TERMINAL_RIVAL_NAMES[idx];
    const seed = hashString(`${params.weekStart}:${params.leagueTier}:${rival.handle}`);
    const frac = (seed % 1000) / 1000;
    const rawBand =
      tierMeta.minBandXp + frac * (tierMeta.maxBandXp - tierMeta.minBandXp);
    const scaledXp = Math.max(15, Math.round((rawBand * paceScale) / 5) * 5);
    const streak = 2 + (seed % 21);

    entries.push({
      id: `rival_${idx}`,
      displayName: rival.name,
      handle: rival.handle,
      avatarIcon: rival.icon,
      weeklyXp: scaledXp,
      streak,
      kind: 'rival',
    });
    idx += 1;
  }

  entries.sort(
    (a, b) =>
      b.weeklyXp - a.weeklyXp ||
      (a.kind === 'self' ? -1 : b.kind === 'self' ? 1 : a.displayName.localeCompare(b.displayName))
  );

  const canPromote = tierMeta.index < LEAGUE_TIERS.length - 1;
  const canDemote = tierMeta.index > 0;
  const total = entries.length;

  const participants: LeagueParticipant[] = entries.map((entry, i) => {
    const rank = i + 1;
    let zone: LeagueZone = 'safe';
    if (canPromote && rank <= 3) zone = 'promote';
    else if (canDemote && rank > total - 3) zone = 'demote';
    return { ...entry, rank, zone };
  });

  const selfEntry = participants.find((p) => p.kind === 'self') ?? participants[0];
  const thirdXp = participants[2]?.weeklyXp ?? 0;
  const demoteCutoffXp = canDemote
    ? participants[Math.max(0, total - 3)]?.weeklyXp ?? 0
    : 0;

  return {
    tierMeta,
    weekStart: params.weekStart,
    weekEnd,
    daysLeftInWeek,
    participants,
    userRank: selfEntry.rank,
    userZone: selfEntry.zone,
    xpToPromote:
      canPromote && selfEntry.rank > 3
        ? Math.max(1, thirdXp - selfEntry.weeklyXp + 1)
        : 0,
    xpAboveDemote: canDemote
      ? Math.max(0, selfEntry.weeklyXp - demoteCutoffXp)
      : selfEntry.weeklyXp,
  };
}

export function evaluateLeagueTransition(
  currentTier: LeagueTier,
  finalRank: number,
  cohortSize = 12
): { nextTier: LeagueTier; outcome: 'promoted' | 'held' | 'demoted' } {
  const curIdx = getLeagueMeta(currentTier).index;
  if (finalRank <= 3 && curIdx < LEAGUE_TIERS.length - 1) {
    return { nextTier: LEAGUE_TIERS[curIdx + 1].id, outcome: 'promoted' };
  }
  if (finalRank > Math.max(3, cohortSize - 3) && curIdx > 0) {
    return { nextTier: LEAGUE_TIERS[curIdx - 1].id, outcome: 'demoted' };
  }
  return { nextTier: currentTier, outcome: 'held' };
}
