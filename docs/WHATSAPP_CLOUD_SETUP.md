# Meta WhatsApp Cloud API Setup

QRFlow captures WhatsApp leads automatically after a customer scans the WhatsApp QR code and sends the prefilled message, via Meta's official WhatsApp Cloud API webhooks.

## 1. Meta Developer App & WABA Configuration

1. Open [Meta for Developers](https://developers.facebook.com/) and create an App (type: **Business**).
2. Add the **WhatsApp** product to the app and link your WhatsApp Business Account (WABA).
3. Under **WhatsApp → API Setup**, note your:
   - **Phone number ID** (`WHATSAPP_PHONE_NUMBER_ID`)
   - **WhatsApp Business Account ID** (`WHATSAPP_WABA_ID`)
4. Under **Business Settings → System Users**, generate a permanent System User access token with `whatsapp_business_messaging` and `whatsapp_business_management` permissions (`WHATSAPP_ACCESS_TOKEN`).
5. Under **App Settings → Basic**, copy the **App Secret** (`WHATSAPP_APP_SECRET`) used by QRFlow to verify `X-Hub-Signature-256` on incoming webhook POST requests.

## 2. Backend Environment Variables

Set these variables in `backend/.env` (and Render Environment Variables in production):

```env
WHATSAPP_APP_SECRET=your-meta-app-secret
WHATSAPP_WEBHOOK_VERIFY_TOKEN=choose-a-strong-random-verify-token
WHATSAPP_ACCESS_TOKEN=your-permanent-system-user-token
WHATSAPP_PHONE_NUMBER_ID=your-phone-number-id
WHATSAPP_WABA_ID=your-waba-id
```

## 3. Configure Webhook in Meta Developer Dashboard

1. Go to **WhatsApp → Configuration → Webhook → Edit**.
2. **Callback URL:** `https://<your-backend-domain>/api/webhooks/whatsapp`
3. **Verify token:** exact match to `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
4. Click **Verify and save**, then subscribe to the **`messages`** webhook field.

## 4. Configure QRFlow Dashboard

1. In QRFlow **WhatsApp QR**, enter your WhatsApp Business number (with country code), customize your default message, and enter your **Meta Phone Number ID**.
2. Link a dedicated Google Spreadsheet in **WhatsApp QR** or **Sheets & Settings** (columns created automatically: `Customer Name`, `WhatsApp Number / WhatsApp ID`, `Incoming Message`, `Message Date`, `Message Time`, `Message ID`, `Lead Source`).
