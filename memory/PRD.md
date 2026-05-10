# Digital Vault ERP — Gardenia Public School

**Developed by**: PR TECH SRIJAN
**Date created**: 2026-02-10

## Original Problem Statement
Build a Digital Vault ERP for Gardenia Public School: digitalize staff documents into a "Secure Vault". Modern Blue & White (#1a3c5a) 3D Professional theme. Fixed sidebar (240–260px gradient) + main content area. Pages: Login (split-screen), Dashboard (3D stat cards), Add Staff (3 sections: Identity / Financials / Scan Vault with 4-way document upload showing READY status when file selected), Staff Records (Active/Inactive filters), Data Backup (ZIP), Recycle Bin (soft delete), User Control (per-button permissions, "Permission Not Granted: Contact Priyanshu Rajput" alert), A4 Dual Receipt (Teacher Copy + School Copy with Cut Here line). Originally requested PHP+MySQL — built on supported React + FastAPI + MongoDB stack.

## Tech Stack
- **Backend**: FastAPI + Motor (MongoDB) + bcrypt + PyJWT
- **Frontend**: React 19 + react-router-dom v7 + Tailwind + shadcn/ui + lucide-react + sonner
- **Auth**: JWT (httpOnly cookie + Bearer fallback)
- **Storage**: Emergent Object Storage (PDFs/images) with auth-protected `/api/files/{id}` download
- **Fonts**: Manrope (display) + IBM Plex Sans (body)

## User Personas
- **Admin** (Priyanshu Rajput) — full access, manages users & permissions
- **Staff users** — granular permissions (add/edit/delete/backup/restore/manage_users)

## Implemented (2026-02-10)
- JWT auth with bcrypt; admin auto-seeded (`admin@gardenia.com / Admin@123`)
- Staff CRUD with soft delete + restore + permanent purge (admin only)
- Document uploads to Emergent Object Storage: Aadhaar, PAN, Passbook, Marksheet, Profile Photo
- Auth-protected file streaming endpoint
- ZIP backup endpoint with CSV manifest + branch/status/staff folder structure
- User management with per-permission switches
- Frontend: Login (split-screen), Dashboard (3D cards + Vault Health), Add Staff (3 sections with green READY upload state), Staff Records (filters + search), Active/Inactive views, Recycle Bin, Data Backup, User Control, A4 dual-receipt print page
- 100% backend tests + frontend smoke tests passing

## Iteration 2 (2026-02-10)
- **Bug fixes**: AddStaff input focus loss (Section/Field moved out of render closure); sidebar hides admin-only & permission-gated items; backend permission enforcement via `require_perm()` dependency
- **Inactive date** auto-tracked on status change
- **Original Documents** field (submitted Y/N + serial_no + notes per doc); pending stat now uses original_docs
- **Document Preview** modal in Staff Records (image + PDF iframe)
- **Document Issue/Return** system: issue with reason/expected_return, mark returned, duration tracking, dual-A4 receipts on both events
- **Dashboard**: "Issued Documents" stat card
- **Activity History** (admin only) with user + action filters; auto-logs login/logout/CRUD/upload/issue/return
- **Form Builder** (admin only): add custom fields (text/number/date/textarea/dropdown) per section; add custom doc upload slots
- **Backup ZIP**: per-staff PDF generated (photo + identity + financials + originals table)
- **Branding**: "Made with Emergent" badge hidden via CSS, replaced with "MADE WITH PR TECH SRIJAN" pill
- **Tests**: 41/41 backend + frontend smoke 100% passing

## Iteration 3 (2026-02-10)
- **Original Documents** simplified to **Marksheet only** (Aadhaar/PAN/Passbook removed); Pending stat uses only `original_docs.marksheet.submitted`
- **Admin Control Panel** (`/settings`) — edit school name, tagline, logo, login bg image, login title/subtitle
- **Staff ID Generator** — admin-configurable prefix + next number + zero-padding; auto-increments atomically on staff create
- **Public branding endpoints** (`/api/public/branding`, `/api/public/files/:id`) — Login page reads custom branding without auth
- **Form Builder** now lists 17 default fields + 5 default docs as read-only (locked) with custom-add below
- **Inactive duration** computed from joining → inactive_date (or "present"); shown in Records and Receipt
- **Print Receipt** updated to include Staff Code, Service Duration, Marksheet original entry
- **Backup PDF** header now includes Staff Code

## Backlog (P1)
- Brute-force lockout on `/api/auth/login` (5 fails / 15 min)
- Migrate FastAPI startup events → lifespan handlers
- Split server.py into routers (auth/staff/files/users)
- Bulk import (CSV) of staff records
- Password reset email flow
- Audit log for sensitive actions (delete/permission change)

## Backlog (P2)
- Multi-language UI (Hindi/English toggle)
- Excel export in addition to ZIP
- Birthday/anniversary reminders dashboard widget
- Per-staff timeline (joinings, salary changes)

## Test Credentials
See `/app/memory/test_credentials.md`

## Key Files
- `/app/backend/server.py` — single-file FastAPI app
- `/app/frontend/src/App.js`, `/app/frontend/src/layout/AppShell.jsx`
- `/app/frontend/src/pages/{LoginPage,DashboardHome,AddStaff,StaffRecords,RecycleBin,DataBackup,UserControl,StaffReceipt}.jsx`
- `/app/frontend/src/context/AuthContext.js`, `/app/frontend/src/lib/api.js`
