// Serves the web build of the app and forwards /api requests to the Express
// backend through a private Cloudflare Tunnel.
//
// The API has no login of its own and can add and delete recipes, so every
// request, page or API, must carry the password (HTTP Basic auth, any user name).

const encoder = new TextEncoder();

async function sha256(text) {
  return crypto.subtle.digest('SHA-256', encoder.encode(text));
}

async function isAuthorized(request, password) {
  const [scheme, encoded] = (request.headers.get('Authorization') ?? '').split(' ');
  if (scheme.toLowerCase() !== 'basic' || !encoded) return false;

  let credentials;
  try {
    credentials = atob(encoded);
  } catch {
    return false;
  }
  const given = credentials.slice(credentials.indexOf(':') + 1);
  // Compare digests: equal lengths, and the time taken reveals nothing.
  return crypto.subtle.timingSafeEqual(await sha256(given), await sha256(password));
}

/** An error in the API's own envelope, so the app can show the message. */
function apiError(status, code, message) {
  return Response.json({ success: false, error: { code, message } }, { status });
}

async function forwardToApi(request, url, api) {
  const headers = new Headers(request.headers);
  headers.delete('Authorization'); // the password is for this Worker only

  try {
    return await api.fetch(
      new Request(`http://127.0.0.1:3000${url.pathname}${url.search}`, {
        method: request.method,
        headers,
        body: request.body,
      }),
    );
  } catch (err) {
    console.error('API unreachable:', err);
    return apiError(502, 'BACKEND_UNREACHABLE', 'The computer running the backend cannot be reached.');
  }
}

export default {
  async fetch(request, env) {
    // Refuse everything rather than run unprotected.
    if (!env.APP_PASSWORD) return new Response('APP_PASSWORD is not set.', { status: 503 });

    if (!(await isAuthorized(request, env.APP_PASSWORD))) {
      return new Response('Password required.', {
        status: 401,
        headers: { 'WWW-Authenticate': 'Basic realm="Grocery Finder", charset="UTF-8"' },
      });
    }

    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return forwardToApi(request, url, env.API);
    }
    return env.ASSETS.fetch(request);
  },
};
