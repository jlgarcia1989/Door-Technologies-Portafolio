// Negative control of task 11.7 of ci-pipeline, and no licence check: it prints what the step "licences" gave it and
// fails, so that a run proves that the variables reach the check and that its failure turns ci-required red. The next
// commit removes it. The change analyzer-licence-check adds the real one.

import { findBase } from '../../ci/base-commit.mjs';

const { EVENT_NAME, PR_BASE_SHA, PUSH_BEFORE_SHA } = process.env;
console.log(`EVENT_NAME: ${EVENT_NAME}`);
console.log(`PR_BASE_SHA: ${PR_BASE_SHA}`);
console.log(`PUSH_BEFORE_SHA: ${PUSH_BEFORE_SHA || 'empty'}`);
const { event, commit } = findBase(process.cwd(), process.env);
console.log(`the base module: ${event}, from ${commit}`);
console.log('::error::Negative control of task 11.7: this check fails on purpose.');
process.exitCode = 1;
