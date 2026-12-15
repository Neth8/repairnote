# RepairNote

Lightweight, mobile-first Progressive Web App (PWA) & Android Capacitor app for tracking outsourced device repairs, included accessories, technician ETA updates, missing-item red alerts, and customer PDF invoices.

## Features
- **Focused Technician View:** Hides company-only controls (new repair creation, reports/PDF invoices, master items, system clean, delete buttons, and internal customer/staff metadata) when toggled to Technician View.
- **Live Notification Queue (5s Polling):** Displays newly added company jobs until the technician updates their status, and completed repairs (`repair_done`) until returned to the company (`returned_closed`), with full pagination and 5-second interval polling (no realtime WebSockets).
- **Password-Protected Delete & Clean Full System:** Delete individual repair jobs or wipe all jobs/history cleanly after password confirmation (`VITE_ADMIN_PASSWORD`, defaulting to `VITE_WORKSPACE_PIN` / `2026`).
- **Master Accessories List:** Add, edit, toggle, or delete common accessories to check off when dispatching a device.
- **Smart Auto-Suggest Memory:** Remembers previously entered models, customers, device categories, and staff names for instant dropdown selection.
