import { validationError } from '../utils/httpError.js';

/**
 * Request validation middleware.
 *
 *   router.post('/', validate({ body: createRecipeBody }), controller.create);
 *
 * Each part of the request (`body`, `query`, `params`) is checked by a validator from
 * src/validators/: a plain function
 *
 *   (input) => { value, issues: [{ path, message }] }
 *
 * where `value` is the cleaned input (trimmed strings, defaults applied,
 * unknown fields dropped) and `issues` lists everything wrong with it.
 *
 * On success the cleaned values are placed on `req.validated`, and
 * controllers read only from there, never from `req.body`, `req.query`, or
 * `req.params` (for a part that has a validator). On
 * failure the request ends with a 400 VALIDATION_ERROR listing every issue
 * at once, each path prefixed with the part it came from ("body.text").
 *
 * @param {{ body?: Function, query?: Function, params?: Function }} validators
 */
export function validate(validators) {
  return (req, res, next) => {
    const validated = {};
    const issues = [];

    for (const [part, check] of Object.entries(validators)) {
      const result = check(req[part] ?? {});
      validated[part] = result.value;
      for (const issue of result.issues) {
        const path = [part, issue.path].filter(Boolean).join('.').replace(/\.\[/g, '[');
        issues.push({ path, message: issue.message });
      }
    }

    if (issues.length > 0) {
      next(validationError(issues));
      return;
    }
    req.validated = validated;
    next();
  };
}
