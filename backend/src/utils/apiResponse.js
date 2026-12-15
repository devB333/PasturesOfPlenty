// Every response from the API uses one of these two shapes:
//
//   success: { "success": true,  "data": <payload> }
//   failure: { "success": false, "error": { "code", "message", "details"? } }

export function sendSuccess(res, data, status = 200) {
  res.status(status).json({ success: true, data });
}

export function sendError(res, status, code, message, details) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  res.status(status).json({ success: false, error });
}
