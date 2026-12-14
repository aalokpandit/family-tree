import { app, type HttpRequest, type HttpResponseInit, type InvocationContext } from '@azure/functions';
import { authorizeRequest } from '../lib/auth';
import { TreeStorageError, writeFamilyTree } from '../lib/blobStore';
import { validateFamilyTreeData } from '../lib/validateTree';

export async function updateTreeHandler(
  request: HttpRequest,
  context: InvocationContext,
): Promise<HttpResponseInit> {
  const auth = authorizeRequest(request.headers.get('x-ms-client-principal'), process.env, {
    requireEditor: true,
  });
  if (!auth.ok) {
    return {
      status: auth.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
      },
      body: JSON.stringify({ error: auth.message }),
    };
  }

  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return {
      status: 400,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
      },
      body: JSON.stringify({ error: 'Request body must be valid JSON.' }),
    };
  }

  const validation = validateFamilyTreeData(parsed);
  if (!validation.valid) {
    return {
      status: 400,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
      },
      body: JSON.stringify({
        error: 'Family tree validation failed.',
        details: validation.errors,
      }),
    };
  }

  const treeObj = parsed as { meta: { updatedAt?: string } };
  treeObj.meta.updatedAt = new Date().toISOString();
  const formattedBody = `${JSON.stringify(treeObj, null, 2)}\n`;
  const ifMatch = request.headers.get('if-match')?.trim() || undefined;

  try {
    const result = await writeFamilyTree(process.env, formattedBody, ifMatch);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    if (result.etag) {
      headers.ETag = result.etag;
    }

    return {
      status: 200,
      headers,
      body: JSON.stringify({
        ok: true,
        updatedAt: treeObj.meta.updatedAt,
        etag: result.etag ?? null,
      }),
    };
  } catch (err: unknown) {
    if (err instanceof TreeStorageError) {
      context.warn(`updateTree storage error (${err.statusCode}): ${err.message}`);
      return {
        status: err.statusCode,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'private, no-store',
        },
        body: JSON.stringify({ error: err.message }),
      };
    }

    context.error('Unexpected error in updateTree:', err);
    return {
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
      },
      body: JSON.stringify({ error: 'Internal server error while saving family tree.' }),
    };
  }
}

app.http('updateTree', {
  route: 'tree',
  methods: ['PUT'],
  authLevel: 'anonymous',
  handler: updateTreeHandler,
});
