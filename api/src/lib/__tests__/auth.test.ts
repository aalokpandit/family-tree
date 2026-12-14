import { describe, expect, it } from 'vitest';
import { authorizeRequest, parseClientPrincipal } from '../auth';

function encodePrincipal(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
}

describe('parseClientPrincipal', () => {
  it('returns null for missing or malformed header', () => {
    expect(parseClientPrincipal(null)).toBeNull();
    expect(parseClientPrincipal('not-valid-base64-json!')).toBeNull();
  });

  it('decodes valid SWA client principal header', () => {
    const header = encodePrincipal({
      identityProvider: 'aad',
      userId: '123',
      userDetails: 'alice@example.com',
      userRoles: ['anonymous', 'authenticated', 'family'],
    });
    const result = parseClientPrincipal(header);
    expect(result).toEqual({
      identityProvider: 'aad',
      userId: '123',
      userDetails: 'alice@example.com',
      userRoles: ['anonymous', 'authenticated', 'family'],
    });
  });
});

describe('authorizeRequest', () => {
  it('returns 401 when principal header is missing in production', () => {
    const res = authorizeRequest(null, {});
    expect(res).toEqual({
      ok: false,
      status: 401,
      message: 'Authentication required',
    });
  });

  it('allows local anonymous dev bypass with editor role only when ALLOW_LOCAL_ANON_DEV=true and not Azure hosted', () => {
    const allowed = authorizeRequest(null, { ALLOW_LOCAL_ANON_DEV: 'true' }, { requireEditor: true });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.isLocalDevBypass).toBe(true);
      expect(allowed.principal.userRoles).toContain('editor');
    }

    const blockedOnAzure = authorizeRequest(null, {
      ALLOW_LOCAL_ANON_DEV: 'true',
      WEBSITE_SITE_NAME: 'my-swa-site',
    });
    expect(blockedOnAzure.ok).toBe(false);
    if (!blockedOnAzure.ok) {
      expect(blockedOnAzure.status).toBe(401);
    }
  });

  it('grants read access when principal has family or editor role', () => {
    const familyHeader = encodePrincipal({
      identityProvider: 'aad',
      userId: '1',
      userDetails: 'bob@outlook.com',
      userRoles: ['authenticated', 'family'],
    });
    expect(authorizeRequest(familyHeader, {}).ok).toBe(true);

    const editorHeader = encodePrincipal({
      identityProvider: 'github',
      userId: '2',
      userDetails: 'carol-dev',
      userRoles: ['authenticated', 'editor'],
    });
    expect(authorizeRequest(editorHeader, {}).ok).toBe(true);
  });

  it('returns 403 for authenticated user without family role or allowlist match', () => {
    const header = encodePrincipal({
      identityProvider: 'github',
      userId: '3',
      userDetails: 'stranger',
      userRoles: ['anonymous', 'authenticated'],
    });
    const res = authorizeRequest(header, { ALLOWED_USERS: 'github:trusted-cousin' });
    expect(res).toEqual({
      ok: false,
      status: 403,
      message: 'Access denied: account does not have family role permissions',
    });
  });

  it('grants access when authenticated user matches ALLOWED_USERS allowlist', () => {
    const header = encodePrincipal({
      identityProvider: 'github',
      userId: '4',
      userDetails: 'Trusted-Cousin',
      userRoles: ['authenticated'],
    });
    const res = authorizeRequest(header, {
      ALLOWED_USERS: 'aad:aunt@outlook.com, github:trusted-cousin',
    });
    expect(res.ok).toBe(true);
  });

  it('enforces editor role or ALLOWED_EDITORS when requireEditor is true', () => {
    const familyOnlyHeader = encodePrincipal({
      identityProvider: 'aad',
      userId: '5',
      userDetails: 'reader@outlook.com',
      userRoles: ['authenticated', 'family'],
    });
    const denied = authorizeRequest(familyOnlyHeader, {}, { requireEditor: true });
    expect(denied).toEqual({
      ok: false,
      status: 403,
      message: 'Editor role required to modify the family tree',
    });

    const editorHeader = encodePrincipal({
      identityProvider: 'aad',
      userId: '6',
      userDetails: 'admin@outlook.com',
      userRoles: ['authenticated', 'family', 'editor'],
    });
    expect(authorizeRequest(editorHeader, {}, { requireEditor: true }).ok).toBe(true);

    expect(
      authorizeRequest(
        familyOnlyHeader,
        { ALLOWED_EDITORS: 'aad:reader@outlook.com' },
        { requireEditor: true },
      ).ok,
    ).toBe(true);
  });
});
