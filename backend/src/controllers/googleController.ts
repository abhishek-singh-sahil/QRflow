import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';
import * as googleService from '../integrations/googleSheets.js';

export async function connectGoogle(req: Request, res: Response) {
  const { authUrl, nonce } = googleService.createGoogleAuthUrl(
    req.auth!.businessId,
    req.auth!.userId,
  );

  res.cookie(googleService.GOOGLE_STATE_COOKIE, nonce, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/api/integrations/google/callback',
    maxAge: 10 * 60 * 1000,
  });

  if (req.query.mode === 'json') {
    return res.json({ authUrl });
  }
  res.redirect(authUrl);
}

export async function googleCallback(req: Request, res: Response) {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const error = typeof req.query.error === 'string' ? req.query.error : '';

  if (error) {
    return res.redirect(`${env.APP_URL}/integrations?googleError=${encodeURIComponent(error)}`);
  }
  if (!code || !state) {
    throw Errors.badRequest('Missing Google OAuth callback parameters');
  }

  const cookieNonce = req.cookies?.[googleService.GOOGLE_STATE_COOKIE] as string | undefined;
  res.clearCookie(googleService.GOOGLE_STATE_COOKIE, {
    path: '/api/integrations/google/callback',
  });

  await googleService.handleGoogleCallback({
    code,
    state,
    cookieNonce,
    ipAddress: req.ip,
  });

  res.redirect(`${env.APP_URL}/integrations?googleConnected=true`);
}

export async function googleStatus(req: Request, res: Response) {
  const status = await googleService.getIntegrationStatus(req.auth!.businessId);
  res.json(status);
}

export async function disconnectGoogle(req: Request, res: Response) {
  await googleService.disconnectGoogleAccount(
    req.auth!.businessId,
    req.auth!.userId,
    req.ip,
  );
  res.json({ disconnected: true });
}

export async function listSpreadsheets(req: Request, res: Response) {
  const spreadsheets = await googleService.listDriveSpreadsheets(req.auth!.businessId);
  res.json({ spreadsheets });
}

export async function getSpreadsheetTabs(req: Request, res: Response) {
  const info = await googleService.getSpreadsheetWorksheets(
    req.auth!.businessId,
    String(req.params.spreadsheetId),
  );
  res.json(info);
}

export async function createSpreadsheet(req: Request, res: Response) {
  const spreadsheet = await googleService.createNewSpreadsheet(
    req.auth!.businessId,
    req.body.title,
    req.body.sheetName,
  );
  res.status(201).json({ spreadsheet });
}
