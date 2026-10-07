import { describe, expect, it } from 'vitest';
import { maskEmail } from '../../src/auth/auth';

describe('find-ID email hint', () => {
  it('masks the local part but keeps the domain', () => {
    expect(maskEmail('carecam@mclavis.com')).toBe('ca*****@mclavis.com');
    expect(maskEmail('ab@x.com')).toBe('a*@x.com');
    expect(maskEmail('a@x.com')).toBe('a*@x.com');
    expect(maskEmail('not-an-email')).toBe('not-an-email');
  });
});
