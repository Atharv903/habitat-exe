import { addDays, diffDays, getWeekStart } from './dates';
import type {
  AvatarGlyph,
  Completion,
  FriendEdgeDoc,
  LeagueTier,
  SocialProfileNode,
  TwoHopSuggestion,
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

export function createDefaultSocialState(
  todayStr: string,
  weekStartsOn: 0 | 1 = 1
): UserSocialState {
  const weekKey = getWeekStart(todayStr, weekStartsOn);
  return {
    friends: [],
    leagueTier: 'bronze',
    highestLeagueTier: 'bronze',
    leagueWeeksCompleted: 0,
    lastEvaluatedWeekKey: weekKey,
    friendQuest: undefined,
    questBonusXp: 0,
    nudgesSentCount: 0,
    highFivesSentCount: 0,
  };
}

export type LeagueZone = 'promote' | 'safe' | 'demote';

export interface LeagueParticipant {
  id: string;
  uid: string;
  displayName: string;
  handle: string;
  avatarIcon: AvatarGlyph;
  avatarPhotoUrl?: string;
  weeklyXp: number;
  streak: number;
  verified: boolean;
  kind: 'self' | 'friend' | 'verified';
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
  selfUid: string;
  selfProfile: SocialProfileNode;
  peerProfiles: SocialProfileNode[];
  friendUidSet: Set<string>;
  scope: 'league' | 'friends';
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

  const deduped = new Map<string, Omit<LeagueParticipant, 'rank' | 'zone'>>();
  const selfXp =
    params.selfProfile.weekKey === params.weekStart
      ? params.selfProfile.weeklyXp
      : 0;

  deduped.set(params.selfUid, {
    id: params.selfUid,
    uid: params.selfUid,
    displayName: params.selfProfile.displayName,
    handle: params.selfProfile.handle,
    avatarIcon: params.selfProfile.avatarIcon,
    avatarPhotoUrl: params.selfProfile.avatarPhotoDataUrl,
    weeklyXp: selfXp,
    streak: params.selfProfile.currentStreak,
    verified: true,
    kind: 'self',
  });

  for (const peer of params.peerProfiles) {
    if (!peer.uid || peer.uid === params.selfUid || !peer.verified) continue;
    const isFriend = params.friendUidSet.has(peer.uid);
    if (params.scope === 'friends' && !isFriend) continue;
    if (params.scope === 'league' && peer.leagueTier !== params.leagueTier) continue;
    if (deduped.has(peer.uid)) continue;

    deduped.set(peer.uid, {
      id: peer.uid,
      uid: peer.uid,
      displayName: peer.displayName,
      handle: peer.handle,
      avatarIcon: peer.avatarIcon,
      avatarPhotoUrl: peer.avatarPhotoDataUrl,
      weeklyXp: peer.weekKey === params.weekStart ? peer.weeklyXp : 0,
      streak: peer.currentStreak,
      verified: true,
      kind: isFriend ? 'friend' : 'verified',
    });
  }

  const entries = Array.from(deduped.values());
  entries.sort(
    (a, b) =>
      b.weeklyXp - a.weeklyXp ||
      (a.kind === 'self'
        ? -1
        : b.kind === 'self'
          ? 1
          : a.displayName.localeCompare(b.displayName))
  );

  const total = entries.length;
  const canPromote =
    params.scope === 'league' && tierMeta.index < LEAGUE_TIERS.length - 1;
  const canDemote = params.scope === 'league' && tierMeta.index > 0;
  const promoteCount =
    canPromote && total >= 2 ? Math.min(3, Math.max(1, Math.floor(total / 3))) : 0;
  const demoteCount = canDemote && total >= 6 ? Math.min(3, Math.floor(total / 4)) : 0;

  const participants: LeagueParticipant[] = entries.map((entry, i) => {
    const rank = i + 1;
    let zone: LeagueZone = 'safe';
    if (promoteCount > 0 && rank <= promoteCount) zone = 'promote';
    else if (demoteCount > 0 && rank > total - demoteCount) zone = 'demote';
    return { ...entry, rank, zone };
  });

  const selfEntry = participants.find((p) => p.kind === 'self') ?? participants[0];
  const cutoffIdx = Math.max(0, promoteCount - 1);
  const promoteCutoffXp = promoteCount > 0 ? participants[cutoffIdx]?.weeklyXp ?? 0 : 0;
  const demoteCutoffXp =
    demoteCount > 0 ? participants[Math.max(0, total - demoteCount)]?.weeklyXp ?? 0 : 0;

  return {
    tierMeta,
    weekStart: params.weekStart,
    weekEnd,
    daysLeftInWeek,
    participants,
    userRank: selfEntry.rank,
    userZone: selfEntry.zone,
    xpToPromote:
      promoteCount > 0 && selfEntry.rank > promoteCount
        ? Math.max(1, promoteCutoffXp - selfEntry.weeklyXp + 1)
        : 0,
    xpAboveDemote:
      demoteCount > 0
        ? Math.max(0, selfEntry.weeklyXp - demoteCutoffXp)
        : selfEntry.weeklyXp,
  };
}

export function evaluateLeagueTransition(
  currentTier: LeagueTier,
  finalRank: number,
  cohortSize: number
): { nextTier: LeagueTier; outcome: 'promoted' | 'held' | 'demoted' } {
  const curIdx = getLeagueMeta(currentTier).index;
  const promoteCount =
    cohortSize >= 2 ? Math.min(3, Math.max(1, Math.floor(cohortSize / 3))) : 0;
  const demoteCount =
    cohortSize >= 6 ? Math.min(3, Math.floor(cohortSize / 4)) : 0;

  if (promoteCount > 0 && finalRank <= promoteCount && curIdx < LEAGUE_TIERS.length - 1) {
    return { nextTier: LEAGUE_TIERS[curIdx + 1].id, outcome: 'promoted' };
  }
  if (
    demoteCount > 0 &&
    finalRank > Math.max(promoteCount, cohortSize - demoteCount) &&
    curIdx > 0
  ) {
    return { nextTier: LEAGUE_TIERS[curIdx - 1].id, outcome: 'demoted' };
  }
  return { nextTier: currentTier, outcome: 'held' };
}

/**
 * Computes 2-hop graph recommendations ("Friends of Friends") from accepted edges.
 */
export function computeTwoHopSuggestions(
  myUid: string,
  myEdges: FriendEdgeDoc[],
  secondHopEdges: FriendEdgeDoc[],
  profilesByUid: Record<string, SocialProfileNode>
): TwoHopSuggestion[] {
  const directFriendUids = new Set<string>();
  const excludedUids = new Set<string>([myUid]);

  for (const edge of myEdges) {
    const other = edge.participants.find((u) => u !== myUid);
    if (!other) continue;
    excludedUids.add(other);
    if (edge.status === 'accepted') {
      directFriendUids.add(other);
    }
  }

  if (directFriendUids.size === 0) return [];

  const mutualMap = new Map<string, Set<string>>();

  for (const edge of secondHopEdges) {
    if (edge.status !== 'accepted') continue;
    const [a, b] = edge.participants;
    if (!a || !b) continue;

    if (directFriendUids.has(a) && !excludedUids.has(b)) {
      let set = mutualMap.get(b);
      if (!set) {
        set = new Set<string>();
        mutualMap.set(b, set);
      }
      set.add(a);
    } else if (directFriendUids.has(b) && !excludedUids.has(a)) {
      let set = mutualMap.get(a);
      if (!set) {
        set = new Set<string>();
        mutualMap.set(a, set);
      }
      set.add(b);
    }
  }

  const out: TwoHopSuggestion[] = [];
  for (const [candidateUid, mutualSet] of mutualMap.entries()) {
    const profile = profilesByUid[candidateUid];
    if (!profile || !profile.verified) continue;
    const mutualFriendUids = Array.from(mutualSet);
    const mutualFriendNames = mutualFriendUids.map(
      (fUid) => profilesByUid[fUid]?.displayName || profilesByUid[fUid]?.handle || 'Friend'
    );
    out.push({
      profile,
      mutualFriendUids,
      mutualFriendNames,
      mutualCount: mutualFriendUids.length,
    });
  }

  out.sort(
    (a, b) =>
      b.mutualCount - a.mutualCount ||
      b.profile.weeklyXp - a.profile.weeklyXp ||
      a.profile.displayName.localeCompare(b.profile.displayName)
  );
  return out;
}
