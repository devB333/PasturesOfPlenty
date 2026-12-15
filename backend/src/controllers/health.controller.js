import { sendSuccess } from '../utils/apiResponse.js';

// Controllers translate between HTTP and services: they read the request,
// call a service, and shape the response. They hold no business logic.
export function createHealthController({ healthService }) {
  return {
    getHealth(req, res) {
      sendSuccess(res, healthService.getHealth());
    },
  };
}
