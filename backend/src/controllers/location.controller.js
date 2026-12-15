import { sendSuccess } from '../utils/apiResponse.js';

export function createLocationController({ locationService }) {
  return {
    async findZip(req, res) {
      sendSuccess(res, locationService.findZip(req.validated.params.zip));
    },
  };
}
