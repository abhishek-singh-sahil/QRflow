import { google } from 'googleapis';
import { env } from '../config/env.js';
import { runInTransaction } from '../config/database.js';
import { Errors } from '../utils/errors.js';
import {
  createPkcePair,
  decryptSecret,
  encryptSecret,
  generateRandomToken,
  sha256,
  signHmac,
  verifyHmac,
} from '../utils/crypto.js';
import { sanitizeText } from '../utils/sanitize.js';
import { GoogleIntegrationStatus } from '../types/enums.js';
import {
  BusinessMembership,
  Form,
  GoogleIntegration,
  OAuthState,
  SpreadsheetConnection,
  parseObjectId,
} from '../models/index.js';
import { recordAudit } from '../services/auditService.js';

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
];

export const GOOGLE_STATE_COOKIE = 'qrflow_g_oauth_state';

function createOAuthClient() {
  if (!env.googleConfigured) {
    throw Errors.badRequest(
      'Google OAuth is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
      undefined,
      'GOOGLE_NOT_CONFIGURED',
    );
  }
  const redirectUri =
    env.isProduction && env.GOOGLE_REDIRECT_URI.includes('localhost')
      ? `${env.API_URL}/api/integrations/google/callback`
      : env.GOOGLE_REDIRECT_URI;

  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    redirectUri,
  );
}

interface StatePayload {
  businessId: string;
  userId: string;
  codeVerifier: string;
  nonce: string;
  exp: number;
}

export async function createGoogleAuthUrl(businessId: string, userId: string) {
  const oauth2Client = createOAuthClient();
  const { codeVerifier, codeChallenge } = createPkcePair();
  const nonce = generateRandomToken(16);
  const exp = Date.now() + 10 * 60 * 1000;

  await OAuthState.create({
    nonceHash: sha256(nonce),
    userId: parseObjectId(userId, 'userId'),
    businessId: parseObjectId(businessId, 'businessId'),
    expiresAt: new Date(exp),
  });

  const payload: StatePayload = {
    businessId,
    userId,
    codeVerifier,
    nonce,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signHmac(encoded, env.COOKIE_SECRET);
  const state = `${encoded}.${sig}`;

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: GOOGLE_SCOPES,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256' as any,
  });

  return { authUrl, nonce };
}

export async function handleGoogleCallback(params: {
  code: string;
  state: string;
  cookieNonce?: string;
  ipAddress?: string;
}) {
  const parts = params.state.split('.');
  if (parts.length !== 2) {
    throw Errors.badRequest('Invalid OAuth state format');
  }
  const [encoded, sig] = parts as [string, string];
  if (!verifyHmac(encoded, sig, env.COOKIE_SECRET)) {
    throw Errors.forbidden('OAuth state signature verification failed');
  }

  let payload: StatePayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as StatePayload;
  } catch {
    throw Errors.badRequest('Malformed OAuth state payload');
  }

  if (payload.exp < Date.now()) {
    throw Errors.badRequest('OAuth authorization session expired. Please try again.');
  }

  if (params.cookieNonce && params.cookieNonce !== payload.nonce) {
    throw Errors.forbidden('OAuth CSRF check failed');
  }

  const userObjId = parseObjectId(payload.userId, 'userId');
  const bizObjId = parseObjectId(payload.businessId, 'businessId');

  const consumedState = await OAuthState.findOneAndDelete({
    nonceHash: sha256(payload.nonce),
    userId: userObjId,
    businessId: bizObjId,
    expiresAt: { $gt: new Date() },
  });

  if (!consumedState) {
    throw Errors.forbidden('OAuth session expired or already used. Please click Connect Google Account again.');
  }

  const membership = await BusinessMembership.findOne({
    userId: userObjId,
    businessId: bizObjId,
  });
  if (!membership) {
    throw Errors.forbidden('Business membership no longer valid');
  }

  const oauth2Client = createOAuthClient();
  const { tokens } = await oauth2Client.getToken({
    code: params.code,
    codeVerifier: payload.codeVerifier,
  });

  if (!tokens.access_token) {
    throw Errors.badRequest('Google did not return an access token');
  }

  oauth2Client.setCredentials(tokens);
  const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
  const userInfo = await oauth2.userinfo.get();
  const email = userInfo.data.email;
  if (!email) {
    throw Errors.badRequest('Unable to retrieve connected Google email address');
  }

  const existing = await GoogleIntegration.findOne({ businessId: bizObjId });

  const encryptedAccessToken = encryptSecret(tokens.access_token);
  const encryptedRefreshToken = tokens.refresh_token
    ? encryptSecret(tokens.refresh_token)
    : existing?.encryptedRefreshToken ?? encryptSecret('');

  await GoogleIntegration.findOneAndUpdate(
    { businessId: bizObjId },
    {
      $set: {
        googleAccountEmail: email,
        encryptedAccessToken,
        encryptedRefreshToken,
        tokenExpiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
        scopes: GOOGLE_SCOPES,
        status: GoogleIntegrationStatus.CONNECTED,
        lastError: null,
        connectedByUserId: userObjId,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  await recordAudit({
    businessId: payload.businessId,
    userId: payload.userId,
    action: 'GOOGLE_ACCOUNT_CONNECTED',
    resourceType: 'GoogleIntegration',
    ipAddress: params.ipAddress,
  });

  return { businessId: payload.businessId, email };
}

export async function getAuthorizedGoogleClient(businessId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const integration = await GoogleIntegration.findOne({ businessId: bizObjId });

  if (!integration || integration.status === GoogleIntegrationStatus.DISCONNECTED) {
    if (env.googleServiceAccountConfigured) {
      const jwtClient = new google.auth.JWT({
        email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
        key: env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.replace(/\\n/g, '\n'),
        scopes: ['https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/drive.readonly'],
      });
      return { oauth2Client: jwtClient as any, integration: null };
    }
    throw Errors.badRequest(
      'No Google account connected for this business',
      undefined,
      'GOOGLE_DISCONNECTED',
    );
  }
  if (integration.status === GoogleIntegrationStatus.REVOKED) {
    throw Errors.badRequest(
      'Google access was revoked. Please reconnect your Google account.',
      undefined,
      'GOOGLE_REVOKED',
    );
  }

  const oauth2Client = createOAuthClient();
  const accessToken = decryptSecret(integration.encryptedAccessToken);
  const refreshToken = decryptSecret(integration.encryptedRefreshToken);

  oauth2Client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken || undefined,
    expiry_date: integration.tokenExpiresAt?.getTime(),
  });

  oauth2Client.on('tokens', async (newTokens) => {
    try {
      await GoogleIntegration.updateOne(
        { _id: integration._id },
        {
          $set: {
            ...(newTokens.access_token
              ? { encryptedAccessToken: encryptSecret(newTokens.access_token) }
              : {}),
            ...(newTokens.refresh_token
              ? { encryptedRefreshToken: encryptSecret(newTokens.refresh_token) }
              : {}),
            ...(newTokens.expiry_date
              ? { tokenExpiresAt: new Date(newTokens.expiry_date) }
              : {}),
            status: GoogleIntegrationStatus.CONNECTED,
            lastError: null,
          },
        },
      );
    } catch {
      // Non-fatal persistence hook
    }
  });

  return { oauth2Client, integration };
}

export async function getIntegrationStatus(businessId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const integration = await GoogleIntegration.findOne({ businessId: bizObjId }).select(
    'googleAccountEmail status scopes lastError updatedAt',
  );

  return {
    configured: env.googleConfigured || env.googleServiceAccountConfigured,
    oauthConfigured: env.googleConfigured,
    serviceAccountConfigured: env.googleServiceAccountConfigured,
    connected:
      integration?.status === GoogleIntegrationStatus.CONNECTED ||
      env.googleServiceAccountConfigured,
    integration: integration ? integration.toJSON() : null,
  };
}

export async function disconnectGoogleAccount(
  businessId: string,
  userId: string,
  ipAddress?: string,
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const integration = await GoogleIntegration.findOne({ businessId: bizObjId });
  if (!integration) return;

  try {
    if (env.googleConfigured) {
      const oauth2Client = createOAuthClient();
      const accessToken = decryptSecret(integration.encryptedAccessToken);
      if (accessToken) {
        await oauth2Client.revokeToken(accessToken).catch(() => undefined);
      }
    }
  } catch {
    // Proceed with local disconnect
  }

  await runInTransaction(async (tx) => {
    await SpreadsheetConnection.updateMany(
      { businessId: bizObjId },
      { $set: { isActive: false } },
      { session: tx },
    );
    await GoogleIntegration.deleteOne({ _id: integration._id }, { session: tx });
  });

  await recordAudit({
    businessId,
    userId,
    action: 'GOOGLE_ACCOUNT_DISCONNECTED',
    resourceType: 'GoogleIntegration',
    resourceId: integration.id,
    ipAddress,
  });
}

export async function listDriveSpreadsheets(businessId: string) {
  const { oauth2Client } = await getAuthorizedGoogleClient(businessId);
  const drive = google.drive({ version: 'v3', auth: oauth2Client });

  const response = await drive.files.list({
    q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
    fields: 'files(id, name, webViewLink, modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: 50,
  });

  return (response.data.files ?? []).map((f) => ({
    id: f.id!,
    name: f.name ?? 'Untitled Spreadsheet',
    url: f.webViewLink ?? null,
    modifiedTime: f.modifiedTime ?? null,
  }));
}

export async function getSpreadsheetWorksheets(businessId: string, spreadsheetId: string) {
  const { oauth2Client } = await getAuthorizedGoogleClient(businessId);
  const sheets = google.sheets({ version: 'v4', auth: oauth2Client });

  const response = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'properties.title,spreadsheetUrl,sheets.properties.title',
  });

  return {
    spreadsheetId,
    title: response.data.properties?.title ?? 'Spreadsheet',
    url: response.data.spreadsheetUrl ?? null,
    sheets: (response.data.sheets ?? []).map((s) => s.properties?.title ?? 'Sheet1'),
  };
}

export async function createNewSpreadsheet(
  businessId: string,
  title: string,
  sheetName = 'Submissions',
) {
  const { oauth2Client } = await getAuthorizedGoogleClient(businessId);
  const sheets = google.sheets({ version: 'v4', auth: oauth2Client });

  const cleanTitle = sanitizeText(title) || 'QRFlow Submissions';
  const cleanSheet = sanitizeText(sheetName) || 'Submissions';

  const created = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title: cleanTitle },
      sheets: [{ properties: { title: cleanSheet } }],
    },
    fields: 'spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title',
  });

  return {
    spreadsheetId: created.data.spreadsheetId!,
    title: created.data.properties?.title ?? cleanTitle,
    url: created.data.spreadsheetUrl ?? null,
    sheetName: created.data.sheets?.[0]?.properties?.title ?? cleanSheet,
  };
}

export async function configureFormSpreadsheet(
  businessId: string,
  userId: string,
  formId: string,
  input: {
    spreadsheetId: string;
    spreadsheetTitle?: string;
    spreadsheetUrl?: string | null;
    sheetName: string;
    isActive?: boolean;
  },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');

  const form = await Form.findOne({ _id: formObjId, businessId: bizObjId });
  if (!form) throw Errors.notFound('Form not found');

  const { oauth2Client, integration } = await getAuthorizedGoogleClient(businessId);
  const spreadsheetId = extractSpreadsheetId(input.spreadsheetId);
  const cleanSheetName = sanitizeText(input.sheetName) || 'Submissions';

  const sheets = google.sheets({ version: 'v4', auth: oauth2Client });
  const ensured = await ensureWorksheetTabExists(sheets, spreadsheetId, cleanSheetName);

  const connection = await SpreadsheetConnection.findOneAndUpdate(
    { formId: form._id },
    {
      $set: {
        businessId: bizObjId,
        googleIntegrationId: integration?._id ?? null,
        spreadsheetId,
        spreadsheetTitle:
          sanitizeText(input.spreadsheetTitle || '') || ensured.title || 'Spreadsheet',
        spreadsheetUrl: ensured.tabUrl ?? input.spreadsheetUrl ?? ensured.url ?? null,
        sheetName: cleanSheetName,
        headerSynced: false,
        isActive: input.isActive ?? true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  await recordAudit({
    businessId,
    userId,
    action: 'FORM_SPREADSHEET_LINKED',
    resourceType: 'SpreadsheetConnection',
    resourceId: connection.id,
    metadata: { formId, spreadsheetId },
  });

  return connection.toJSON();
}

export interface SheetAppendInput {
  businessId: string;
  spreadsheetId: string;
  sheetName: string;
  submissionId: string;
  headers: string[];
  rowValues: Array<string | number | boolean>;
  headerSynced: boolean;
}

export async function appendRowToGoogleSheet(input: SheetAppendInput): Promise<{
  alreadyPresent: boolean;
}> {
  const { oauth2Client } = await getAuthorizedGoogleClient(input.businessId);
  const sheets = google.sheets({ version: 'v4', auth: oauth2Client });

  await ensureWorksheetTabExists(sheets, input.spreadsheetId, input.sheetName);

  const escapedTab = `'${input.sheetName.replace(/'/g, "''")}'`;

  const [headerRes, existingColA] = await Promise.all([
    sheets.spreadsheets.values.get({
      spreadsheetId: input.spreadsheetId,
      range: `${escapedTab}!1:1`,
    }),
    sheets.spreadsheets.values.get({
      spreadsheetId: input.spreadsheetId,
      range: `${escapedTab}!A:A`,
    }),
  ]);

  const colAValues = (existingColA.data.values ?? []).map((row) => String(row[0] ?? ''));

  if (colAValues.includes(input.submissionId)) {
    return { alreadyPresent: true };
  }

  const firstRow = headerRes.data.values?.[0] ?? [];
  if (
    !input.headerSynced ||
    colAValues.length === 0 ||
    colAValues[0] !== 'Submission ID' ||
    firstRow.length < input.headers.length
  ) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: input.spreadsheetId,
      range: `${escapedTab}!A1`,
      valueInputOption: 'RAW',
      requestBody: {
        values: [input.headers],
      },
    });
  }

  await sheets.spreadsheets.values.append({
    spreadsheetId: input.spreadsheetId,
    range: `${escapedTab}!A:A`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [input.rowValues.map((v) => String(v ?? ''))],
    },
  });

  return { alreadyPresent: false };
}

export interface ModuleSheetAppendInput {
  businessId: string;
  spreadsheetId: string;
  sheetName: string;
  headers: string[];
  rowValues: Array<string | number | boolean>;
  uniqueColumnLetter: string;
  uniqueId: string;
  headerSynced: boolean;
}

export interface ModuleSheetUpdateCellInput {
  businessId: string;
  spreadsheetId: string;
  sheetName: string;
  uniqueColumnLetter: string;
  uniqueId: string;
  targetColumnLetter: string;
  newValue: string;
}

export interface ModuleSheetsAdapter {
  appendRow: (input: ModuleSheetAppendInput) => Promise<{ alreadyPresent: boolean }>;
  updateCellByUniqueId: (input: ModuleSheetUpdateCellInput) => Promise<boolean>;
  validateSpreadsheet: (
    businessId: string,
    spreadsheetId: string,
    sheetName?: string,
  ) => Promise<{
    spreadsheetId: string;
    title: string;
    url: string | null;
    sheets: string[];
    sheetReady: boolean;
  }>;
}

let customModuleSheetsAdapter: ModuleSheetsAdapter | null = null;

export function setModuleSheetsAdapter(adapter: ModuleSheetsAdapter | null) {
  customModuleSheetsAdapter = adapter;
}

export function hasCustomModuleSheetsAdapter(): boolean {
  return Boolean(customModuleSheetsAdapter);
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{10,120}$/.test(trimmed)) return trimmed;
  throw Errors.badRequest('Invalid Google Spreadsheet ID or URL');
}

async function ensureWorksheetTabExists(
  sheets: ReturnType<typeof google.sheets>,
  spreadsheetId: string,
  sheetName: string,
) {
  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'properties.title,spreadsheetUrl,sheets.properties(sheetId,title)',
  });
  const sheetEntries = (meta.data.sheets ?? []).map((s) => ({
    sheetId: s.properties?.sheetId ?? 0,
    title: s.properties?.title ?? '',
  }));
  const existingTabs = sheetEntries.map((s) => s.title);
  const matched = sheetEntries.find((s) => s.title === sheetName);
  let targetSheetId = matched?.sheetId ?? null;

  if (!matched) {
    // If this is a brand-new sheet with only an empty default 'Sheet1' tab,
    // rename 'Sheet1' in-place so live data appears on the first/default tab immediately.
    const onlyDefault =
      sheetEntries.length === 1 && sheetEntries[0]!.title === 'Sheet1' && sheetName !== 'Sheet1';
    let renamedDefault = false;

    if (onlyDefault) {
      try {
        const preview = await sheets.spreadsheets.values.get({
          spreadsheetId,
          range: "'Sheet1'!A1:Z5",
        });
        const hasAnyData = (preview.data.values ?? []).some((row) =>
          row.some((cell) => String(cell ?? '').trim() !== ''),
        );
        if (!hasAnyData) {
          await sheets.spreadsheets.batchUpdate({
            spreadsheetId,
            requestBody: {
              requests: [
                {
                  updateSheetProperties: {
                    properties: { sheetId: sheetEntries[0]!.sheetId, title: sheetName },
                    fields: 'title',
                  },
                },
              ],
            },
          });
          targetSheetId = sheetEntries[0]!.sheetId;
          existingTabs[0] = sheetName;
          renamedDefault = true;
        }
      } catch {
        // Fallback to adding a new tab if checking/renaming fails
      }
    }

    if (!renamedDefault) {
      const added = await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [{ addSheet: { properties: { title: sheetName } } }],
        },
      });
      targetSheetId =
        added.data.replies?.[0]?.addSheet?.properties?.sheetId ?? null;
      existingTabs.push(sheetName);
    }
  }

  const baseUrl =
    meta.data.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  const tabUrl =
    targetSheetId !== null
      ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=${targetSheetId}`
      : baseUrl;

  return {
    title: meta.data.properties?.title ?? 'Spreadsheet',
    url: baseUrl,
    tabUrl,
    sheetId: targetSheetId,
    sheets: existingTabs,
  };
}

export async function validateModuleSpreadsheetAccess(
  businessId: string,
  spreadsheetIdOrUrl: string,
  sheetName?: string,
) {
  const spreadsheetId = extractSpreadsheetId(spreadsheetIdOrUrl);
  if (customModuleSheetsAdapter) {
    return customModuleSheetsAdapter.validateSpreadsheet(businessId, spreadsheetId, sheetName);
  }

  const { oauth2Client } = await getAuthorizedGoogleClient(businessId);
  const sheets = google.sheets({ version: 'v4', auth: oauth2Client });

  try {
    const cleanTab = sheetName ? sanitizeText(sheetName) : '';
    if (cleanTab) {
      const ensured = await ensureWorksheetTabExists(sheets, spreadsheetId, cleanTab);
      return {
        spreadsheetId,
        title: ensured.title,
        url: ensured.tabUrl,
        sheets: ensured.sheets,
        sheetReady: true,
      };
    }

    const meta = await sheets.spreadsheets.get({
      spreadsheetId,
      fields: 'properties.title,spreadsheetUrl,sheets.properties.title',
    });

    const existingTabs = (meta.data.sheets ?? []).map((s) => s.properties?.title ?? '');

    return {
      spreadsheetId,
      title: meta.data.properties?.title ?? 'Spreadsheet',
      url: meta.data.spreadsheetUrl ?? null,
      sheets: existingTabs,
      sheetReady: true,
    };
  } catch (err: any) {
    const status = err?.code || err?.response?.status;
    if (status === 403 || status === 404) {
      throw Errors.badRequest(
        "QRFlow doesn't have permission to access that external spreadsheet. Click 'Create New Google Sheet' to create a connected sheet automatically.",
        undefined,
        'SHEET_ACCESS_DENIED',
      );
    }
    throw err;
  }
}

export async function appendIdempotentModuleRow(
  input: ModuleSheetAppendInput,
): Promise<{ alreadyPresent: boolean }> {
  if (customModuleSheetsAdapter) {
    return customModuleSheetsAdapter.appendRow(input);
  }

  const { oauth2Client } = await getAuthorizedGoogleClient(input.businessId);
  const sheets = google.sheets({ version: 'v4', auth: oauth2Client });

  await ensureWorksheetTabExists(sheets, input.spreadsheetId, input.sheetName);

  const escapedTab = `'${input.sheetName.replace(/'/g, "''")}'`;
  const [headerRes, uniqueColRes] = await Promise.all([
    sheets.spreadsheets.values.get({
      spreadsheetId: input.spreadsheetId,
      range: `${escapedTab}!A1:Z1`,
    }),
    sheets.spreadsheets.values.get({
      spreadsheetId: input.spreadsheetId,
      range: `${escapedTab}!${input.uniqueColumnLetter}:${input.uniqueColumnLetter}`,
    }),
  ]);

  const existingIds = (uniqueColRes.data.values ?? []).map((r) => String(r[0] ?? ''));
  if (existingIds.includes(input.uniqueId)) {
    return { alreadyPresent: true };
  }

  const firstRow = headerRes.data.values?.[0] ?? [];
  if (!input.headerSynced || firstRow.length === 0 || String(firstRow[0] ?? '') !== input.headers[0]) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: input.spreadsheetId,
      range: `${escapedTab}!A1`,
      valueInputOption: 'RAW',
      requestBody: { values: [input.headers] },
    });
  }

  await sheets.spreadsheets.values.append({
    spreadsheetId: input.spreadsheetId,
    range: `${escapedTab}!A:A`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [input.rowValues.map((v) => String(v ?? ''))],
    },
  });

  return { alreadyPresent: false };
}

export async function updateModuleSheetCellByUniqueId(
  input: ModuleSheetUpdateCellInput,
): Promise<boolean> {
  if (customModuleSheetsAdapter) {
    return customModuleSheetsAdapter.updateCellByUniqueId(input);
  }

  const { oauth2Client } = await getAuthorizedGoogleClient(input.businessId);
  const sheets = google.sheets({ version: 'v4', auth: oauth2Client });
  const escapedTab = `'${input.sheetName.replace(/'/g, "''")}'`;

  const uniqueColRes = await sheets.spreadsheets.values.get({
    spreadsheetId: input.spreadsheetId,
    range: `${escapedTab}!${input.uniqueColumnLetter}:${input.uniqueColumnLetter}`,
  });

  const rows = uniqueColRes.data.values ?? [];
  const rowIndex = rows.findIndex((r) => String(r[0] ?? '') === input.uniqueId);
  if (rowIndex === -1) return false;

  const oneBasedRow = rowIndex + 1;
  await sheets.spreadsheets.values.update({
    spreadsheetId: input.spreadsheetId,
    range: `${escapedTab}!${input.targetColumnLetter}${oneBasedRow}`,
    valueInputOption: 'RAW',
    requestBody: { values: [[input.newValue]] },
  });

  return true;
}
