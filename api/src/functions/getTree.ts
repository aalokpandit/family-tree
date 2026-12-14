import { app, type HttpRequest, type HttpResponseInit, type InvocationContext } from '@azure/functions';
import { authorizeRequest } from '../lib/auth';
import { readFamilyTree, TreeStorageError } from '../lib/blobStore';

export async function getTreeHandler(
  request: HttpRequest,
  context: InvocationContext,
): Promise<HttpResponseInit> {
  const auth = authorizeRequest(request.headers.get('x-ms-client-principal'), process.env);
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

  try {
    const result = await readFamilyTree(process.env);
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
      body: result.body,
    };
  } catch (err: unknown) {
    if (err instanceof TreeStorageError) {
      context.warn(`getTree storage error (${err.statusCode}): ${err.message}`);
      return {
        status: err.statusCode,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'private, no-store',
        },
        body: JSON.stringify({ error: err.message }),
      };
    }

    context.error('Unexpected error in getTree:', err);
    return {
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
      },
      body: JSON.stringify({ error: 'Internal server error while loading family tree.' }),
    };
  }
}

app.http('getTree', {
  route: 'tree',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: getTreeHandler,
});
