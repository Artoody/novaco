'use strict';

const { check, object, decode, encode, iso } = require('./db');
const { required, getAccount, username, goodText, audit } = require('./auth');
const { SV, admin, permission, stepOf, validId, caseAssignment } = require('./policy');
const { getCase, inbox } = require('./cases');

function isEmployee(account) {
  return account?.kind === 'staff' || account?.kind === 'support';
}

function unitEmployee(account) {
  return account?.kind === 'staff' && account.role === 'unit' && account.status === 'active';
}

function managerId(db, staffId) {
  return db.prepare('SELECT manager_id FROM staff_managers WHERE staff_id=?').pluck().get(staffId) || null;
}

function hasManagedService(account) {
  return unitEmployee(account) && Object.values(decode(account.data).perm || {}).includes('manager');
}

function staffPermissions(values) {
  check(object(values), 400, 'invalid_permission');
  const entries = Object.entries(values);
  check(entries.every(([service, level]) =>
    Object.hasOwn(SV, service) && ['expert', 'manager', 'observer'].includes(level)), 400, 'invalid_permission');
  return Object.fromEntries(entries);
}

function setManager(db, employee, supervisor) {
  if (supervisor === null) {
    db.prepare('DELETE FROM staff_managers WHERE staff_id=?').run(employee.id);
    return;
  }
  check(validId(supervisor) && unitEmployee(employee) && hasManagedService(getAccount(db, supervisor)),
    400, 'invalid_staff_manager');
  const seen = new Set([employee.id]);
  let cursor = supervisor;
  while (cursor) {
    check(!seen.has(cursor), 400, 'invalid_staff_manager');
    seen.add(cursor);
    cursor = managerId(db, cursor);
  }
  db.prepare(`INSERT INTO staff_managers(staff_id,manager_id) VALUES(?,?)
    ON CONFLICT(staff_id) DO UPDATE SET manager_id=excluded.manager_id`).run(employee.id, supervisor);
}

function eligibleAssignee(db, manager, staff, service) {
  return unitEmployee(manager) && !manager.force_change && permission(manager, service) === 'manager' &&
    unitEmployee(staff) && !staff.force_change && permission(staff, service) === 'expert' &&
    managerId(db, staff.id) === manager.id;
}

function assignmentAudit(db, request, action, row) {
  audit(db, request, `case.staff.${action} ${row.case_id} ${row.staff_id} ${row.manager_id}`);
}

function clearAssignment(db, request, row, action) {
  db.prepare('DELETE FROM case_staff_assignments WHERE case_id=?').run(row.case_id);
  db.prepare('UPDATE cases SET version=version+1,updated_at=? WHERE id=?').run(iso(), row.case_id);
  assignmentAudit(db, request, action, row);
}

function reconcileStaff(db, request, employee) {
  if (!hasManagedService(employee)) {
    db.prepare(`UPDATE accounts SET version=version+1 WHERE id IN
      (SELECT staff_id FROM staff_managers WHERE manager_id=?)`).run(employee.id);
    db.prepare('DELETE FROM staff_managers WHERE manager_id=?').run(employee.id);
  }
  const changed = [];
  const assignments = db.prepare(`SELECT a.*, c.svc, c.cur
    FROM case_staff_assignments a JOIN cases c ON c.id=a.case_id
    WHERE a.staff_id=? OR a.manager_id=?`).all(employee.id, employee.id);
  for (const assignment of assignments) {
    if (stepOf(assignment.svc, assignment.cur)?.k === 'end') continue;
    if (eligibleAssignee(db, getAccount(db, assignment.manager_id), getAccount(db, assignment.staff_id), assignment.svc)) continue;
    clearAssignment(db, request, assignment, 'return');
    changed.push({ collection: 'cases', id: assignment.case_id });
  }
  return changed;
}

function staffTarget(db, request) {
  check(admin(required(request)));
  const target = getAccount(db, request.params.id);
  check(isEmployee(target) && target.status === 'active', 404, 'staff_missing');
  check(Number.isSafeInteger(request.body?.version) && target.version === request.body.version, 409, 'stale_record');
  return target;
}

function staffRoutes(app, {db, broadcast, projected}) {
  app.patch('/api/staff/:id', async request => {
    const { target, affected, previousManager } = db.transaction(() => {
      const current = staffTarget(db, request);
      const previousManager = managerId(db,current.id);
      const body = request.body;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const userName = username(body.username);
      check(Object.keys(body).every(key => ['name', 'username', 'role', 'perm', 'managerId', 'desk', 'subs', 'version'].includes(key)) &&
        goodText(name, 200) && userName && userName !== 'admin' && userName.length <= 100, 400, 'invalid_account');
      check(['unit', 'ceo', 'sup', 'support'].includes(body.role), 400, 'invalid_role');
      const perm = staffPermissions(body.perm);
      check(body.role === 'unit' || (!Object.keys(perm).length && body.managerId === null), 400, 'invalid_role');
      check(!db.prepare('SELECT 1 FROM accounts WHERE username=? AND id<>?').get(userName, current.id), 409, 'username_taken');

      const kind = body.role === 'support' ? 'support' : 'staff';
      const data = decode(current.data);
      const {desk: deskBefore, subs: subsBefore, ...rest} = data;
      // Experts with the ticket desk answer every ticket and send tickets to other experts.
      const deskNow = body.role === 'unit' && (body.desk === undefined ? deskBefore === 1 : body.desk === true);
      const subsNow = body.role === 'unit' && (body.subs === undefined ? subsBefore === 1 : body.subs === true);
      db.prepare(`UPDATE accounts SET name=?,username=?,kind=?,role=?,data=?,version=version+1 WHERE id=?`)
        .run(name, userName, kind, body.role, encode({...rest, perm, ...(deskNow ? {desk: 1} : {}), ...(subsNow ? {subs: 1} : {})}), current.id);
      const target = getAccount(db, current.id);
      setManager(db, target, body.managerId);
      audit(db, request, 'staff.edit '+target.id);
      const affected = reconcileStaff(db, request, target);
      if (userName !== current.username || target.role !== current.role ||
          Object.keys({...data.perm,...perm}).some(service => data.perm?.[service] !== perm[service])) {
        db.prepare('DELETE FROM sessions WHERE account_id=?').run(target.id);
      }
      return { target, affected, previousManager };
    })();
    const roster = [...new Set([previousManager,managerId(db,target.id)].filter(Boolean))];
    broadcast([{ collection: 'staff', id: target.id }, ...roster.map(id=>({collection:'staff-roster',id})), ...affected]);
    return { state: projected(db, request.account) };
  });

  app.post('/api/staff/:id/deactivate', async request => {
    const { target, affected, previousManager } = db.transaction(() => {
      const current = staffTarget(db, request);
      const previousManager = managerId(db,current.id);
      db.prepare("UPDATE accounts SET status='disabled',version=version+1 WHERE id=?").run(current.id);
      // Open tickets of this person go back to the desk.
      db.prepare("UPDATE chats SET assignee=NULL,version=version+1 WHERE assignee=? AND status<>'done'").run(current.id);
      db.prepare('DELETE FROM sessions WHERE account_id=?').run(current.id);
      const target = getAccount(db, current.id);
      setManager(db, target, null);
      audit(db, request, 'staff.deactivate '+target.id);
      return { target, previousManager, affected: reconcileStaff(db, request, target) };
    })();
    if(previousManager) affected.push({collection:'staff-roster',id:previousManager});
    broadcast([{ collection: 'staff', id: target.id }, ...affected]);
    return { state: projected(db, request.account) };
  });

  // A former employee comes back with the same username, password and service permissions.
  app.post('/api/staff/:id/activate', async request => {
    check(admin(required(request)));
    const target = db.transaction(() => {
      const current = getAccount(db, request.params.id);
      check(isEmployee(current) && current.status === 'disabled', 404, 'staff_missing');
      check(Number.isSafeInteger(request.body?.version) && current.version === request.body.version, 409, 'stale_record');
      db.prepare("UPDATE accounts SET status='active',version=version+1 WHERE id=?").run(current.id);
      audit(db, request, 'staff.activate '+current.id);
      return getAccount(db, current.id);
    })();
    broadcast([{ collection: 'staff', id: target.id }]);
    return { state: projected(db, request.account) };
  });

  app.patch('/api/cases/:id/assignment', async request => {
    const manager = required(request);
    const {staffId, version} = request.body || {};
    const caseId = request.params.id;
    db.transaction(() => {
      const row = getCase(db, caseId);
      check(row && unitEmployee(manager) && permission(manager, row.svc) === 'manager');
      const stage = stepOf(row.svc, row.cur);
      check(stage && stage.k !== 'end', 409, 'case_closed');
      check(Number.isSafeInteger(version) && row.version === version, 409, 'stale_record');
      const previous = caseAssignment(db, caseId);
      check(!previous || previous.manager_id === manager.id);

      if (staffId === null) {
        if (previous) clearAssignment(db, request, {...previous,case_id:caseId}, 'release');
        return;
      }
      const staff = validId(staffId) && getAccount(db, staffId);
      check(eligibleAssignee(db, manager, staff, row.svc), 403, 'ineligible_assignee');
      if (previous?.staff_id === staff.id) return;
      if (previous) assignmentAudit(db, request, 'replace', {...previous,case_id:caseId});
      db.prepare(`INSERT INTO case_staff_assignments(case_id,staff_id,manager_id) VALUES(?,?,?)
        ON CONFLICT(case_id) DO UPDATE SET staff_id=excluded.staff_id,manager_id=excluded.manager_id`)
        .run(caseId, staff.id, manager.id);
      db.prepare('UPDATE cases SET version=version+1,updated_at=? WHERE id=?').run(iso(), caseId);
      assignmentAudit(db, request, 'assign', {case_id:caseId,staff_id:staff.id,manager_id:manager.id});
      inbox(db, staff.id, {title:SV[row.svc].t,text:'این پرونده برای پیگیری به شما ارجاع شد.',caseId});
    })();
    broadcast([{ collection: 'cases', id: caseId }]);
    return { state: projected(db, manager) };
  });
}

module.exports = { staffRoutes, managerId, setManager };
