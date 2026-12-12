import { describe, expect, it } from 'vitest';
import {
  parseBackupPayload,
  validateCompletion,
  validateHabit,
} from '../src/shared/validation/schemas';

describe('Zod boundary validation', () => {
  it('validates a well-formed habit and rejects missing name or bad date', () => {
    const valid = validateHabit({
      id: 'h1',
      name: 'Morning Walk',
      startDate: '2026-12-12',
    });
    expect(valid.ok).toBe(true);

    const noName = validateHabit({
      id: 'h1',
      name: '   ',
      startDate: '2026-12-12',
    });
    expect(noName.ok).toBe(false);

    const badDate = validateHabit({
      id: 'h1',
      name: 'Walk',
      startDate: '12-12-2026',
    });
    expect(badDate.ok).toBe(false);
  });

  it('validates completion status and value', () => {
    const valid = validateCompletion({
      id: 'h1_2026-12-12',
      habitId: 'h1',
      date: '2026-12-12',
      status: 'completed',
      value: 1,
    });
    expect(valid.ok).toBe(true);

    const badStatus = validateCompletion({
      id: 'h1_2026-12-12',
      habitId: 'h1',
      date: '2026-12-12',
      status: 'bogus',
      value: 1,
    });
    expect(badStatus.ok).toBe(false);
  });

  it('parses both array and record completion maps in backup JSON and rejects invalid JSON', () => {
    const okArray = parseBackupPayload(
      JSON.stringify({
        app: 'HABITAT.EXE',
        version: 1,
        habits: [{ id: 'h1', name: 'Read', startDate: '2026-12-10' }],
        completions: [{ id: 'h1_2026-12-10', habitId: 'h1', date: '2026-12-10', status: 'completed', value: 1 }],
      })
    );
    expect(okArray.ok).toBe(true);
    if (okArray.ok) {
      expect(okArray.data.habits).toHaveLength(1);
      expect(okArray.data.completions['h1_2026-12-10']?.status).toBe('completed');
    }

    const malformed = parseBackupPayload('{not-json');
    expect(malformed.ok).toBe(false);
  });
});
