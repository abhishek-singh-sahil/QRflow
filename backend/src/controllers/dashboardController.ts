import type { Request, Response } from 'express';
import * as dashboardService from '../services/dashboardService.js';

export async function getStats(req: Request, res: Response) {
  const data = await dashboardService.getDashboardStats(req.auth!.businessId);
  res.json(data);
}

export async function getActivity(req: Request, res: Response) {
  const days = req.query.days ? Number(req.query.days) : 14;
  const activity = await dashboardService.getSubmissionActivity(req.auth!.businessId, days);
  res.json({ activity });
}
