import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTeacherReport} from '../src/teacherReportRules.js';

const report={
  week_start:'2026-12-14',
  classes_taught:'Level 3 mechanics',
  lessons_taught:'Completed the engine maintenance unit.',
  learner_progress:'Most learners completed the practical assessment.',
  challenges:'',
  support_needed:''
};

test('normalizes a weekly teaching report and permits optional notes to be empty',()=>{
  assert.deepEqual(normalizeTeacherReport(report,'2026-12-16'),{
    report:{...report,challenges:null,support_needed:null}
  });
});

test('requires a valid Monday week start that is not in the future',()=>{
  assert.match(normalizeTeacherReport({...report,week_start:'2026-12-15'},'2026-12-16').error,/Monday/);
  assert.match(normalizeTeacherReport({...report,week_start:'2026-12-21'},'2026-12-16').error,/future/);
  assert.match(normalizeTeacherReport({...report,week_start:'2026-02-30'},'2026-12-16').error,/valid week/);
});

test('requires core report sections and rejects overlong content',()=>{
  assert.match(normalizeTeacherReport({...report,lessons_taught:' '},'2026-12-16').error,/required/);
  assert.match(normalizeTeacherReport({...report,challenges:'x'.repeat(5001)},'2026-12-16').error,/5000/);
});
