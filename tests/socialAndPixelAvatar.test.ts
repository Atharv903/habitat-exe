import { describe, expect, it } from 'vitest';
import {
  THEME_PALETTES,
  quantizePixelsToTheme,
} from '../src/lib/pixelAvatar';
import {
  computeWeeklyLeagueBoard,
  createDefaultSocialState,
  decodeFriendCode,
  encodeFriendCode,
  evaluateLeagueTransition,
} from '../src/lib/socialLeagues';
import { UserSocialStateSchema } from '../src/shared/validation/schemas';
import type { ThemeVariant } from '../src/types/habitat';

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

describe('Duolingo-style Friend Codes, Shared Streaks & 10-Tier Leagues', () => {
  it('round-trips compact HAB- friend codes and rejects invalid inputs', () => {
    const code = encodeFriendCode({
      displayName: 'Nova CRTs',
      handle: '@nova_crt',
      avatarIcon: 'terminal',
      weeklyXp: 245,
      currentStreak: 19,
      checkedInToday: true,
    });
    expect(code.startsWith('HAB-')).toBe(true);

    const decoded = decodeFriendCode(code);
    expect(decoded).toEqual({
      displayName: 'Nova CRTs',
      handle: '@nova_crt',
      avatarIcon: 'terminal',
      weeklyXp: 245,
      currentStreak: 19,
      checkedInToday: true,
    });

    expect(decodeFriendCode('bad-code')).toBeNull();
    expect(decodeFriendCode('HAB-%%%invalid%%%')).toBeNull();
  });

  it('builds a 12-person Weekly League board with promotion & demotion zones', () => {
    const social = createDefaultSocialState('2026-12-14', 1, 10000);

    // Bronze: no demotion zone, Top 3 promote
    const bronze = computeWeeklyLeagueBoard({
      leagueTier: 'bronze',
      weekStart: '2026-12-14',
      todayStr: '2026-12-18',
      userDisplayName: 'Tester',
      userHandle: '@tester',
      userAvatarIcon: 'computer',
      userWeeklyXp: 999,
      userBestStreak: 12,
      friends: social.friends,
    });
    expect(bronze.participants).toHaveLength(12);
    expect(bronze.userRank).toBe(1);
    expect(bronze.userZone).toBe('promote');
    expect(bronze.participants.some((p) => p.zone === 'demote')).toBe(false);

    // Gold: Top 3 promote, Bottom 3 demote
    const gold = computeWeeklyLeagueBoard({
      leagueTier: 'gold',
      weekStart: '2026-12-14',
      todayStr: '2026-12-18',
      userDisplayName: 'Tester',
      userHandle: '@tester',
      userAvatarIcon: 'computer',
      userWeeklyXp: 0,
      userBestStreak: 0,
      friends: social.friends,
    });
    expect(gold.participants.filter((p) => p.zone === 'promote')).toHaveLength(3);
    expect(gold.participants.filter((p) => p.zone === 'demote')).toHaveLength(3);
    expect(gold.userZone).toBe('demote');
  });

  it('evaluates league promotion, hold, and demotion transitions accurately', () => {
    expect(evaluateLeagueTransition('bronze', 2)).toEqual({
      nextTier: 'silver',
      outcome: 'promoted',
    });
    expect(evaluateLeagueTransition('gold', 6)).toEqual({
      nextTier: 'gold',
      outcome: 'held',
    });
    expect(evaluateLeagueTransition('gold', 11)).toEqual({
      nextTier: 'silver',
      outcome: 'demoted',
    });
    expect(evaluateLeagueTransition('diamond', 1)).toEqual({
      nextTier: 'diamond',
      outcome: 'held',
    });
  });

  it('validates UserSocialState via Zod schema', () => {
    const state = createDefaultSocialState('2026-12-14', 1, 10000);
    const res = UserSocialStateSchema.safeParse(state);
    expect(res.success).toBe(true);
  });
});
