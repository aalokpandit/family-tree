import type { AuthUser, FamilyTreeData } from '../types/familyTree';

export interface TreeFetchResult {
  data: FamilyTreeData;
  etag: string | null;
}

export async function fetchFamilyTree(): Promise<TreeFetchResult> {
  const response = await fetch('/api/tree', {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    window.location.assign('/login.html');
    throw new Error('Authentication required');
  }

  if (response.status === 403) {
    window.location.assign('/unauthorized.html');
    throw new Error('Access denied');
  }

  if (!response.ok) {
    let detail = `Failed to load family tree (${response.status})`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody.error) {
        detail = errBody.error;
      }
    } catch {
      // Ignore non-JSON error payloads
    }
    throw new Error(detail);
  }

  const data = (await response.json()) as FamilyTreeData;
  const etag = response.headers.get('ETag');
  return { data, etag };
}

interface SwaAuthMeResponse {
  clientPrincipal: {
    identityProvider: string;
    userId: string;
    userDetails: string;
    userRoles: string[];
  } | null;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const response = await fetch('/.auth/me', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!response.ok) {
      return null;
    }
    const payload = (await response.json()) as SwaAuthMeResponse;
    if (!payload.clientPrincipal) {
      return null;
    }
    const roles = payload.clientPrincipal.userRoles ?? [];
    return {
      userDetails: payload.clientPrincipal.userDetails,
      identityProvider: payload.clientPrincipal.identityProvider,
      userRoles: roles,
      canEdit: roles.includes('editor'),
    };
  } catch {
    return null;
  }
}
