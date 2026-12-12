-- This database belongs to one independent Shift Start customer.
CREATE TABLE company_settings (
 id TEXT PRIMARY KEY CHECK(id='shiftstart'),
 display_name TEXT NOT NULL DEFAULT 'Shift Start',
 legal_name TEXT NOT NULL DEFAULT '',
 brand_color TEXT NOT NULL DEFAULT '#0d7573',
 logo_url TEXT NOT NULL DEFAULT '',
 support_email TEXT NOT NULL DEFAULT '',
 support_url TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT REFERENCES employees(id),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO company_settings(id) VALUES('shiftstart');
CREATE TABLE company_owners (
 employee_id TEXT PRIMARY KEY REFERENCES employees(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Bootstrap existing active administrators only. Later admin roles do not grant ownership.
INSERT INTO company_owners(employee_id) SELECT id FROM employees WHERE role='admin' AND active=1;
CREATE TABLE company_permission_assignments (
 employee_id TEXT PRIMARY KEY REFERENCES employees(id),
 permissions_json TEXT NOT NULL CHECK(json_valid(permissions_json)),
 revision INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT NOT NULL REFERENCES employees(id),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE payroll_policy_versions (
 id TEXT PRIMARY KEY,
 version INTEGER NOT NULL UNIQUE,
 status TEXT NOT NULL CHECK(status IN ('BASELINE','DRAFT','REVIEW')),
 name TEXT NOT NULL,
 effective_at TEXT NOT NULL,
 policy_json TEXT NOT NULL CHECK(json_valid(policy_json) AND json_extract(policy_json,'$.approved')=0),
 based_on_id TEXT REFERENCES payroll_policy_versions(id),
 created_by TEXT REFERENCES employees(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 submitted_by TEXT REFERENCES employees(id),
 submitted_at TEXT
);
INSERT INTO payroll_policy_versions(id,version,status,name,effective_at,policy_json) VALUES(
 'shiftstart-baseline',1,'BASELINE','Unapproved example policy','1970-01-01T00:00:00.000Z',
 '{"approved":false,"periodAnchor":"2026-01-04","paydayAnchor":"2026-01-16","timeZone":"UTC","workweekStartDay":0,"workweekStartHour":0,"bankHolidayCalendar":"NONE","paydayAdjustment":"NONE","payFrequency":"BIWEEKLY","weeklyOvertimeMinutes":2400,"overtimeMultiplier":1.5,"warningMinutes":2100,"unpaidHolidays":[]}'
);
CREATE TRIGGER payroll_policy_content_immutable BEFORE UPDATE OF id,version,name,effective_at,policy_json,based_on_id,created_by,created_at ON payroll_policy_versions
 BEGIN SELECT RAISE(ABORT,'Create a new payroll policy version'); END;
CREATE TRIGGER payroll_policy_no_delete BEFORE DELETE ON payroll_policy_versions
 BEGIN SELECT RAISE(ABORT,'Payroll policy history is retained'); END;
CREATE TABLE payroll_period_snapshots (
 period_from TEXT NOT NULL,
 period_to TEXT NOT NULL,
 policy_version_id TEXT NOT NULL REFERENCES payroll_policy_versions(id),
 policy_json TEXT NOT NULL CHECK(json_valid(policy_json)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(period_from,period_to)
);
CREATE TRIGGER payroll_snapshot_no_update BEFORE UPDATE ON payroll_period_snapshots
 BEGIN SELECT RAISE(ABORT,'Payroll period policy is immutable'); END;
CREATE TRIGGER payroll_snapshot_no_delete BEFORE DELETE ON payroll_period_snapshots
 BEGIN SELECT RAISE(ABORT,'Payroll period policy is retained'); END;
