import { describe, expect, it } from 'vitest';
import { FieldValue, serverTimestamp, Timestamp } from 'firebase/firestore';
import { stripUndefined } from '../src/lib/sync';

describe('stripUndefined', () => {
  it('preserves Firestore FieldValue (serverTimestamp), Timestamp, and Date instances', () => {
    const ts = serverTimestamp();
    const concreteTs = Timestamp.fromMillis(1700000000000);
    const date = new Date('2026-12-06T00:00:00.000Z');

    const cleaned = stripUndefined({
      id: 'hab_1',
      note: undefined,
      updatedAt: ts,
      createdAt: concreteTs,
      occurredAt: date,
      nested: {
        keep: 42,
        drop: undefined,
      },
      items: ['a', undefined, { x: 1, y: undefined }],
    });

    expect(cleaned.updatedAt).toBe(ts);
    expect(cleaned.updatedAt).toBeInstanceOf(FieldValue);
    expect(cleaned.createdAt).toBe(concreteTs);
    expect(cleaned.createdAt).toBeInstanceOf(Timestamp);
    expect(cleaned.occurredAt).toBe(date);
    expect(cleaned.occurredAt).toBeInstanceOf(Date);
    expect('note' in cleaned).toBe(false);
    expect(cleaned.nested).toEqual({ keep: 42 });
    expect(cleaned.items).toEqual(['a', { x: 1 }]);
  });
});
