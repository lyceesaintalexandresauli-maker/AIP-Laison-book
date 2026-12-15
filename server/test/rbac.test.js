import test from 'node:test';
import assert from 'node:assert/strict';
import {hasPermission} from '../src/rbac.js';

test('administrator can manage all academic and attachment workflows',()=>{
  for(const permission of ['academic:manage','companies:manage','programs:manage','placements:manage','logbooks:read','logbooks:review','assessments:read','assessments:write','certificates:manage'])assert.equal(hasPermission('admin',permission),true);
});

test('students can only read own placement and write own logbook',()=>{
  assert.equal(hasPermission('learner','placements:read'),true);
  assert.equal(hasPermission('learner','logbooks:write'),true);
  assert.equal(hasPermission('learner','logbooks:review'),false);
  assert.equal(hasPermission('learner','assessments:write'),false);
  assert.equal(hasPermission('learner','certificates:manage'),false);
});

test('teachers and company supervisors can review and assess but cannot administer programs',()=>{
  for(const role of ['teacher','company']){
    assert.equal(hasPermission(role,'placements:read'),true);
    assert.equal(hasPermission(role,'logbooks:review'),true);
    assert.equal(hasPermission(role,'assessments:write'),true);
    assert.equal(hasPermission(role,'assessments:manage'),false);
    assert.equal(hasPermission(role,'logbooks:manage'),false);
    assert.equal(hasPermission(role,'programs:manage'),false);
    assert.equal(hasPermission(role,'certificates:manage'),false);
  }
});

test('unknown roles and permissions are denied',()=>{
  assert.equal(hasPermission('unknown','academic:manage'),false);
  assert.equal(hasPermission('teacher','users:manage'),false);
});
