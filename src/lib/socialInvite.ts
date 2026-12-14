import { diffDays } from './dates';

export const PENDING_INVITE_STORAGE_KEY = 'habitat_pending_invite_v1';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars (no 0/O/1/I)
const INVITE_REGEX = /\bHAB-[A-Z0-9]{5}-[A-Z0-9]{5}\b/i;

function fnv1a32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function encode5Chars(hash: number): string {
  let val = hash >>> 0;
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += INVITE_ALPHABET[val & 31];
    val = val >>> 5;
  }
  return out;
}

/**
 * Generates a deterministic, typo-resistant invite code (`HAB-XXXXX-XXXXX`) from a user UID.
 */
export function makeInviteCodeForUid(uid: string): string {
  const clean = uid.trim() || 'anon';
  const partA = encode5Chars(fnv1a32(clean));
  const partB = encode5Chars(fnv1a32(`${clean}:habitat:v2`));
  return `HAB-${partA}-${partB}`;
}

/**
 * Extracts a `HAB-XXXXX-XXXXX` invite code from a bare code, `/invite/HAB-...` URL,
 * `?invite=HAB-...` query string, or pasted share text.
 */
export function extractInviteCode(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const match = INVITE_REGEX.exec(trimmed);
  return match ? match[0].toUpperCase() : null;
}

export function buildInviteUrl(code: string, origin?: string): string {
  const base =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://habitat-exe.vercel.app');
  return `${base.replace(/\/+$/, '')}/invite/${code.toUpperCase()}`;
}

export function savePendingInviteCode(code: string): void {
  const normalized = extractInviteCode(code);
  if (!normalized || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PENDING_INVITE_STORAGE_KEY, normalized);
  } catch {
    // ignore storage errors
  }
}

export function readPendingInviteCode(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    return raw ? extractInviteCode(raw) : null;
  } catch {
    return null;
  }
}

export function clearPendingInviteCode(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function pairEdgeId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}__${uidB}` : `${uidB}__${uidA}`;
}

export function computeNextFriendStreak(
  prevStreak: number,
  lastBothDate: string | undefined,
  todayStr: string,
  bothCheckedInToday: boolean
): { friendStreakDays: number; lastBothCheckedInDate?: string } {
  const safePrev = Math.max(0, Math.round(prevStreak));
  if (!bothCheckedInToday) {
    return {
      friendStreakDays: safePrev,
      lastBothCheckedInDate: lastBothDate,
    };
  }
  if (lastBothDate === todayStr) {
    return {
      friendStreakDays: Math.max(1, safePrev),
      lastBothCheckedInDate: todayStr,
    };
  }
  if (lastBothDate && diffDays(lastBothDate, todayStr) === 1) {
    return {
      friendStreakDays: safePrev + 1,
      lastBothCheckedInDate: todayStr,
    };
  }
  return {
    friendStreakDays: 1,
    lastBothCheckedInDate: todayStr,
  };
}
