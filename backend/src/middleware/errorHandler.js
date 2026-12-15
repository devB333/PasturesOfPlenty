import { HttpError } from '../utils/httpError.js';
import { sendError } from '../utils/apiResponse.js';

/** Catch-all for requests that matched no route. */
export function notFoundHandler(req, res) {
  sendError(res, 404, 'NOT_FOUND', `No route for ${req.method} ${req.originalUrl}.`);
}

/**
 * Central error handler: every error thrown in a route, controller, service,
 * or middleware ends up here and is converted to the standard error response.
 * Express identifies error handlers by their four-argument signature, so
 * `next` must stay in the parameter list even though it is unused.
 */
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    sendError(res, err.status, err.code, err.message, err.details);
    return;
  }

  // Errors raised by express.json() for malformed or oversized bodies.
  if (err?.type === 'entity.parse.failed') {
    sendError(res, 400, 'INVALID_JSON', 'Request body is not valid JSON.');
    return;
  }
  if (err?.type === 'entity.too.large') {
    sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.');
    return;
  }

  // Anything else is unexpected: log it, but never leak internals to clients.
  console.error('[error]', err);
  sendError(res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
}
