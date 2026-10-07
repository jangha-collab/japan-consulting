import { describe, expect, it } from 'vitest';
import { decideBack } from '../../src/native/backButton';

describe('android back button', () => {
  it('goes to the record tab from other tabs', () => {
    expect(decideBack('library', 0, 10_000)).toBe('home');
  });
  it('warns on the first press and exits on a second press within 2 seconds', () => {
    expect(decideBack('', 0, 10_000)).toBe('warn');
    expect(decideBack('', 10_000, 11_500)).toBe('exit');
    expect(decideBack('', 10_000, 12_500)).toBe('warn');
  });
});
