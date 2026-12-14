import { describe, expect, it } from 'vitest';
import {
  THEME_PALETTES,
  quantizePixelsToTheme,
} from '../src/lib/pixelAvatar';
import {
  computeNextFriendStreak,
  extractInviteCode,
  makeInviteCodeForUid,
  pairEdgeId,
} from '../src/lib/socialInvite';
import {
  computeTwoHopSuggestions,
  computeWeeklyLeagueBoard,
  createDefaultSocialState,
  evaluateLeagueTransition,
} from '../src/lib/socialLeagues';
import { UserSocialStateSchema } from '../src/shared/validation/schemas';
import type {
  FriendEdgeDoc,
  SocialProfileNode,
  ThemeVariant,
} from '../src/types/habitat';

function makeNode(overrides: Partial<SocialProfileNode> & { uid: string }): SocialProfileNode {
  const displayName = overrides.displayName ?? `User ${overrides.uid}`;
  const handle = overrides.handle ?? `@${overrides.uid}`;
  return {
    uid: overrides.uid,
    verified: true,
    displayName,
    handle,
    handleLower: handle.replace(/^@/, '').toLowerCase(),
    displayNameLower: displayName.toLowerCase(),
    avatarIcon: overrides.avatarIcon ?? 'terminal',
    inviteCode: overrides.inviteCode ?? makeInviteCodeForUid(overrides.uid),
    weeklyXp: overrides.weeklyXp ?? 100,
    weeklyCheckIns: overrides.weeklyCheckIns ?? 5,
    currentStreak: overrides.currentStreak ?? 4,
    lastCheckInDate: overrides.lastCheckInDate,
    leagueTier: overrides.leagueTier ?? 'bronze',
    weekKey: overrides.weekKey ?? '2026-12-14',
    updatedAt: overrides.updatedAt ?? 1000,
  };
}

function makeEdge(
  a: string,
  b: string,
  status: 'accepted' | 'pending' = 'accepted'
): FriendEdgeDoc {
  const [p1, p2] = a < b ? [a, b] : [b, a];
  return {
    id: pairEdgeId(p1, p2),
    participants: [p1, p2],
    requesterUid: a,
    recipientUid: b,
    status,
    friendStreakDays: 0,
    createdAt: 1000,
    updatedAt: 1000,
  };
}

describe('Theme pixel avatar quantization', () => {
  it('maps arbitrary RGBA pixels strictly onto each active theme palette', () => {
    const w = 4;
    const h = 4;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      src[i * 4] = (i * 47) % 256;
      src[i * 4 + 1] = (i * 89) % 256;
      src[i * 4 + 2] = (i * 131) % 256;
      src[i * 4 + 3] = 255;
    }

    const themes: ThemeVariant[] = ['teal', 'terminal', 'fluorescent', 'amber'];
    for (const theme of themes) {
      const out = quantizePixelsToTheme(src, w, h, theme);
      const allowed = new Set(THEME_PALETTES[theme].map((c) => c.join(',')));
      for (let i = 0; i < w * h; i++) {
        const rgb = `${out[i * 4]},${out[i * 4 + 1]},${out[i * 4 + 2]}`;
        expect(allowed.has(rgb)).toBe(true);
        expect(out[i * 4 + 3]).toBe(255);
      }
    }
  });
});

describe('Verified Social Graph, Invite Links, Shared Streaks & Zero-Bot Leagues', () => {
  it('generates deterministic HAB-XXXXX-XXXXX invite codes and extracts them from URLs/messages', () => {
    const code = makeInviteCodeForUid('uid_alice_123');
    expect(code).toMatch(/^HAB-[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    expect(makeInviteCodeForUid('uid_alice_123')).toBe(code);

    expect(extractInviteCode(code)).toBe(code);
    expect(extractInviteCode(`https://habitat-exe.vercel.app/invite/${code.toLowerCase()}`)).toBe(code);
    expect(extractInviteCode(`https://habitat-exe.vercel.app/profile?tab=social&invite=${code}`)).toBe(code);
    expect(extractInviteCode(`Join me! Use code ${code} in HABITAT`)).toBe(code);
    expect(extractInviteCode('not-a-code')).toBeNull();
  });

  it('produces order-independent canonical pairEdgeId and advances shared friend streaks accurately', () => {
    expect(pairEdgeId('u_b', 'u_a')).toBe('u_a__u_b');
    expect(pairEdgeId('u_a', 'u_b')).toBe('u_a__u_b');

    expect(computeNextFriendStreak(0, undefined, '2026-12-14', true)).toEqual({
      friendStreakDays: 1,
      lastBothCheckedInDate: '2026-12-14',
    });
    expect(computeNextFriendStreak(3, '2026-12-13', '2026-12-14', true)).toEqual({
      friendStreakDays: 4,
      lastBothCheckedInDate: '2026-12-14',
    });
    expect(computeNextFriendStreak(4, '2026-12-14', '2026-12-14', true)).toEqual({
      friendStreakDays: 4,
      lastBothCheckedInDate: '2026-12-14',
    });
    expect(computeNextFriendStreak(5, '2026-12-11', '2026-12-14', true)).toEqual({
      friendStreakDays: 1,
      lastBothCheckedInDate: '2026-12-14',
    });
    expect(computeNextFriendStreak(5, '2026-12-13', '2026-12-14', false)).toEqual({
      friendStreakDays: 5,
      lastBothCheckedInDate: '2026-12-13',
    });
  });

  it('computes 2-hop mutual-friend recommendations sorted by mutual count while excluding self/pending/friends', () => {
    const profiles: Record<string, SocialProfileNode> = {
      me: makeNode({ uid: 'me', displayName: 'Me' }),
      f1: makeNode({ uid: 'f1', displayName: 'Alice' }),
      f2: makeNode({ uid: 'f2', displayName: 'Bob' }),
      pendingUser: makeNode({ uid: 'pendingUser', displayName: 'Pending Pete' }),
      sugOne: makeNode({ uid: 'sugOne', displayName: 'Dana', weeklyXp: 300 }),
      sugTwo: makeNode({ uid: 'sugTwo', displayName: 'Charlie', weeklyXp: 150 }),
    };

    const myEdges: FriendEdgeDoc[] = [
      makeEdge('me', 'f1', 'accepted'),
      makeEdge('me', 'f2', 'accepted'),
      makeEdge('me', 'pendingUser', 'pending'),
    ];

    const secondHopEdges: FriendEdgeDoc[] = [
      makeEdge('f1', 'sugTwo', 'accepted'),
      makeEdge('f2', 'sugTwo', 'accepted'), // 2 mutuals
      makeEdge('f1', 'sugOne', 'accepted'), // 1 mutual
      makeEdge('f1', 'pendingUser', 'accepted'), // already pending with me -> excluded
    ];

    const suggestions = computeTwoHopSuggestions('me', myEdges, secondHopEdges, profiles);
    expect(suggestions.map((s) => s.profile.uid)).toEqual(['sugTwo', 'sugOne']);
    expect(suggestions[0].mutualCount).toBe(2);
    expect(suggestions[0].mutualFriendNames).toEqual(['Alice', 'Bob']);
  });

  it('builds verified-only Weekly League boards with zero synthetic bots', () => {
    const self = makeNode({ uid: 'u1', displayName: 'Me', weeklyXp: 240, leagueTier: 'gold' });
    const friendGold = makeNode({ uid: 'u2', displayName: 'Friend', weeklyXp: 180, leagueTier: 'gold' });
    const rivalGold = makeNode({ uid: 'u3', displayName: 'Cohort', weeklyXp: 300, leagueTier: 'gold' });
    const staleWeekPeer = makeNode({ uid: 'u4', displayName: 'OldWeek', weeklyXp: 999, leagueTier: 'gold', weekKey: '2026-12-07' });
    const otherTierPeer = makeNode({ uid: 'u5', displayName: 'SilverUser', weeklyXp: 500, leagueTier: 'silver' });

    const leagueBoard = computeWeeklyLeagueBoard({
      leagueTier: 'gold',
      weekStart: '2026-12-14',
      todayStr: '2026-12-16',
      selfUid: 'u1',
      selfProfile: self,
      peerProfiles: [friendGold, rivalGold, staleWeekPeer, otherTierPeer],
      friendUidSet: new Set(['u2']),
      scope: 'league',
    });

    // Only real verified peers in gold tier appear (no synthetic bots!)
    expect(leagueBoard.participants.map((p) => p.uid)).toEqual(['u3', 'u1', 'u2', 'u4']);
    expect(leagueBoard.participants.every((p) => p.verified)).toBe(true);
    expect(leagueBoard.participants.find((p) => p.uid === 'u4')?.weeklyXp).toBe(0);
    expect(leagueBoard.userRank).toBe(2);

    const friendsBoard = computeWeeklyLeagueBoard({
      leagueTier: 'gold',
      weekStart: '2026-12-14',
      todayStr: '2026-12-16',
      selfUid: 'u1',
      selfProfile: self,
      peerProfiles: [friendGold, rivalGold, staleWeekPeer, otherTierPeer],
      friendUidSet: new Set(['u2']),
      scope: 'friends',
    });
    expect(friendsBoard.participants.map((p) => p.uid)).toEqual(['u1', 'u2']);
  });

  it('starts default social state with zero fake starter friends and validates via Zod', () => {
    const state = createDefaultSocialState('2026-12-14', 1);
    expect(state.friends).toEqual([]);
    const res = UserSocialStateSchema.safeParse(state);
    expect(res.success).toBe(true);
  });

  it('evaluates league promotion, hold, and demotion transitions accurately', () => {
    expect(evaluateLeagueTransition('bronze', 2, 12)).toEqual({
      nextTier: 'silver',
      outcome: 'promoted',
    });
    expect(evaluateLeagueTransition('gold', 6, 12)).toEqual({
      nextTier: 'gold',
      outcome: 'held',
    });
    expect(evaluateLeagueTransition('gold', 11, 12)).toEqual({
      nextTier: 'silver',
      outcome: 'demoted',
    });
    expect(evaluateLeagueTransition('diamond', 1, 12)).toEqual({
      nextTier: 'diamond',
      outcome: 'held',
    });
  });
});
