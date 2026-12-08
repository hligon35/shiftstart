# Shift Start

Independent white-label time clock PWA and optional Expo iOS wrapper. Includes six punch actions with confirmation, paid breaks and unpaid lunches, timecards, correction requests and approvals, an inbox, geofencing, attendance reports, employee staging, schedules, and administrative settings.

## Provisioned setup

The dedicated D1 database has all five migrations and a newly provisioned administrator whose email-code sign-in was verified through Shift Start's own Access application. No employee roster, passwords, worksites, or attendance data were imported. The independent Expo project is linked. Production and preview automatic builds remain disabled; application deployment and native distribution are also locked in the repository. Payroll remains unapproved.

The protected Worker still serves its original placeholder. This repository's application code, database binding, and private owner setting will be activated only with a future authorized release. The verified owner subject is staged locally in ignored `.dev.vars`; it must be set as a private Worker variable or secret during that release. Configure independently approved worksites before allowing punches.

## Local verification

Use Node.js 24 or later. Dependency lockfiles are committed for both applications.

```sh
cd apps/shiftstart
npm ci
npm test
npm run build
npm run db:local
npm run dev
```

The Worker build is a **dry run**. It does not deploy or modify remote data. Tests use an in-memory SQLite database with all real migrations, fictional accounts, mocked external services, and browser DOM integration tests.

```sh
cd apps/shiftstart-ios
npm ci
npm test
npx expo install --check
npm run doctor
npm run build
```

The iOS build exports a local Metro/Hermes bundle. A signed native archive and physical-device checks require macOS/Xcode or a separately configured EAS project. Nothing is uploaded by `npm run build`. CI only runs tests and local builds; it has no deployment job or infrastructure credentials.

## Independent infrastructure required before deployment

Application deployments, EAS builds, and OTA publishing are explicitly disabled in the checked-in infrastructure configuration. Database migrations have a separate guard that matches the dedicated account and database IDs, so schema setup does not require payroll approval or an application deployment. No database, employee roster, authentication application, payroll gateway, notification sender, site coordinates, or EAS project is inherited from another tenant.

1. The independently provisioned `shiftstart_db` is recorded in `infrastructure.json` and `apps/shiftstart/wrangler.toml`. Its five migrations have been applied. Never substitute an existing client's database. `npm run db:remote` checks this account/database pairing before changing the schema.
2. Review `packages/shiftstart/tenant-payroll.js` with the employer. The UTC timezone, period/payday anchors, Sunday midnight workweek, and holiday choices are examples. Set `approved: true` only after approval. `PAYROLL_HOLIDAYS` accepts comma-separated employer-approved unpaid dates; bank holidays affect payday only when explicitly enabled in the policy. These calculations remain unofficial estimates.
3. A dedicated Cloudflare Access application and `Shift Start Administrator` policy protect all URLs for the `shiftstart` Worker, including production, previews, and `/api/*`. The only allowed login method is email one-time PIN. The application audience and policy are independent of every other app; the hosting account's Access issuer is shared. The checked-in Worker configuration uses Access, with test password login and geofence bypass disabled. After independently verifying the administrator through this application, `scripts/bootstrap-access-admin.mjs` generates private provisioning SQL from `SHIFTSTART_ADMIN_EMAIL` and `SHIFTSTART_ADMIN_SUBJECT`. `WORKSITE_OWNER_SUBJECT` must be supplied privately at the first authorized release to allow worksite changes. Do not copy identities or accounts from another app.
4. Set the dedicated worksite, employee assignments, classifications, and authorized identities. Employee creation stages inactive records; invitations and activation require the independent identity provider. For a fictional preview administrator, use `scripts/bootstrap-preview.mjs` with `SHIFTSTART_ADMIN_USERNAME`, `SHIFTSTART_ADMIN_PASSWORD`, `SHIFTSTART_ADMIN_NAME`, `SHIFTSTART_SITE_NAME`, `SHIFTSTART_SITE_LAT`, and `SHIFTSTART_SITE_LONG`. The generated SQL contains a password hash and must stay private. Never commit it. Geofencing bypass requires all isolated preview flags and cannot apply in production.
5. Keep `EMAIL_ENABLED=false` until an independent notification sender is configured. For email, set `RESEND_FROM_ADDRESS` (for example `Shift Start <clock@example.com>`), `RESEND_VERIFIED_FROM_DOMAIN` matching that address, and `RESEND_API_KEY` as a Worker secret. Inbox notifications work with email disabled. Delivery uses a durable outbox, idempotency, opt-outs, retry limits, and delivery reconciliation.
6. Keep `ADP_MODE=simulated` until an authorized gateway is separately configured. Live mode requires `ADP_GATEWAY_URL`, `ADP_GATEWAY_ALLOWED_HOST`, `ADP_GATEWAY_TOKEN` as a secret, and independently linked employee worker IDs. Redirects are refused. Uncertain submissions persist as `UNKNOWN`; status reconciliation never resubmits them. Approved corrections affect the local timecard and clock state but are not posted to payroll.
7. Keep `infrastructure.json` → `deploymentsEnabled` false and keep Cloudflare production and preview builds disabled until verification and explicit release authorization. A release also requires employer payroll approval and `SHIFTSTART_INFRASTRUCTURE_READY=true`; the environment flag alone cannot unlock deployment. Runtime bindings and private owner settings will be applied only with that future authorized application release. Infrastructure provisioning has not deployed this repository's application code.

## iOS identity and navigation

The wrapper defaults to the `shiftstart` slug/scheme and `com.alphazonelabs.shiftstart` bundle identifier. Set `SHIFTSTART_IOS_BUNDLE_ID` if a different dedicated identifier is needed. Set `EXPO_PUBLIC_CLOCK_URL` to the exact protected HTTPS origin, without a path or credentials. Configure **every** required login origin explicitly in comma-separated `EXPO_PUBLIC_CLOCK_LOGIN_ORIGINS`; unrelated Access tenants are blocked.

The independent EAS project is [@azlabsllc-prod/shiftstart](https://expo.dev/accounts/azlabsllc-prod/projects/shiftstart). Its UUID, owner, protected Worker origin, and login origin are checked into `apps/shiftstart-ios/project.config.json`. Environment variables may override the origins or identity explicitly. `distributionEnabled` is false: OTA updates, EAS builds, and publishing remain disabled even with a project UUID and readiness environment flag. No cloud build or update was published during setup. The included native shell is labeled preview/non-payroll and should only target an isolated simulation until a production distribution is approved. It preserves cookies on resume, refreshes page data, includes safe-area padding, allows location permission for punches, and provides retry/error handling.

## Verification coverage

| Area | Automated checks |
| --- | --- |
| Clock | Six actions, confirmation UI, ordering, atomic competing submissions, retry IDs, geofence policy |
| Timecard | Paid/unpaid intervals, overtime allocation, approved corrections, range/daily totals, neutral calendar |
| Request | Submission/history UI, idempotency, scoped approval, duplicate review, offline ownership |
| Settings | Role visibility, email preference UI, schedule permissions, roster/report authorization |
| Attendance API | Real migration SQL, authenticated routing, CSRF, production preview restrictions, uncertain provider recovery |
| Notifications | Inbox display/deletion, recipient isolation, outbox persistence, sender configuration, opt-out and delivery reconciliation |
| Offline | Cached startup, encrypted vault, passphrase recovery and isolated storage |
| iOS | Config identity, HTTPS/login origin restrictions, distribution guards, local iOS bundle |

Physical-device location prompts, native safe areas, real identity-provider redirects, live email delivery, and payroll integration require independently configured services and device acceptance testing before launch.
