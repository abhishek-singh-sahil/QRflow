# Deployment Guide (Vercel + Render + MongoDB Atlas)

## 1. MongoDB Atlas
Provision a MongoDB Atlas cluster (replica set enabled by default for transactions) and copy its SRV connection string (`MONGODB_URI`). Ensure TLS is enabled (default with `mongodb+srv://`).

## 2. Backend Service (Render)
- **Root Directory:** `backend`
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Required Environment Variables:**
  - `NODE_ENV=production`
  - `PORT=4000`
  - `APP_URL=https://your-frontend.vercel.app`
  - `API_URL=https://your-backend.onrender.com`
  - `ALLOWED_ORIGINS=https://your-frontend.vercel.app`
  - `MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/qrflow?retryWrites=true&w=majority`
  - `JWT_ACCESS_SECRET=<64-char-hex>`
  - `JWT_REFRESH_SECRET=<64-char-hex>`
  - `COOKIE_SECRET=<64-char-hex>`
  - `TOKEN_ENCRYPTION_KEY=<64-char-hex>`
  - `GOOGLE_CLIENT_ID=<oauth-client-id>`
  - `GOOGLE_CLIENT_SECRET=<oauth-client-secret>`
  - `GOOGLE_REDIRECT_URI=https://your-backend.onrender.com/api/integrations/google/callback`
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`

## 3. Frontend Application (Vercel)
- **Root Directory:** `frontend`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variables:**
  - `VITE_API_BASE_URL=https://your-backend.onrender.com/api`

`frontend/vercel.json` is included so SPA routes like `/f/:publicId` and `/dashboard` resolve to `index.html`.
