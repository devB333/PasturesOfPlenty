import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { zipParams } from '../validators/location.validators.js';

export function createLocationRouter(locationController) {
  const router = Router();
  router.get('/zip/:zip', validate({ params: zipParams }), locationController.findZip);
  return router;
}
