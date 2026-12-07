import type { Completion, CompletionStatus, Habit } from '../types/habitat';

const STATUS_RANK: Record<CompletionStatus, number> = {
  completed: 4,
  partial: 3,
  skipped: 2,
  missed: 1,
};

export interface DedupeMigrationPlan {
  canonicalHabits: Habit[];
  tombstoneHabits: Habit[];
  upsertedCompletions: Completion[];
  tombstoneCompletionIds: string[];
  mergedHabitPairs: number;
  mergedCompletionCount: number;
}

/**
 * Merges two completions belonging to the same logical (canonicalHabitId, date)
 * without losing numeric progress, checklist items, or distinct notes.
 */
export function mergeCompletionRecords(
  canonicalHabitId: string,
  a: Completion,
  b: Completion
): Completion {
  const rankA = STATUS_RANK[a.status] ?? 0;
  const rankB = STATUS_RANK[b.status] ?? 0;
  const primary =
    rankA !== rankB
      ? rankA > rankB
        ? a
        : b
      : (a.updatedAt ?? 0) >= (b.updatedAt ?? 0)
        ? a
        : b;
  const secondary = primary === a ? b : a;

  const checkedUnion = Array.from(
    new Set([
      ...(a.checkedItemIds ?? []),
      ...(b.checkedItemIds ?? []),
    ])
  );

  const notes = [primary.note?.trim(), secondary.note?.trim()].filter(
    (n): n is string => Boolean(n)
  );
  const uniqueNotes = Array.from(new Set(notes));

  return {
    id: `${canonicalHabitId}_${primary.date}`,
    habitId: canonicalHabitId,
    date: primary.date,
    status: primary.status,
    value: Math.max(a.value ?? 0, b.value ?? 0),
    checkedItemIds: checkedUnion.length > 0 ? checkedUnion : undefined,
    note: uniqueNotes.length > 0 ? uniqueNotes.join(' | ') : undefined,
    mood: primary.mood ?? secondary.mood,
    updatedAt: Math.max(a.updatedAt ?? 0, b.updatedAt ?? 0, Date.now()),
  };
}

/**
 * One-time safe deduplication planner for duplicate habits (created by multi-device
 * starter-seed races) and mis-keyed completion documents. Never drops completion data.
 */
export function buildDedupeMigrationPlan(
  habits: Habit[],
  completions: Completion[],
  now = Date.now()
): DedupeMigrationPlan {
  const active = habits.filter((h) => !h.deletedAt);
  const bySignature = new Map<string, Habit[]>();

  for (const h of active) {
    const sig = `${h.name.trim().toLowerCase()}::${h.category.trim().toLowerCase()}::${h.type}::${Boolean(h.isQuit)}`;
    const group = bySignature.get(sig) ?? [];
    group.push(h);
    bySignature.set(sig, group);
  }

  const remapHabitId = new Map<string, string>();
  const tombstoneHabits: Habit[] = [];
  const canonicalHabits: Habit[] = [];

  for (const group of bySignature.values()) {
    group.sort((a, b) => {
      const diff = (a.createdAt || 0) - (b.createdAt || 0);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });
    const canonical = group[0];
    canonicalHabits.push(canonical);
    for (let i = 1; i < group.length; i++) {
      const dup = group[i];
      remapHabitId.set(dup.id, canonical.id);
      tombstoneHabits.push({
        ...dup,
        archived: true,
        deletedAt: now,
        updatedAt: now,
      });
    }
  }

  const canonicalCompletions = new Map<string, Completion>();
  const tombstoneCompletionIds = new Set<string>();
  const touchedKeys = new Set<string>();

  for (const comp of completions) {
    if (comp.deletedAt) continue;
    const targetHabitId = remapHabitId.get(comp.habitId) ?? comp.habitId;
    const targetId = `${targetHabitId}_${comp.date}`;

    if (comp.id !== targetId) {
      tombstoneCompletionIds.add(comp.id);
      touchedKeys.add(targetId);
    }

    const normalized: Completion = {
      ...comp,
      id: targetId,
      habitId: targetHabitId,
    };

    const existing = canonicalCompletions.get(targetId);
    if (existing) {
      canonicalCompletions.set(
        targetId,
        mergeCompletionRecords(targetHabitId, existing, normalized)
      );
      touchedKeys.add(targetId);
    } else {
      canonicalCompletions.set(targetId, normalized);
    }
  }

  const upsertedCompletions: Completion[] = [];
  for (const key of touchedKeys) {
    const entry = canonicalCompletions.get(key);
    if (entry) upsertedCompletions.push(entry);
  }

  return {
    canonicalHabits,
    tombstoneHabits,
    upsertedCompletions,
    tombstoneCompletionIds: Array.from(tombstoneCompletionIds),
    mergedHabitPairs: tombstoneHabits.length,
    mergedCompletionCount: upsertedCompletions.length,
  };
}
