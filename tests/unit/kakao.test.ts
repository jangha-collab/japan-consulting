import { describe, expect, it } from 'vitest';
import { parseAuthCallback } from '../../src/auth/auth';

describe('kakao login callback', () => {
  it('reads tokens from the app callback fragment', () => {
    expect(parseAuthCallback('com.mclavis.carecam://login-callback#access_token=a1&refresh_token=r1&expires_in=3600')).toEqual({
      accessToken: 'a1',
      refreshToken: 'r1',
    });
  });
  it('reports errors such as a cancelled login', () => {
    expect(parseAuthCallback('com.mclavis.carecam://login-callback?error=access_denied&error_description=User%20cancelled')).toEqual({
      error: 'User cancelled',
    });
  });
  it('ignores unrelated links', () => {
    expect(parseAuthCallback('com.mclavis.carecam://login-callback')).toBeNull();
  });
});
