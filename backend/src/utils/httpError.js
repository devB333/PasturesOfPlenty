/**
 * An error that carries an HTTP status and a stable machine-readable code.
 * Throw it from controllers or services; the central error handler turns it
 * into the standard JSON error response.
 */
export class HttpError extends Error {
  /**
   * @param {number} status   HTTP status code, e.g. 404
   * @param {string} code     Stable identifier, e.g. 'NOT_FOUND'
   * @param {string} message  Human-readable explanation, safe to show clients
   * @param {unknown} [details] Optional extra context (e.g. validation issues)
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFound = (message = 'Resource not found.') =>
  new HttpError(404, 'NOT_FOUND', message);

export const badRequest = (message, details) =>
  new HttpError(400, 'BAD_REQUEST', message, details);

/**
 * A request that failed validation.
 * @param {Array<{ path: string, message: string }>} issues e.g. { path: 'body.text', message: '...' }
 */
export const validationError = (issues) =>
  new HttpError(400, 'VALIDATION_ERROR', 'The request is not valid.', { issues });
