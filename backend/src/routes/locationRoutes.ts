import { Router } from 'express';
import { requireAuth, requireModule } from '../middleware/auth.js';
import { AppModule } from '../types/enums.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as locationController from '../controllers/locationController.js';
import { idParamSchema } from '../validators/formValidators.js';
import {
  batchCreateLocationSchema,
  createLocationSchema,
  updateLocationSchema,
} from '../validators/locationValidators.js';

const router = Router();
router.use(requireAuth, requireModule(AppModule.ROOM_QUERY));

router.get('/', asyncHandler(locationController.listLocations));
router.post('/', validate({ body: createLocationSchema }), asyncHandler(locationController.createLocation));
router.post('/batch', validate({ body: batchCreateLocationSchema }), asyncHandler(locationController.batchCreateLocations));
router.put('/:id', validate({ params: idParamSchema, body: updateLocationSchema }), asyncHandler(locationController.updateLocation));
router.post('/:id/regenerate-qr', validate({ params: idParamSchema }), asyncHandler(locationController.regenerateLocationQr));
router.delete('/:id', validate({ params: idParamSchema }), asyncHandler(locationController.deleteLocation));

export default router;
