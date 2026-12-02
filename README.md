# QRFlow — Smart QR Form & Google Sheets Management System

QRFlow is a production-ready hospitality data collection platform built for restaurants, hotels, cafés, resorts, and service venues. Owners design custom forms, generate location-tagged QR codes (tables, rooms, branches), collect zero-login mobile submissions from guests, and automatically synchronize every response into Google Sheets using a durable MongoDB-backed outbox queue.

## Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, React Router, TanStack Query, React Hook Form, Zod, Lucide Icons, `@dnd-kit/sortable`
- **Backend:** Node.js 22, Express, TypeScript, Zod, Argon2id, JWT + HttpOnly Refresh Rotation, Mongoose ODM, MongoDB Atlas (replica set transactions), Google Sheets & Drive APIs (`googleapis`), `qrcode`, `multer` v2, `helmet`
- **Testing:** Vitest, Supertest, MongoDB Replica Set (`mongodb-memory-server`), Testing Library, Playwright

## Project Structure

```text
qrflow/
  backend/
    src/
      config/
      controllers/
      integrations/
      jobs/
      middleware/
      models/
      routes/
      services/
      types/
      utils/
      validators/
    tests/
  frontend/
    src/
      components/
      features/
      hooks/
      layouts/
      pages/
      services/
      styles/
      tests/
      types/
    e2e/
  docs/
  .env.example
```

## Quick Start (Local Development)

1. **Configure environment variables:**
   Copy `.env.example` to `backend/.env` and `frontend/.env` with your MongoDB Atlas `MONGODB_URI` connection string and random 64-char hex secrets.

2. **Install dependencies:**
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```

3. **Start development servers:**
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:4000/api/health`

## Automated Tests

```bash
# Backend integration & security tests (runs against a real MongoDB replica set)
npm run test:backend

# Frontend unit & component tests
npm run test:frontend

# End-to-end Playwright workflow (requires running frontend + backend)
npm --prefix frontend run test:e2e
```

## Documentation

- [Database Setup Guide (MongoDB Atlas & Mongoose)](docs/DATABASE_SETUP.md)
- [Google Cloud OAuth & Sheets Setup](docs/GOOGLE_OAUTH_SETUP.md)
- [WhatsApp Cloud API Setup](docs/WHATSAPP_CLOUD_SETUP.md)
- [API Reference](docs/API_REFERENCE.md)
- [Security Architecture](docs/SECURITY.md)
- [Deployment Guide (Vercel & Render)](docs/DEPLOYMENT.md)
