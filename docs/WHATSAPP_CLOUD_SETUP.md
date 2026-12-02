# Meta WhatsApp Cloud API Setup (Multi-Tenant SaaS)

QRFlow is a **multi-tenant SaaS** platform: every business / hotel / restaurant owner configures **their own** Meta WhatsApp Cloud API credentials directly inside **QRFlow → WhatsApp QR Management** (stored AES-256-GCM encrypted per property in MongoDB).

**No global `WHATSAPP_*` backend environment variables are required** on the server. Each business receives its own isolated Webhook Callback URL and Verify Token automatically.

## 1. Meta Developer App & WABA Setup (Per Business)

1. Open [Meta for Developers](https://developers.facebook.com/) and create an App (type: **Business**).
2. Add the **WhatsApp** product to the app and link your WhatsApp Business Account (WABA).
3. Under **WhatsApp → API Setup**, copy your **Phone number ID** and optional **WABA ID**.
4. Under **App Settings → Basic**, copy your **App Secret** (used by QRFlow to verify `X-Hub-Signature-256`).
5. Under **Business Settings → System Users** *(optional)*, generate a permanent System User access token.

## 2. Configure Credentials in QRFlow UI

1. Log into QRFlow and open **WhatsApp QR** (`/whatsapp`).
2. Enter your **WhatsApp Business Number** (with country code), customize your **Predefined Customer Message**, and toggle **Enable WhatsApp QR**.
3. Paste your **Meta Phone Number ID**, **Meta App Secret**, and optional **Permanent Access Token** into **Meta WhatsApp Cloud API Credentials (Your Business)** and click **Save WhatsApp Settings**.
4. Copy your property's auto-generated:
   - **Your Webhook Callback URL**: `https://<your-api-domain>/api/webhooks/whatsapp/<your-slug>`
   - **Webhook Verify Token**: shown in the UI (editable)

## 3. Connect Meta Webhook to QRFlow

1. In Meta for Developers, go to **WhatsApp → Configuration → Webhook → Edit**.
2. Paste **Your Webhook Callback URL** and **Webhook Verify Token** from QRFlow.
3. Click **Verify and save**, then subscribe to the **`messages`** webhook field.
4. Register your WhatsApp phone number and publish your Meta app when ready to receive live customer messages.
5. Map your **Google Sheets Destination** in QRFlow (**WhatsApp QR** or **Sheets & Settings**). Every customer message is automatically recorded with columns: `Customer Name`, `WhatsApp Number / WhatsApp ID`, `Incoming Message`, `Message Date`, `Message Time`, `Message ID`, `Lead Source`.

> **Optional Global Defaults:** Platform self-hosters who only run a single tenant can optionally still set `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and `WHATSAPP_WABA_ID` in `backend/.env` as fallbacks, though per-business dashboard settings always take priority.
