# Database Migrations & Development Setup

## Migration Files
- `database/migrations/001_initial_schema.sql`: Creates PostgreSQL enums, all 12 core tables (`profiles`, `donor_profiles`, `organizations`, `organization_members`, `blood_requests`, `request_matches`, `donations`, `blood_units`, `inventory_transactions`, `notifications`, `verification_records`, `audit_logs`) plus `contact_inquiries`, constraints, indexes, and `updated_at` triggers.
- `database/migrations/002_rls_policies.sql`: Enables Row Level Security on all tables and defines Supabase `auth.uid()` policies.
- `database/migrations/003_inventory_and_request_functions.sql`: Adds PL/pgSQL transaction functions `reserve_blood_unit` and `issue_blood_unit`.

## Running Migrations via CLI
```bash
# Ensure backend/.env has DATABASE_URL configured
npm --prefix backend run migrate

# To include development seed data:
npm --prefix backend run migrate -- --seed

# If running against plain local PostgreSQL without Supabase auth.uid():
SKIP_RLS_MIGRATION=true npm --prefix backend run migrate -- --seed
```

## Development Commands
```bash
# Run both Express API (port 4000) and Vite React app (port 5173)
npm run dev

# Run backend or frontend individually
npm run dev:backend
npm run dev:frontend
```
