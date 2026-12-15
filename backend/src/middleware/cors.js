// Minimal CORS support. Only browsers enforce CORS, so this matters for the
// Expo web build; native iOS/Android requests ignore these headers.
// Hand-written (rather than the `cors` package) because the API needs only an
// origin allow-list and preflight handling.

/**
 * @param {string[]} allowedOrigins Exact origins, or ['*'] to allow any.
 */
export function cors(allowedOrigins) {
  const allowAny = allowedOrigins.includes('*');

  return (req, res, next) => {
    const origin = req.get('Origin');

    if (origin && (allowAny || allowedOrigins.includes(origin))) {
      res.set('Access-Control-Allow-Origin', allowAny ? '*' : origin);
      res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type');
      if (!allowAny) res.vary('Origin');
    }

    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  };
}
