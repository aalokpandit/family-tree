import { app, type HttpRequest, type HttpResponseInit } from '@azure/functions';
import { authorizeRequest } from '../lib/auth';

export async function healthHandler(request: HttpRequest): Promise<HttpResponseInit> {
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

  const dataSource = process.env.BLOB_CONNECTION_STRING?.trim() ? 'blob' : 'local';
  return {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
    body: JSON.stringify({
      status: 'ok',
      dataSource,
      user: auth.principal.userDetails,
      roles: auth.principal.userRoles,
    }),
  };
}

app.http('health', {
  route: 'health',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: healthHandler,
});
