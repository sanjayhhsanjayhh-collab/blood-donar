# Production Deployment Guide

## 1. Build Verification
```bash
npm run typecheck
npm run build
```
- Backend compiles to `backend/dist/`.
- Frontend builds static assets to `frontend/dist/`.

## 2. Backend Deployment (Node.js 20+ / Render / Railway / Cloud Run)
- Set `NODE_ENV=production`
- Configure `PORT`, `DATABASE_URL`, `CORS_ORIGINS` (exact HTTPS frontend origin), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `CSRF_SECRET`, and SMTP variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`).
- Start command: `npm --prefix backend run start`
- Healthcheck endpoint: `GET /api/health`

## 3. Frontend Deployment (Vercel / Netlify / Cloudflare Pages)
- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- Configure `VITE_API_BASE_URL` pointing to your HTTPS backend `/api` URL, plus `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Configure SPA fallback rewrites (`/* -> /index.html`).
