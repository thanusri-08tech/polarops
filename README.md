# POLAROPS — Integrated Polar Expedition Logistics & Asset Management System

POLAROPS is a static, framework-free web application built with **HTML5**, **CSS3**, **Vanilla JavaScript (ES6+)**, **Supabase JS CDN**, **Chart.js CDN**, and **Leaflet.js + OpenStreetMap**.

## Modules Implemented
- **Authentication & Session Management**: Login, Registration (default `viewer` role), Forgot Password, Password Reset, Logout, Session Persistence, Profile & Super-Admin Role Management.
- **Dashboard**: Live database KPIs, Expedition/Asset/Inventory Chart.js charts, Emergency Alerts, Upcoming Logistics, Recent Notifications, and Recent Activity.
- **Expeditions**: Full CRUD, search, region/status filters, sorting, pagination, and associated personnel/assets/logistics/inventory/weather detail view.
- **Personnel**: Directory, add/edit personnel, expedition assignment, and role-based restriction of sensitive contact fields.
- **Assets**: Full CRUD, assignment & return workflows, maintenance tracking.
- **Inventory**: Stock list, low-stock alerts, transaction history, and atomic Stock In / Stock Out / Transfer / Adjustment via `process_inventory_transaction` RPC.
- **Logistics**: Transport manifest CRUD, route/status tracking, search & filters.
- **Maintenance**: Work order lifecycle (`requested`, `approved`, `in_progress`, `completed`, `rejected`).
- **Emergencies**: Incident reporting (`low`, `medium`, `high`, `critical`), responder assignment, resolution tracking.
- **Weather Observations**: Stored/manually entered field weather observations (no fabricated live weather).
- **Interactive Polar Map**: Leaflet.js + OpenStreetMap displaying stored coordinates for expeditions, assets, logistics, emergencies, and weather stations.
- **Requests**: Supply/equipment/transport request submission and review workflow.
- **Notifications**: User-specific inbox with read/unread filtering and mark-as-read actions.
- **Activity Logs**: Read-only audit trail.
- **Document Management**: Private `expedition-documents` Supabase Storage bucket with expiring signed URLs.
- **Reports & Analytics**: 7 report modules with date/expedition/status filters, Chart.js visualization, CSV export, and print layout.

## Database Migrations
Apply the non-destructive SQL scripts in `migrations/` via the **Supabase SQL Editor**:
1. `migrations/001_inventory_rpc.sql` — Creates the atomic `process_inventory_transaction` RPC.
2. `migrations/002_rls_and_storage_policies.sql` — Enforces `viewer` default role on signup, prevents self-role escalation, secures `notifications` and `activity_logs`, and configures `expedition-documents` private storage policies.

## Netlify Deployment
- **Base directory**: *(empty)*
- **Build command**: *(empty)*
- **Publish directory**: `.`
- Configure Supabase **Authentication > URL Configuration** with your Netlify site URL (`https://your-site.netlify.app/login.html`, `https://your-site.netlify.app/reset-password.html`).
