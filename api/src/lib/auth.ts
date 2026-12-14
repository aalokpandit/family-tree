export interface ClientPrincipal {
  identityProvider: string;
  userId: string;
  userDetails: string;
  userRoles: string[];
}

export type AuthResult =
  | {
      ok: true;
      principal: ClientPrincipal;
      isLocalDevBypass: boolean;
    }
  | {
      ok: false;
      status: 401 | 403;
      message: string;
    };

export interface AuthorizeOptions {
  requireEditor?: boolean;
}

const VIEWER_ROLES = new Set(['family', 'editor']);
const EDITOR_ROLES = new Set(['editor']);

export function parseClientPrincipal(headerValue: string | null | undefined): ClientPrincipal | null {
  if (!headerValue) {
    return null;
  }
  try {
    const decoded = Buffer.from(headerValue, 'base64').toString('utf8');
    const parsed = JSON.parse(decoded) as Partial<ClientPrincipal>;
    if (
      typeof parsed.identityProvider !== 'string' ||
      typeof parsed.userDetails !== 'string' ||
      !Array.isArray(parsed.userRoles)
    ) {
      return null;
    }
    return {
      identityProvider: parsed.identityProvider,
      userId: typeof parsed.userId === 'string' ? parsed.userId : '',
      userDetails: parsed.userDetails,
      userRoles: parsed.userRoles.filter((role): role is string => typeof role === 'string'),
    };
  } catch {
    return null;
  }
}

function parseAllowlist(rawAllowlist: string | undefined): Set<string> {
  if (!rawAllowlist) {
    return new Set();
  }
  return new Set(
    rawAllowlist
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.length > 0),
  );
}

export function authorizeRequest(
  principalHeader: string | null | undefined,
  env: NodeJS.ProcessEnv,
  options?: AuthorizeOptions,
): AuthResult {
  const isAzureHosted = Boolean(env.WEBSITE_SITE_NAME);
  const requireEditor = options?.requireEditor ?? false;

  if (!principalHeader) {
    if (!isAzureHosted && env.ALLOW_LOCAL_ANON_DEV === 'true') {
      return {
        ok: true,
        isLocalDevBypass: true,
        principal: {
          identityProvider: 'local-dev',
          userId: 'local-dev-user',
          userDetails: 'local-dev',
          userRoles: ['authenticated', 'family', 'editor'],
        },
      };
    }
    return {
      ok: false,
      status: 401,
      message: 'Authentication required',
    };
  }

  const principal = parseClientPrincipal(principalHeader);
  if (!principal) {
    return {
      ok: false,
      status: 401,
      message: 'Invalid authentication principal',
    };
  }

  const normalizedRoles = principal.userRoles.map((r) => r.toLowerCase());
  const isAuthenticated = normalizedRoles.includes('authenticated');
  const userKey = `${principal.identityProvider}:${principal.userDetails}`.toLowerCase();

  if (requireEditor) {
    const hasEditorRole = normalizedRoles.some((role) => EDITOR_ROLES.has(role));
    if (hasEditorRole) {
      return {
        ok: true,
        principal,
        isLocalDevBypass: false,
      };
    }
    const editorAllowlist = parseAllowlist(env.ALLOWED_EDITORS);
    if (isAuthenticated && editorAllowlist.has(userKey)) {
      return {
        ok: true,
        principal,
        isLocalDevBypass: false,
      };
    }
    return {
      ok: false,
      status: 403,
      message: 'Editor role required to modify the family tree',
    };
  }

  const hasViewerRole = normalizedRoles.some((role) => VIEWER_ROLES.has(role));
  if (hasViewerRole) {
    return {
      ok: true,
      principal,
      isLocalDevBypass: false,
    };
  }

  const allowlist = parseAllowlist(env.ALLOWED_USERS);
  if (isAuthenticated && allowlist.has(userKey)) {
    return {
      ok: true,
      principal,
      isLocalDevBypass: false,
    };
  }

  return {
    ok: false,
    status: 403,
    message: 'Access denied: account does not have family role permissions',
  };
}
