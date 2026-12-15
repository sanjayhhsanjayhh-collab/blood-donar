# LIFE LINK — Architecture & Security Overview

## 1. System Architecture
LIFE LINK uses a decoupled three-tier architecture:
- **Frontend (`frontend/`)**: React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui primitives, TanStack Query, React Hook Form + Zod, Framer Motion, Recharts.
- **Backend (`backend/`)**: Node.js, Express, TypeScript, Zod validation, `pg` PostgreSQL pool, Supabase Admin/Public SDK, Nodemailer SMTP transport.
- **Database (`database/`)**: PostgreSQL 15+ (Supabase compatible) with 12+ normalized tables, strict CHECK/UNIQUE/FK constraints, Row Level Security (`002_rls_policies.sql`), and PL/pgSQL transaction functions (`003_inventory_and_request_functions.sql`).

## 2. Security Controls
- **Authentication**: Supabase Auth JWTs verified server-side via `SUPABASE_JWT_SECRET` or `supabaseAdmin.auth.getUser(token)`.
- **Role-Based Access Control (RBAC)**: Enforced server-side via `requireRole()` and `requireVerifiedOrganization()`. Users cannot escalate their `role` or `verification_status` through self-service profile updates.
- **Key Isolation**: `SUPABASE_SERVICE_ROLE_KEY` is restricted exclusively to `backend/.env` and never prefixed with `VITE_`.
- **Privacy-Preserving Discovery**: Public donor search filters strictly on `verification_status = 'verified' AND consent_public_discovery = TRUE AND is_deleted = FALSE` and returns masked display names, city, district (if unmasked), and PIN prefix without email, phone, DOB, or street address.
- **Transaction Safety**: Inventory reserve, issue, and reconcile operations execute inside `BEGIN ... SELECT ... FOR UPDATE ... COMMIT` blocks to prevent negative stock, expired unit issuance, and race conditions.
- **Medical Safety**: Profile donation intervals never assert medical eligibility; clinical screening by qualified healthcare staff is explicitly required.
- **Audit Logging**: Administrative actions, verification decisions, inventory issuances, and donor reports write immutable entries to `audit_logs`.
