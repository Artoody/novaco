CREATE TABLE staff_managers (
  staff_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id),
  manager_id TEXT NOT NULL REFERENCES accounts(id),
  CHECK (staff_id <> manager_id)
);
CREATE INDEX staff_managers_manager ON staff_managers(manager_id);

CREATE TABLE case_staff_assignments (
  case_id TEXT PRIMARY KEY NOT NULL REFERENCES cases(id),
  staff_id TEXT NOT NULL REFERENCES accounts(id),
  manager_id TEXT NOT NULL REFERENCES accounts(id),
  CHECK (staff_id <> manager_id)
);
CREATE INDEX case_staff_assignments_staff ON case_staff_assignments(staff_id);
CREATE INDEX case_staff_assignments_manager ON case_staff_assignments(manager_id);
