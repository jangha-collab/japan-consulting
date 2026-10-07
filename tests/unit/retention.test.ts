import { describe, expect, it } from 'vitest';
import { selectExpired, selectExpiringSoon } from '../../src/storage/retention';
import { clampRetention } from '../../src/storage/settings';

const DAY = 86_400_000;
const now = Date.UTC(2026, 9, 7);

describe('retention', () => {
  const segs = [
    { id: 'old', start: now - 8 * DAY, protected: false },
    { id: 'oldProtected', start: now - 30 * DAY, protected: true },
    { id: 'twoDays', start: now - 2 * DAY - 1, protected: false },
    { id: 'fresh', start: now - 3600_000, protected: false },
  ];

  it('deletes only unprotected segments past the retention period', () => {
    expect(selectExpired(segs, 7, now).map((s) => s.id)).toEqual(['old']);
    expect(selectExpired(segs, 2, now).map((s) => s.id)).toEqual(['old', 'twoDays']);
    expect(selectExpired(segs, 1, now).map((s) => s.id)).toEqual(['old', 'twoDays']);
  });

  it('warns about segments expiring within a day', () => {
    expect(selectExpiringSoon(segs, 3, now).map((s) => s.id)).toEqual(['twoDays']);
    expect(selectExpiringSoon(segs, 1, now).map((s) => s.id)).toEqual(['fresh']);
  });

  it('clamps retention to 1~7 days', () => {
    expect(clampRetention(0)).toBe(1);
    expect(clampRetention(10)).toBe(7);
    expect(clampRetention(3.4)).toBe(3);
  });
});
