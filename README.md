# Shift Start

Shift Start is a white-label time clock PWA and optional Expo iOS wrapper, based on the IRM Time Clock interaction design. It includes clock punches, confirmation dialogs, paid and unpaid breaks, timecards, correction requests and approvals, a notification inbox, geofencing, reports, and administrative tools.

## Isolated setup
This codebase intentionally does **not** reuse the IRM D1 database, site coordinates, employee roster, API tokens, payroll dates, or Expo project ID. Never configure a real client's D1 or ADP binding using IRM values.

1. From `apps/shiftstart`, run `npm install`.
2. Run `npx wrangler d1 create shiftstart_db` and replace `REPLACE_WITH_NEW_D1_DATABASE_ID` in `wrangler.toml`.
3. Review `packages/shiftstart/tenant-payroll.js`: the example payroll schedule is not official.
4. Run `npx wrangler d1 migrations apply shiftstart_db --remote --config wrangler.toml`.
5. Provision an authorized admin and worksite using `node scripts/bootstrap-preview.mjs` with `SHIFTSTART_ADMIN_USERNAME`, `SHIFTSTART_ADMIN_PASSWORD`, `SHIFTSTART_ADMIN_NAME`, `SHIFTSTART_SITE_NAME`, `SHIFTSTART_SITE_LAT`, and `SHIFTSTART_SITE_LONG`. Follow the generated SQL instructions. No default login exists.
6. Deploy with `npx wrangler deploy --config wrangler.toml`. Protect access before connecting real employee data.
7. For the iOS wrapper, set `EXPO_PUBLIC_CLOCK_URL`, choose a distinct bundle ID and provision a **new** EAS project via `EAS_PROJECT_ID`.

Password mode is preview-only with simulated attendance. For production, use a managed identity provider and validate payroll rules, employee permissions, data retention, gateway integration, and security. This repository is not connected to ADP.
