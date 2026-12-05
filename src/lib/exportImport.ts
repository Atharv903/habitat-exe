import { saveCompletion, saveHabit, saveSettings } from './sync';
import type {
  Completion,
  CompletionStatus,
  Habit,
  UnlockedAchievement,
  UserSettings,
} from '../types/habitat';

export interface HabitatExportBundle {
  app: 'HABITAT.EXE';
  version: 1;
  exportedAt: string;
  habits: Habit[];
  completions: Completion[];
  settings: UserSettings;
  unlockedAchievements: UnlockedAchievement[];
}

function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportAsJSON(
  habits: Habit[],
  completions: Record<string, Completion>,
  settings: UserSettings,
  unlockedAchievements: UnlockedAchievement[]
): void {
  const bundle: HabitatExportBundle = {
    app: 'HABITAT.EXE',
    version: 1,
    exportedAt: new Date().toISOString(),
    habits,
    completions: Object.values(completions),
    settings,
    unlockedAchievements,
  };
  const dateTag = new Date().toISOString().slice(0, 10);
  downloadFile(
    `habitat-backup-${dateTag}.json`,
    JSON.stringify(bundle, null, 2),
    'application/json'
  );
}

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportAsCSV(
  habits: Habit[],
  completions: Record<string, Completion>
): void {
  const habitMap = new Map(habits.map((h) => [h.id, h]));
  const header = [
    'habitId',
    'habitName',
    'category',
    'date',
    'status',
    'value',
    'mood',
    'note',
  ].join(',');

  const rows = Object.values(completions)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((c) => {
      const h = habitMap.get(c.habitId);
      return [
        c.habitId,
        h?.name ?? 'Unknown Habit',
        h?.category ?? '',
        c.date,
        c.status,
        c.value,
        c.mood ?? '',
        c.note ?? '',
      ]
        .map(csvEscape)
        .join(',');
    });

  const dateTag = new Date().toISOString().slice(0, 10);
  downloadFile(
    `habitat-history-${dateTag}.csv`,
    [header, ...rows].join('\r\n'),
    'text/csv;charset=utf-8'
  );
}

export async function importFromJSON(
  text: string
): Promise<{ habitsCount: number; completionsCount: number }> {
  const parsed = JSON.parse(text) as Partial<HabitatExportBundle>;
  if (!parsed || !Array.isArray(parsed.habits)) {
    throw new Error('Invalid HABITAT.EXE JSON backup format.');
  }

  let habitsCount = 0;
  for (const h of parsed.habits) {
    if (!h?.id || !h?.name) continue;
    await saveHabit(h);
    habitsCount += 1;
  }

  let completionsCount = 0;
  if (Array.isArray(parsed.completions)) {
    for (const c of parsed.completions) {
      if (!c?.habitId || !c?.date) continue;
      await saveCompletion({
        ...c,
        id: `${c.habitId}_${c.date}`,
      });
      completionsCount += 1;
    }
  }

  if (parsed.settings && typeof parsed.settings === 'object') {
    await saveSettings(parsed.settings);
  }

  return { habitsCount, completionsCount };
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export async function importFromCSV(
  text: string,
  existingHabits: Habit[]
): Promise<{ habitsCount: number; completionsCount: number }> {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new Error('CSV file has no data rows.');
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name);

  const byId = new Map(existingHabits.map((h) => [h.id, h]));
  const byName = new Map(
    existingHabits.map((h) => [h.name.toLowerCase(), h])
  );

  let habitsCreated = 0;
  let completionsCount = 0;

  for (let r = 1; r < lines.length; r++) {
    const cols = parseCsvLine(lines[r]);
    const rawId = cols[idx('habitid')] ?? '';
    const rawName = (cols[idx('habitname')] ?? '').trim();
    const date = (cols[idx('date')] ?? '').trim();
    if (!date || (!rawId && !rawName)) continue;

    let habit = (rawId && byId.get(rawId)) || (rawName && byName.get(rawName.toLowerCase()));
    if (!habit) {
      const now = Date.now();
      habit = {
        id: rawId || `hab_${now}_${r}`,
        name: rawName || `Imported Habit ${r}`,
        icon: 'star',
        color: '#008080',
        category: cols[idx('category')] || 'Imported',
        description: '',
        type: 'boolean',
        isQuit: false,
        target: 1,
        unit: '',
        frequency: { kind: 'daily' },
        startDate: date,
        reminderTimes: [],
        graceDaysPerWeek: 0,
        sortOrder: existingHabits.length + habitsCreated,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      await saveHabit(habit);
      byId.set(habit.id, habit);
      byName.set(habit.name.toLowerCase(), habit);
      habitsCreated += 1;
    }

    const rawStatus = (cols[idx('status')] || 'completed').toLowerCase();
    const status: CompletionStatus =
      rawStatus === 'partial' || rawStatus === 'skipped' || rawStatus === 'missed'
        ? rawStatus
        : 'completed';

    const value = Number(cols[idx('value')]) || (status === 'completed' ? 1 : 0);
    const note = cols[idx('note')] || undefined;

    await saveCompletion({
      id: `${habit.id}_${date}`,
      habitId: habit.id,
      date,
      status,
      value,
      note,
      updatedAt: Date.now(),
    });
    completionsCount += 1;
  }

  return { habitsCount: habitsCreated, completionsCount };
}
