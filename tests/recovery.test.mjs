import assert from 'node:assert/strict';
import {test} from 'node:test';
import {newRecoveryCode,recoveryProof,normalizeRecoveryCode} from '../src/utils/recovery.js';

test('recovery codes contain 256 random bits and accept copied spacing/case',async()=>{
  const code=newRecoveryCode();assert.match(code,/^[A-F0-9]{4}(-[A-F0-9]{4}){15}$/);
  assert.notEqual(newRecoveryCode(),code);
  assert.equal(await recoveryProof('event','planner',code),await recoveryProof('event','planner',normalizeRecoveryCode(code).toUpperCase().match(/.{8}/g).join(' ')));
});
test('a saved code is scoped to its exact event and tool',async()=>{
  const code=newRecoveryCode(),proof=await recoveryProof('event','planner',code);
  assert.notEqual(proof,await recoveryProof('other','planner',code));assert.notEqual(proof,await recoveryProof('event','bring',code));
  assert.match(proof,/^[a-f0-9]{64}$/);assert.notEqual(proof,normalizeRecoveryCode(code));
});
test('short, corrupted and empty recovery codes are rejected',async()=>{
  for(const code of ['', 'a'.repeat(63), 'z'.repeat(64), 'a'.repeat(65)])await assert.rejects(recoveryProof('event','planner',code),{localizationKey:'recovery.invalid'});
});
