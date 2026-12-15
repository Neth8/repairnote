# RepairNote

Lightweight, mobile-first Progressive Web App (PWA) & Android Capacitor app for tracking outsourced device repairs, included accessories, technician ETA updates, missing-item red alerts, and customer PDF invoices.

## Features
- **Zero-Login Workspace PIN:** Simple shared workspace PIN (`2026` by default) with Company vs. Technician view toggle—ideal for iPhone/iPad Safari PWA and Android APK.
- **Master Accessories List:** Pre-configure common accessories (Power Adapter, USB Cable, Spindles, etc.) to check off when dispatching a device.
- **Two-Way Accessory Verification & Red Alerts:** Technician checks items received upon handover; company verifies returned items upon completion. Missing items automatically flag the job in **Red**.
- **Mandatory Change Notes & Audit Trail:** Every status change and estimated return date edit requires a reason note and appends to a permanent history log visible to everyone.
- **Client-Side PDF Invoices & Summary Reports:** Generate customer-ready PDF invoices and date-filtered summary reports directly in the browser without server load.
- **Database Egress Efficient:** Uses `repairnote_` prefixed tables, JSONB checklists, paginated range queries, and lazy-loaded history logs.

## Setup Instructions
1. Run `supabase_schema.sql` in your Supabase SQL Editor.
2. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Add the same secrets (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_WORKSPACE_PIN`) to **GitHub Repo → Settings → Secrets and variables → Actions** and enable **GitHub Pages (Source: GitHub Actions)**.
