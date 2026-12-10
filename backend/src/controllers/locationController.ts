import type { Request, Response } from 'express';
import { LocationType } from '../types/enums.js';
import { Errors } from '../utils/errors.js';
import * as locationService from '../services/locationService.js';

export async function listLocations(req: Request, res: Response) {
  const locations = await locationService.listLocations(req.auth!.businessId);
  res.json({ locations });
}

export async function createLocation(req: Request, res: Response) {
  if (req.body?.locationType && req.body.locationType !== LocationType.ROOM) {
    throw Errors.badRequest('Table QR creation is currently disabled. Only Hotel Rooms are enabled.');
  }
  const location = await locationService.createLocation(req.auth!.businessId, {
    ...req.body,
    locationType: LocationType.ROOM,
  });
  res.status(201).json({ location });
}

export async function batchCreateLocations(req: Request, res: Response) {
  if (req.body?.locationType && req.body.locationType !== LocationType.ROOM) {
    throw Errors.badRequest('Table QR creation is currently disabled. Only Hotel Rooms are enabled.');
  }
  const locations = await locationService.batchCreateLocations(req.auth!.businessId, {
    ...req.body,
    locationType: LocationType.ROOM,
  });
  res.status(201).json({ locations });
}

export async function updateLocation(req: Request, res: Response) {
  const location = await locationService.updateLocation(
    req.auth!.businessId,
    String(req.params.id),
    req.body,
  );
  res.json({ location });
}

export async function deleteLocation(req: Request, res: Response) {
  await locationService.deleteLocation(req.auth!.businessId, String(req.params.id));
  res.json({ deleted: true });
}

export async function regenerateLocationQr(req: Request, res: Response) {
  const location = await locationService.regenerateLocationToken(
    req.auth!.businessId,
    String(req.params.id),
  );
  res.json({ location });
}
