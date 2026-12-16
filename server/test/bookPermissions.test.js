import test from 'node:test';
import assert from 'node:assert/strict';
import {canEditBookField,forbiddenBookFields} from '../src/bookPermissions.js';
import {canEditBookField as canEditInClient} from '../../client/src/bookPermissions.js';

test('learners edit profile and self-assessment fields only',()=>{
  assert.equal(canEditBookField('learner','l_name'),true);
  assert.equal(canEditBookField('learner','p_supmail'),true);
  assert.equal(canEditBookField('learner','sh1'),true);
  assert.equal(canEditBookField('learner','cp0'),false);
  assert.equal(canEditBookField('learner','l_unrecognized'),false);
  assert.equal(canEditBookField('learner','a10i'),false);
});

test('teachers edit school-assigned academic fields only',()=>{
  assert.equal(canEditBookField('teacher','cp7'),true);
  assert.equal(canEditBookField('teacher','vc1_2'),true);
  assert.equal(canEditBookField('teacher','q0'),true);
  assert.equal(canEditBookField('teacher','e_com'),false);
  assert.equal(canEditBookField('teacher','l_name'),false);
});

test('company supervisors edit company profile and evaluation, not ownership',()=>{
  assert.equal(canEditBookField('company','c_name'),true);
  assert.equal(canEditBookField('company','c_supmail'),false);
  assert.equal(canEditBookField('company','e_com'),true);
  assert.equal(canEditBookField('company','e0_0'),true);
  assert.equal(canEditBookField('company','a10i'),false);
  assert.equal(canEditBookField('company','s_rate'),false);
});

test('unknown roles and unauthorized changes are denied',()=>{
  assert.equal(canEditBookField('admin','l_name'),false);
  assert.deepEqual(forbiddenBookFields('teacher',{cp0:'',l_name:'Name'}),['l_name']);
});

test('client and API enforce the same field permissions',()=>{
  const keys=['l_name','p_supmail','s_rate','cp0','d_start','v0_0','q0','m_theory','e0_0','e_com','c_name','c_supmail','a10i'];
  for(const role of ['learner','teacher','company','admin'])
    for(const key of keys)
      assert.equal(canEditInClient(role,key),canEditBookField(role,key),role+' permission for '+key);
});
