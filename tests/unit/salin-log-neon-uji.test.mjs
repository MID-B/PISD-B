import test from 'node:test';
import assert from 'node:assert/strict';
import { isTestBranch } from '../../scripts/salin-log-neon-uji.mjs';

test('salinan log hanya diizinkan pada host branch uji yang ditentukan', () => {
  assert.equal(isTestBranch('postgresql://user:pass@ep-lingering-brook-bib504cm-pooler.c-5.ap-southeast-1.aws.neon.tech/neondb'), true);
  assert.equal(isTestBranch('postgresql://user:pass@ep-purple-thunder-bil3xbnx-pooler.c-5.ap-southeast-1.aws.neon.tech/neondb'), false);
  assert.equal(isTestBranch('invalid'), false);
});
