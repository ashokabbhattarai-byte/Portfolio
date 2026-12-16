BEGIN;
CREATE TABLE maintenance.report_budget (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  reduced_until timestamptz
);
REVOKE ALL ON maintenance.report_budget FROM PUBLIC;
INSERT INTO maintenance.report_budget DEFAULT VALUES;
COMMIT;
