import { addDays } from './dates';
import { ACHIEVEMENTS } from './achievements';
import { computeHabitStats, isHabitScheduledOnDate } from './streaks';
import type {
  Completion,
  EffortTier,
  Habit,
  MoodTag,
  SkipReason,
  UnlockedAchievement,
} from '../types/habitat';

export type CompanionMood = 'thriving' | 'steady' | 'resting' | 'dormant';

export interface CompanionState {
  mood: CompanionMood;
  label: string;
  line: string;
}

export interface LifePillarStat {
  category: string;
  habitCount: number;
  totalCompletions: number;
  xp: number;
  avgStrength: number;
  sharePct: number;
}

export interface ProfileFeedItem {
  id: string;
  kind: 'achievement' | 'check_in' | 'skip';
  date: string;
  sortTs: number;
  title: string;
  detail: string;
  xp: number;
  tier?: EffortTier;
  mood?: MoodTag;
  skipReason?: SkipReason;
}

export interface ProfileSummary {
  totalXp: number;
  level: number;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  levelProgressPct: number;
  rankCode: string;
  rankTitle: string;
  companion: CompanionState;
  pillars: LifePillarStat[];
  totalCompletions: number;
  activeHabitsCount: number;
  bestAllTimeStreak: number;
  currentBestStreak: number;
  bestStreakHabitName: string | null;
  avgStrength: number;
  rate7d: number;
  rate30d: number;
  perfectDays30d: number;
  eliteCount: number;
  miniSavesCount: number;
  memberSince: string;
  recentFeed: ProfileFeedItem[];
}

export function getPrestigeRank(level: number): { code: string; title: string } {
  if (level >= 17) return { code: 'S', title: 'MAINFRAME' };
  if (level >= 12) return { code: 'A', title: 'SENTINEL' };
  if (level >= 8) return { code: 'B', title: 'ARCHITECT' };
  if (level >= 5) return { code: 'C', title: 'OPERATOR' };
  if (level >= 3) return { code: 'D', title: 'RESIDENT' };
  return { code: 'E', title: 'INITIATE' };
}

export function getCompanionState(rate7d: number): CompanionState {
  if (rate7d >= 80) {
    return {
      mood: 'thriving',
      label: 'SIGNAL CRISP',
      line: 'hallway lights steady. momentum is holding.',
    };
  }
  if (rate7d >= 50) {
    return {
      mood: 'steady',
      label: 'CIRCUIT WARM',
      line: 'hum consistent. keep the rhythm light.',
    };
  }
  if (rate7d >= 20) {
    return {
      mood: 'resting',
      label: 'LOW-POWER IDLE',
      line: 'one small check-in wakes the bus.',
    };
  }
  return {
    mood: 'dormant',
    label: 'STANDBY',
    line: 'screen dimmed. waiting for your next signal.',
  };
}

function completionXp(c: Completion): number {
  if (c.status === 'completed') {
    if (c.effortTier === 'elite') return 30;
    if (c.effortTier === 'mini') return 12;
    return 20;
  }
  if (c.status === 'partial') return 8;
  return 0;
}

export function computeProfileSummary(
  habits: Habit[],
  completions: Record<string, Completion>,
  unlockedAchievements: UnlockedAchievement[],
  todayStr: string,
  weekStartsOn: 0 | 1 = 1
): ProfileSummary {
  const activeHabits = habits.filter((h) => !h.archived && !h.trashedAt && !h.deletedAt);
  const habitById = new Map<string, Habit>();
  for (const h of habits) {
    if (!h.deletedAt) habitById.set(h.id, h);
  }

  let totalCompletions = 0;
  let eliteCount = 0;
  let miniSavesCount = 0;
  let completionXpTotal = 0;

  const xpByHabit = new Map<string, number>();
  const countByHabit = new Map<string, number>();

  for (const c of Object.values(completions)) {
    if (c.deletedAt) continue;
    const xp = completionXp(c);
    completionXpTotal += xp;
    xpByHabit.set(c.habitId, (xpByHabit.get(c.habitId) ?? 0) + xp);

    if (c.status === 'completed') {
      totalCompletions += 1;
      countByHabit.set(c.habitId, (countByHabit.get(c.habitId) ?? 0) + 1);
      if (c.effortTier === 'elite') eliteCount += 1;
      if (c.effortTier === 'mini') miniSavesCount += 1;
    }
  }

  const achievementXpTotal = unlockedAchievements.length * 75;
  const totalXp = completionXpTotal + achievementXpTotal;
  const level = Math.floor(Math.sqrt(totalXp / 50)) + 1;
  const currentLevelFloorXp = 50 * (level - 1) * (level - 1);
  const nextLevelXp = 50 * level * level;
  const xpIntoLevel = Math.max(0, totalXp - currentLevelFloorXp);
  const xpForNextLevel = Math.max(50, nextLevelXp - currentLevelFloorXp);
  const levelProgressPct = Math.min(
    100,
    Math.round((xpIntoLevel / xpForNextLevel) * 100)
  );
  const rank = getPrestigeRank(level);

  let bestAllTimeStreak = 0;
  let currentBestStreak = 0;
  let bestStreakHabitName: string | null = null;
  let strengthSum = 0;
  let memberSince = todayStr;

  const statsMap = new Map<string, ReturnType<typeof computeHabitStats>>();
  for (const h of habits) {
    if (!h.deletedAt && h.startDate < memberSince) {
      memberSince = h.startDate;
    }
  }

  for (const h of activeHabits) {
    const st = computeHabitStats(h, completions, todayStr, weekStartsOn);
    statsMap.set(h.id, st);
    strengthSum += st.habitStrength;
    if (st.longestStreak >= bestAllTimeStreak) {
      bestAllTimeStreak = st.longestStreak;
      bestStreakHabitName = h.name;
    }
    if (st.currentStreak > currentBestStreak) {
      currentBestStreak = st.currentStreak;
    }
  }

  const avgStrength =
    activeHabits.length > 0 ? Math.round(strengthSum / activeHabits.length) : 0;

  let sched7 = 0;
  let done7 = 0;
  let sched30 = 0;
  let done30 = 0;
  let perfectDays30d = 0;

  for (let i = 0; i < 30; i++) {
    const d = addDays(todayStr, -i);
    let daySched = 0;
    let dayDone = 0;
    for (const h of activeHabits) {
      if (isHabitScheduledOnDate(h, d)) {
        daySched += 1;
        if (completions[`${h.id}_${d}`]?.status === 'completed') {
          dayDone += 1;
        }
      }
    }
    sched30 += daySched;
    done30 += dayDone;
    if (i < 7) {
      sched7 += daySched;
      done7 += dayDone;
    }
    if (daySched > 0 && dayDone === daySched) {
      perfectDays30d += 1;
    }
  }

  const rate7d = sched7 > 0 ? Math.round((done7 / sched7) * 100) : 0;
  const rate30d = sched30 > 0 ? Math.round((done30 / sched30) * 100) : 0;
  const companion = getCompanionState(rate7d);

  // Life Pillars grouped by category
  const pillarMap = new Map<
    string,
    { habitCount: number; totalCompletions: number; xp: number; strSum: number }
  >();
  for (const h of activeHabits) {
    const cat = h.category.trim() || 'General';
    const cur = pillarMap.get(cat) ?? {
      habitCount: 0,
      totalCompletions: 0,
      xp: 0,
      strSum: 0,
    };
    cur.habitCount += 1;
    cur.totalCompletions += countByHabit.get(h.id) ?? 0;
    cur.xp += xpByHabit.get(h.id) ?? 0;
    cur.strSum += statsMap.get(h.id)?.habitStrength ?? 0;
    pillarMap.set(cat, cur);
  }
  const totalPillarXp = Array.from(pillarMap.values()).reduce((s, v) => s + v.xp, 0);
  const pillars: LifePillarStat[] = Array.from(pillarMap.entries())
    .map(([category, v]) => ({
      category,
      habitCount: v.habitCount,
      totalCompletions: v.totalCompletions,
      xp: v.xp,
      avgStrength: v.habitCount > 0 ? Math.round(v.strSum / v.habitCount) : 0,
      sharePct: totalPillarXp > 0 ? Math.round((v.xp / totalPillarXp) * 100) : 0,
    }))
    .sort((a, b) => b.xp - a.xp || b.avgStrength - a.avgStrength || a.category.localeCompare(b.category));

  // Recent feed combining unlocked achievements & check-ins
  const achLookup = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
  const feed: ProfileFeedItem[] = [];
  for (const u of unlockedAchievements) {
    const def = achLookup.get(u.id);
    if (!def) continue;
    const dt = new Date(u.unlockedAt);
    const ymd = Number.isFinite(dt.getTime())
      ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
      : todayStr;
    feed.push({
      id: `ach_${u.id}`,
      kind: 'achievement',
      date: ymd,
      sortTs: u.unlockedAt,
      title: `Badge Unlocked: ${def.title}`,
      detail: def.description,
      xp: 75,
    });
  }

  for (const c of Object.values(completions)) {
    if (c.deletedAt) continue;
    if (c.status !== 'completed' && c.status !== 'skipped') continue;
    const h = habitById.get(c.habitId);
    const name = h?.name ?? 'Habit';
    const notePart = c.note?.trim() ? ` — "${c.note.trim()}"` : '';
    const tierPart = c.effortTier ? ` [${c.effortTier}]` : '';
    const moodPart = c.mood ? ` · ${c.mood}` : '';
    if (c.status === 'skipped') {
      feed.push({
        id: `comp_${c.id}`,
        kind: 'skip',
        date: c.date,
        sortTs: c.updatedAt,
        title: `Skipped ${name}`,
        detail: `${c.skipReason ?? 'rest'}${moodPart}${notePart}`,
        xp: 0,
        mood: c.mood,
        skipReason: c.skipReason,
      });
    } else {
      feed.push({
        id: `comp_${c.id}`,
        kind: 'check_in',
        date: c.date,
        sortTs: c.updatedAt,
        title: `Completed ${name}${tierPart}`,
        detail: `${c.date}${moodPart}${notePart}`,
        xp: completionXp(c),
        tier: c.effortTier,
        mood: c.mood,
      });
    }
  }

  feed.sort((a, b) => b.sortTs - a.sortTs || b.date.localeCompare(a.date));

  return {
    totalXp,
    level,
    currentLevelFloorXp,
    nextLevelXp,
    xpIntoLevel,
    xpForNextLevel,
    levelProgressPct,
    rankCode: rank.code,
    rankTitle: rank.title,
    companion,
    pillars,
    totalCompletions,
    activeHabitsCount: activeHabits.length,
    bestAllTimeStreak,
    currentBestStreak,
    bestStreakHabitName,
    avgStrength,
    rate7d,
    rate30d,
    perfectDays30d,
    eliteCount,
    miniSavesCount,
    memberSince,
    recentFeed: feed.slice(0, 12),
  };
}

export interface ProfileCardExportParams {
  displayName: string;
  handle: string;
  identityStatement: string;
  todayStr: string;
  summary: ProfileSummary;
  avatarImageUrl?: string;
}

/**
 * Renders a theme-faithful 640x360 retro ID card PNG reading active CSS theme tokens.
 */
export function exportProfileCardPNG(params: ProfileCardExportParams): void {
  const {
    displayName,
    handle,
    identityStatement,
    todayStr,
    summary,
    avatarImageUrl,
  } = params;
  const styles = getComputedStyle(document.documentElement);
  const bgWindow = styles.getPropertyValue('--bg-window').trim() || '#c0c0c0';
  const bgWell = styles.getPropertyValue('--bg-well').trim() || '#dfdfdf';
  const titleBg = styles.getPropertyValue('--title-start').trim() || '#000080';
  const titleFg = styles.getPropertyValue('--title-text').trim() || '#ffffff';
  const textPrimary = styles.getPropertyValue('--text-primary').trim() || '#111111';
  const textMuted = styles.getPropertyValue('--text-muted').trim() || '#555555';
  const accent = styles.getPropertyValue('--ui-accent').trim() || '#000080';
  const borderDark = styles.getPropertyValue('--border-dark').trim() || '#000000';

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const finalize = (avatarImg?: HTMLImageElement) => {
    // Outer window frame
    ctx.fillStyle = bgWindow;
    ctx.fillRect(0, 0, 640, 360);
    ctx.strokeStyle = borderDark;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 636, 356);

    // Title bar
    ctx.fillStyle = titleBg;
    ctx.fillRect(8, 8, 624, 34);
    ctx.fillStyle = titleFg;
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`USER.PRO — HABITAT.EXE RESIDENT CARD`, 18, 30);
    ctx.fillText(todayStr, 520, 30);

    // Optional pixelated avatar box on the left
    const textX = avatarImg ? 92 : 24;
    if (avatarImg) {
      ctx.fillStyle = bgWell;
      ctx.fillRect(24, 54, 56, 56);
      ctx.strokeStyle = borderDark;
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 54, 56, 56);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(avatarImg, 26, 56, 52, 52);
    }

    // Identity header
    ctx.fillStyle = textPrimary;
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(displayName.slice(0, 24), textX, 82);
    ctx.fillStyle = textMuted;
    ctx.font = '14px monospace';
    ctx.fillText(
      `${handle}  ·  LV ${summary.level} [${summary.rankCode} · ${summary.rankTitle}]  ·  ${summary.totalXp} XP`,
      textX,
      106
    );

  // Identity statement box
  ctx.fillStyle = bgWell;
  ctx.fillRect(24, 122, 592, 46);
  ctx.strokeStyle = borderDark;
  ctx.lineWidth = 1;
  ctx.strokeRect(24, 122, 592, 46);
  ctx.fillStyle = textPrimary;
  ctx.font = '14px monospace';
  const stmt = identityStatement
    ? `"${identityStatement.slice(0, 66)}"`
    : `"${summary.companion.line}"`;
  ctx.fillText(stmt, 36, 150);

  // XP progress bar
  ctx.fillStyle = bgWell;
  ctx.fillRect(24, 184, 592, 18);
  ctx.fillStyle = accent;
  const barW = Math.max(8, Math.round((summary.levelProgressPct / 100) * 584));
  ctx.fillRect(28, 188, barW, 10);

  // 4 stat tiles
  const stats = [
    { label: 'ALL-TIME LOGS', value: String(summary.totalCompletions) },
    { label: 'BEST STREAK', value: `${summary.bestAllTimeStreak}d` },
    { label: 'AVG STRENGTH', value: `${summary.avgStrength}%` },
    { label: '30D RATE', value: `${summary.rate30d}%` },
  ];
  stats.forEach((st, idx) => {
    const x = 24 + idx * 150;
    ctx.fillStyle = bgWell;
    ctx.fillRect(x, 220, 142, 74);
    ctx.strokeStyle = borderDark;
    ctx.strokeRect(x, 220, 142, 74);
    ctx.fillStyle = textMuted;
    ctx.font = 'bold 11px monospace';
    ctx.fillText(st.label, x + 10, 242);
    ctx.fillStyle = textPrimary;
    ctx.font = 'bold 26px monospace';
    ctx.fillText(st.value, x + 10, 278);
  });

  // Footer
  ctx.fillStyle = textMuted;
  ctx.font = '12px monospace';
  ctx.fillText(
    `SIGNAL: ${summary.companion.label} (${summary.rate7d}% 7D) · MEMBER SINCE ${summary.memberSince}`,
    24,
    334
  );

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `habitat-profile-${todayStr}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };

  if (avatarImageUrl) {
    const img = new Image();
    img.onload = () => finalize(img);
    img.onerror = () => finalize();
    img.src = avatarImageUrl;
  } else {
    finalize();
  }
}
