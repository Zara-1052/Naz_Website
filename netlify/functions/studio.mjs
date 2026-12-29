// netlify/functions/studio.mjs
import { getStore } from '@netlify/blobs';
import { getUser } from '@netlify/identity';
import { serveStudio } from '../../studio/service.mjs';

export default async function handler(request) {
  // Preview deploys share site storage. Authorize one explicit host only.
  if (new URL(request.url).host !== process.env.NAZ_STUDIO_HOST) {
    if (request.method === 'GET' && !new URL(request.url).search) {
      return Response.json({items: [], revision: ''});
    }
    return new Response('Studio is not enabled here.', { status: 503 });
  }
  const store = getStore({ name: 'naz-publications', consistency: 'strong' });
  return serveStudio(request, store, getUser);
}
