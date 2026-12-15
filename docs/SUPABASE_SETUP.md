# Supabase Setup Guide

## 1. Create a Supabase Project
1. Sign in to [Supabase](https://supabase.com/) and create a new project.
2. Under **Project Settings → API**, copy:
   - **Project URL** (`SUPABASE_URL` / `VITE_SUPABASE_URL`)
   - **anon public key** (`SUPABASE_ANON_KEY` / `VITE_SUPABASE_ANON_KEY`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY` — backend ONLY)
   - **JWT Secret** (`SUPABASE_JWT_SECRET` — backend ONLY)
3. Under **Project Settings → Database**, copy the PostgreSQL connection string (`DATABASE_URL`).

## 2. Configure Environment Files
Create `backend/.env` from `backend/.env.example`:
```env
DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
SUPABASE_JWT_SECRET=<jwt-secret>
```

Create `frontend/.env` from `frontend/.env.example`:
```env
VITE_API_BASE_URL=http://localhost:4000/api
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

> **Security Warning**: Never place `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_JWT_SECRET` in `frontend/.env` or commit `.env` files.

## 3. Apply Database Migrations
Run the SQL files in order via the Supabase SQL Editor or the backend migration script:
1. `database/migrations/001_initial_schema.sql`
2. `database/migrations/002_rls_policies.sql`
3. `database/migrations/003_inventory_and_request_functions.sql`
4. Optional development seed: `database/seeds/001_dev_seed.sql`

## 4. Create an Initial Admin User
1. Register a user in Supabase Auth (Authentication → Users → Add User).
2. Insert or update their row in `public.profiles` with `role = 'admin'`:
```sql
INSERT INTO public.profiles (id, email, full_name, role)
VALUES ('<auth-user-uuid>', 'admin@yourhospital.org', 'Platform Administrator', 'admin')
ON CONFLICT (id) DO UPDATE SET role = 'admin';
```
