# Security Architecture & Controls

1. **Authentication & Sessions**
   - Passwords hashed with **Argon2id** (`memoryCost: 19456`, `timeCost: 2`).
   - Short-lived JWT access tokens (`15m`) + opaque refresh tokens (`7d`) stored in `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies, backed by MongoDB TTL indexes on `expiresAt`.
   - **Refresh token rotation & reuse detection**: presenting an already-rotated refresh token revokes all active sessions for that user.
   - **Account lockout**: 5 failed login attempts lock the account for 15 minutes (`ACCOUNT_LOCKED`).
   - **Single-use hashed tokens**: password reset & email verification tokens are SHA-256 hashed in MongoDB with automatic TTL expiration.

2. **Multi-Tenant Isolation & RBAC**
   - Every Mongoose query filters explicitly by `businessId` (`ObjectId`) derived from verified `BusinessMembership` records (`req.auth.businessId`), never trusting client-supplied IDs without membership checks.
   - Strict `ObjectId` format validation (`OBJECT_ID_REGEX` + `mongoose.isValidObjectId`) on all route, query, and body identifiers to prevent IDOR and malformed query errors.
   - `OWNER` vs `STAFF` role enforcement on destructive/admin routes (`DELETE /api/forms/:id`, `PUT /api/auth/business`, Google OAuth connect/disconnect, team management).

3. **NoSQL Injection, XSS, CSRF & Input Protection**
   - `mongoose.set('sanitizeFilter', true)` enabled globally to strip `$`-operator injection from filters.
   - Strict Zod validation (`.strict()`) on `body`, `query`, and `params`, rejecting unexpected keys and prototype pollution keys (`__proto__`, `constructor`, `prototype`).
   - Rejects executable HTML/JS (`<script>`, `javascript:`, `on*=`, `<iframe>`) in form builder definitions and public answers.
   - `helmet` security headers (CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `x-powered-by` disabled), `hpp` parameter pollution guard, and `Origin`/`Referer` CSRF protection.
   - CSV exports neutralize formula injection (`=`, `+`, `-`, `@`), and Google Sheets writes use `valueInputOption: 'RAW'`.

4. **Google OAuth & File Upload Security**
   - OAuth 2.0 Authorization Code Flow with **PKCE (`S256`)**, HMAC-signed state, and double-submit HttpOnly state nonce cookie.
   - OAuth tokens encrypted at rest using **AES-256-GCM** (`TOKEN_ENCRYPTION_KEY`) and never returned to the frontend or logged.
   - File uploads verify extension allowlist, MIME type, and binary **magic-byte signatures**, save to UUID filenames outside web roots, and enforce path traversal containment checks.

5. **Privacy & Data Protection (DPDP Act Alignment)**
   - Configurable data retention period (`retentionDays`) per business.
   - Configurable guest privacy notice and explicit consent checkbox (`requireConsent`) on public forms.
   - IP addresses on public submissions are one-way SHA-256 hashed (`submittedIpHash`), and structured logs redact PII and secrets.
