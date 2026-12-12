import { describe, expect, it } from 'vitest';
import { parseQuickAdd } from '../src/lib/quickAddParser';

describe('quickAddParser', () => {
  it('parses count habit with daily frequency', () => {
    const r = parseQuickAdd('read 20 pages every day');
    expect(r.name).toBe('Read 20 pages');
    expect(r.type).toBe('count');
    expect(r.target).toBe(20);
    expect(r.unit).toBe('pages');
    expect(r.frequency.kind).toBe('daily');
  });

  it('parses weekday schedule and 12h reminder time', () => {
    const r = parseQuickAdd('run 5km mon wed fri 7am');
    expect(r.type).toBe('count');
    expect(r.target).toBe(5);
    expect(r.unit).toBe('km');
    expect(r.frequency).toEqual({ kind: 'weekdays', weekdays: [1, 3, 5] });
    expect(r.reminderTimes).toEqual(['07:00']);
    expect(r.timeBlock).toBe('morning');
  });

  it('parses timer habit with minutes and time', () => {
    const r = parseQuickAdd('meditate 15 min daily 6:30am');
    expect(r.type).toBe('timer');
    expect(r.target).toBe(900);
    expect(r.unit).toBe('min');
    expect(r.reminderTimes).toEqual(['06:30']);
  });

  it('parses glasses count', () => {
    const r = parseQuickAdd('water 8 glasses');
    expect(r.type).toBe('count');
    expect(r.target).toBe(8);
    expect(r.unit).toBe('glasses');
  });

  it('parses x per week', () => {
    const r = parseQuickAdd('stretch 3x a week');
    expect(r.frequency).toEqual({ kind: 'x_per_week', targetPerWeek: 3 });
  });

  it('detects quit habits', () => {
    const r = parseQuickAdd('no sugar daily');
    expect(r.isQuit).toBe(true);
    expect(r.frequency.kind).toBe('daily');
  });
});
