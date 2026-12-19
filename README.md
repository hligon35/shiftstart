# Shift Start

Independent white-label time clock PWA and optional Expo iOS wrapper. Includes six punch actions with confirmation, paid breaks and unpaid lunches, timecards, correction requests and approvals, an inbox, geofencing, attendance reports, employee staging, schedules, and administrative settings.

## Provisioned setup

The dedicated D1 database includes the company-settings migration and a newly provisioned administrator whose email-code sign-in was verified through Shift Start's own Access application. No employee roster, passwords, worksites, or attendance data were imported. The independent Expo project is linked. Production and preview automatic builds remain disabled; application deployment, payroll approval/activation, native distribution, and live ADP synchronization are locked. Payroll remains unapproved.

On December 19, 2026, an explicitly authorized one-time manual preview release replaced the original placeholder at https://shiftstart.hligon.workers.dev. Worker version `f9f89455-6b94-41e4-b835-89a61845abec` contains application commit `4975ad9`, the dedicated database binding, and the independently verified owner identifier stored as a Worker secret. Access sign-in remains required; the release uses `APP_ENV=preview`, `ADP_MODE=simulated`, and disabled email delivery. No release flags were unlocked, and automatic builds remain disabled. Configure independently approved worksites before allowing punches.

## Local verification

The user-facing refinements from commit `423bfa7` were subsequently released with separate explicit authorization as Worker version `f20bb67f-d032-4b85-b94b-d33cd65e7e92`. This manual web update retains the same independent database, Access authentication, private owner secret, simulation mode, and disabled release flags. Both the site and `/api/me` redirect unauthenticated requests to secure sign-in. Worksite configuration remains pending company-provided details; no worksite data was created for this release. This web release does not distribute a new native iOS bundle or authorize future deployments.

The application uses employee-facing attendance labels, action-oriented sign-in and validation messages, and plain-language payroll status. Attendance saved without an ADP connection is labeled “Saved · payroll not connected”; estimated pay dates and draft policies remain clearly distinguished from approved payroll. The iOS wrapper shows connection and recovery controls without development banners or release diagnostics. The offline shell cache is versioned so updated wording replaces older cached screens after the next authorized web release.

Acceptance testing still requires a company-approved worksite and employee assignments, active tester identities in the dedicated sign-in policy, and verification after signing in on the deployed origin. Local tests use fictional records only. Payroll approval, live ADP traffic, automatic deployment, and native distribution remain disabled. The earlier one-time release authorization does not cover additional deployments.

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

## Company settings and payroll policy drafts

Each customer uses its own database. Authenticated employees see the company display name, logo, accessible brand color, and support link. Under Settings, authorized users can edit company/legal names, HTTPS logo and support URLs, and support email. Saving uses revision checks to reject stale edits and records the actor in the audit log. Native app identity and external Access login branding are separate from in-app company branding.

Company ownership is independent of an employee's administrative or supervisor job role. Migration `0007_company_settings.sql` bootstraps existing active administrators as owners; the private admin bootstrap scripts also create ownership for new instances. Owners retain all company permissions and cannot be demoted through permission assignment. Owners can delegate capabilities; delegated permission managers cannot grant capabilities they do not have or delegate permission-management authority. Inactive employees cannot receive grants. Revocation is enforced by the next API request.

| Permission | Allowed actions |
| --- | --- |
| `manage_company_settings` | Edit company branding and support details |
| `manage_payroll_settings` | Create immutable policy drafts, preview them, and submit them for review; existing compensation edits also require the administrative job role |
| `approve_payroll_policy` | Read and preview proposals; approval/activation remain locked in this release |
| `manage_permissions` | View assignments and delegate or revoke capabilities within the caller's authority |

Payroll versions support weekly or biweekly periods, IANA timezone, period/payday anchors, workweek start, overtime threshold/multiplier, weekly warning threshold, optional US federal bank-holiday adjustment, and explicitly listed unpaid holidays. Other pay frequencies and additional timekeeping rules are not implemented in this phase. The editor creates a new version rather than overwriting history. Each version records its parent, creator, proposed effective instant, immutable policy content, and draft/review status.

Preview shows the proposed calendar, workweek boundaries in the payroll timezone, and a fictional example week's earnings. It never applies the policy or submits payroll. Approve/activate endpoints return `PAYROLL_APPROVAL_LOCKED`, including for owners and delegated reviewers. All policy JSON is constrained to `approved: false` at the database level. Only the unapproved baseline is used by current timecards, reports, and scheduled reminders. Those consumers resolve policy settings through the database service rather than using a globally mutable configuration object.

The first calculation for a pay period saves an immutable policy snapshot shared by that company's timecards. Later drafts do not change the calculation policy for that period. This freezes policy selection, not attendance events or approved corrections; final payroll-period closing is a future feature.

Company APIs are authenticated and protected by the existing same-origin mutation checks: `/api/company`, `/api/company/settings`, `/api/company/permissions`, and `/api/company/payroll-policies`. Version actions are `/{id}/preview` and `/{id}/submit`; updates/deletes of policy content and period snapshots are rejected. Company APIs cannot alter infrastructure flags, credentials, company ownership, live ADP mode, or native project identity. Provider submission and reconciliation fail closed while `liveAdpEnabled` is false, even if gateway credentials are supplied.

## Independent infrastructure required before deployment

Application deployments, EAS builds, and OTA publishing are explicitly disabled in the checked-in infrastructure configuration. Database migrations have a separate guard that matches the dedicated account and database IDs, so schema setup does not require payroll approval or an application deployment. No database, employee roster, authentication application, payroll gateway, notification sender, site coordinates, or EAS project is inherited from another tenant.

1. The independently provisioned `shiftstart_db` is recorded in `infrastructure.json` and `apps/shiftstart/wrangler.toml`. Apply repository migrations with `npm run db:remote`, which checks this account/database pairing before changing the schema. Never substitute an existing client's database.
2. Use Settings → Payroll policies to prepare employer-reviewed proposals. The initial UTC timezone, anchors, Sunday midnight workweek, and holiday choices are unapproved examples. Bank holidays affect payday only when selected; unpaid holidays are separate explicit dates. Do not edit the example source file to activate policies. Approval and activation need a future authorized release; these calculations remain unofficial estimates.
3. A dedicated Cloudflare Access application and `Shift Start Administrator` policy protect all URLs for the `shiftstart` Worker, including production, previews, and `/api/*`. The only allowed login method is email one-time PIN. The application audience and policy are independent of every other app; the hosting account's Access issuer is shared. The checked-in Worker configuration uses Access, with test password login and geofence bypass disabled. After independently verifying the administrator through this application, `scripts/bootstrap-access-admin.mjs` generates private provisioning SQL from `SHIFTSTART_ADMIN_EMAIL` and `SHIFTSTART_ADMIN_SUBJECT`. `WORKSITE_OWNER_SUBJECT` must be supplied privately at the first authorized release to allow worksite changes. Do not copy identities or accounts from another app.
4. Set the dedicated worksite, employee assignments, classifications, and authorized identities. Employee creation stages inactive records; invitations and activation require the independent identity provider. For a fictional preview administrator, use `scripts/bootstrap-preview.mjs` with `SHIFTSTART_ADMIN_USERNAME`, `SHIFTSTART_ADMIN_PASSWORD`, `SHIFTSTART_ADMIN_NAME`, `SHIFTSTART_SITE_NAME`, `SHIFTSTART_SITE_LAT`, and `SHIFTSTART_SITE_LONG`. The generated SQL contains a password hash and must stay private. Never commit it. Geofencing bypass requires all isolated preview flags and cannot apply in production.
5. Keep `EMAIL_ENABLED=false` until an independent notification sender is configured. For email, set `RESEND_FROM_ADDRESS` (for example `Shift Start <clock@example.com>`), `RESEND_VERIFIED_FROM_DOMAIN` matching that address, and `RESEND_API_KEY` as a Worker secret. Inbox notifications work with email disabled. Delivery uses a durable outbox, idempotency, opt-outs, retry limits, and delivery reconciliation.
6. Keep `ADP_MODE=simulated` until an authorized gateway is separately configured. Live mode requires `ADP_GATEWAY_URL`, `ADP_GATEWAY_ALLOWED_HOST`, `ADP_GATEWAY_TOKEN` as a secret, and independently linked employee worker IDs. Redirects are refused. Uncertain submissions persist as `UNKNOWN`; status reconciliation never resubmits them. Approved corrections affect the local timecard and clock state but are not posted to payroll.
7. Keep `infrastructure.json` → `deploymentsEnabled` false and keep Cloudflare production and preview builds disabled. The normal deployment command remains blocked and also requires employer payroll approval and `SHIFTSTART_INFRASTRUCTURE_READY=true`; the environment flag alone cannot unlock it. The December 19 manual preview was a one-time user-authorized exception performed directly with Wrangler while preserving every release flag. It does not authorize subsequent deployments, native distribution, payroll approval, or live ADP traffic.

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
