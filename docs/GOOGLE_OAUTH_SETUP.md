# Google Cloud OAuth 2.0 & Google Sheets Setup

QRFlow never exposes Google OAuth tokens to the browser and stores tokens encrypted with AES-256-GCM.

## 1. Create Google Cloud Project & Enable APIs

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a project (e.g., `QRFlow Production`).
3. Navigate to **APIs & Services → Library** and enable:
   - **Google Sheets API**
   - **Google Drive API** (used only with `drive.metadata.readonly` to list spreadsheet titles/IDs)

## 2. Configure OAuth Consent Screen

1. Go to **APIs & Services → OAuth consent screen**.
2. Choose **External** (or Internal for Google Workspace).
3. Add only the minimal scopes requested by QRFlow:
   - `https://www.googleapis.com/auth/spreadsheets`
   - `https://www.googleapis.com/auth/drive.metadata.readonly`
   - `https://www.googleapis.com/auth/userinfo.email`

## 3. Create OAuth 2.0 Client Credentials

1. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. Authorized redirect URIs:
   - Local development: `http://localhost:4000/api/integrations/google/callback`
   - Production: `https://api.yourdomain.com/api/integrations/google/callback`
4. Copy the Client ID and Client Secret into `backend/.env`:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REDIRECT_URI=http://localhost:4000/api/integrations/google/callback
```

## 4. Verification Behavior

- If `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are omitted, the dashboard clearly indicates that server OAuth credentials are not configured and never simulates a fake connection.
- Once configured, owners click **Connect Google Account** in **Sheets & Settings**, authorize access via OAuth 2.0 + PKCE, and select or create a target spreadsheet per form.
