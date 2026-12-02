# QRFlow REST API Reference

All authenticated routes require valid `qrflow_access` HttpOnly cookie (or `Authorization: Bearer <token>`), and tenant membership is verified in MongoDB on every request. All resource IDs are validated as 24-character MongoDB ObjectIds.

## Authentication
- `POST /api/auth/register` — Register business owner + initial property
- `POST /api/auth/login` — Authenticate with Argon2id + progressive lockout
- `POST /api/auth/refresh` — Rotate HttpOnly refresh token (reuse detection revokes all sessions)
- `POST /api/auth/logout` — Revoke current session & clear cookies
- `POST /api/auth/revoke-all` — Revoke all active user sessions
- `POST /api/auth/forgot-password` — Request single-use password reset link
- `POST /api/auth/reset-password` — Complete password reset
- `POST /api/auth/verify-email` — Verify account email with single-use token
- `GET /api/auth/me` — Current user & active business profile
- `POST /api/auth/switch-business` — Switch active property
- `POST /api/auth/businesses` — Create additional branch/property
- `PUT /api/auth/business` — Update property branding, retention days, privacy notice (Owner only)
- `GET /api/auth/team` / `POST /api/auth/team` — List / add Owner or Staff members

## Forms & QR Management
- `GET /api/forms` — List forms for active property
- `POST /api/forms` — Create blank or hospitality template form + initial QR
- `GET /api/forms/:id` — Get form with ordered fields, QR codes, and Sheets link
- `PUT /api/forms/:id` — Update metadata & field definitions
- `POST /api/forms/:id/publish` — Snapshot schema & publish form
- `POST /api/forms/:id/deactivate` — Temporarily disable public access
- `POST /api/forms/:id/archive` — Archive form
- `POST /api/forms/:id/duplicate` — Clone form & fields
- `DELETE /api/forms/:id` — Permanently delete form and linked records in a transaction (Owner only)
- `POST /api/forms/:id/logo` — Upload form logo (magic-byte verified PNG/JPEG/WEBP)
- `GET /api/forms/:id/qr` — List QR codes with PNG data URLs, SVGs, scan & submission counts
- `POST /api/forms/:id/qr` — Create location-specific QR code
- `POST /api/forms/:id/qr/regenerate` — Rotate QR token
- `PUT /api/forms/:id/qr/:qrId` — Enable/disable or rename QR code
- `GET /api/forms/:id/qr/:qrId/download?format=png|svg` — Download print-ready QR file
- `POST /api/forms/:id/sync-settings` — Map form to Google Spreadsheet & tab

## Locations
- `GET /api/locations` — List tables, rooms, branches, areas
- `POST /api/locations` — Create location
- `POST /api/locations/batch` — Batch-create numbered tables/rooms + optional QR codes
- `PUT /api/locations/:id` — Update location
- `DELETE /api/locations/:id` — Archive location

## Public Customer Endpoints (No Auth Required)
- `GET /api/public/forms/:publicId?qr=&loc=` — Fetch published form schema & increment QR scan counter
- `POST /api/public/forms/:publicId/submit` — Validate, sanitize, store in MongoDB, enqueue Sheets sync
- `POST /api/public/forms/:publicId/upload` — Upload verified attachment (PNG/JPEG/WEBP/PDF)
- `GET /api/public/logos/:filename` — Serve verified business/form logos

## Submissions & Analytics
- `GET /api/submissions` — Server-side paginated, searchable, filterable submissions
- `GET /api/submissions/export` — Formula-safe CSV export
- `GET /api/submissions/:id` — Single submission detail + sync job diagnostics
- `POST /api/submissions/:id/retry-sync` — Retry Google Sheets sync immediately
- `POST /api/submissions/:id/archive` — Archive submission
- `GET /api/submissions/:id/attachments/:filename` — Tenant-verified attachment download
- `GET /api/dashboard/stats` & `GET /api/dashboard/activity` — KPIs & 14-day chart series

## Google Integrations & Health
- `GET /api/integrations/google/connect` — Initiate OAuth 2.0 + PKCE flow (Owner only)
- `GET /api/integrations/google/callback` — Validate signed state + cookie nonce & store encrypted tokens
- `GET /api/integrations/google/status` — Connection status & configuration check
- `POST /api/integrations/google/disconnect` — Revoke & remove Google connection (Owner only)
- `GET /api/integrations/google/spreadsheets` — List Drive spreadsheets
- `GET /api/integrations/google/spreadsheets/:spreadsheetId/tabs` — List worksheet tabs
- `POST /api/integrations/google/spreadsheets` — Create new spreadsheet
- `POST /api/integrations/google/validate-spreadsheet` — Validate spreadsheet access & list tabs
- `GET /api/health` — API and MongoDB readiness probe

## QR Payment Module
- `GET /api/payments/config` / `PUT /api/payments/config` — Configure UPI ID, payee name, entry fee, and target spreadsheet
- `POST /api/payments/qr/regenerate` / `GET /api/payments/qr/download` — Regenerate or download PNG/SVG payment QR
- `GET /api/payments/stats` / `GET /api/payments/submissions` — Verified revenue & entry submissions
- `PATCH /api/payments/submissions/:id/status` — Manually verify (`PAID` / `NOT_PAID`) and update Google Sheet
- `POST /api/payments/submissions/:id/retry-sync` — Retry syncing failed payment record
- `GET /api/public/payments/:slug` / `POST /api/public/payments/:slug/submit` — Public mobile payment page & UPI intent creation

## WhatsApp QR Lead Collection & Webhook
- `GET /api/whatsapp/config` / `PUT /api/whatsapp/config` — Configure WhatsApp number, default message, Phone Number ID, and target spreadsheet
- `POST /api/whatsapp/qr/regenerate` / `GET /api/whatsapp/qr/download` — Regenerate or download PNG/SVG WhatsApp QR
- `GET /api/whatsapp/stats` / `GET /api/whatsapp/leads` / `POST /api/whatsapp/leads/:id/retry-sync` — View leads & retry sync
- `GET /api/public/whatsapp/:slug` — Public WhatsApp QR redirect payload
- `GET /api/webhooks/whatsapp` / `POST /api/webhooks/whatsapp` — Meta WhatsApp Cloud API verification & HMAC-signed incoming message webhook
