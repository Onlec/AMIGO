import assert from 'node:assert/strict';
import {test} from 'node:test';
import {voteSaveState} from '../src/utils/voteSaveState.js';

test('only confirmed answers show saved',()=>{
  assert.equal(voteSaveState({connection:'ready'}),'ready');
  assert.equal(voteSaveState({connection:'ready',hasAnswers:true}),'saved');
  assert.equal(voteSaveState({connection:'ready',phase:'saved',hasAnswers:false}),'saved');
  assert.equal(voteSaveState({connection:'ready',phase:'unconfirmed',hasAnswers:true}),'unconfirmed');
  assert.equal(voteSaveState({connection:'ready',phase:'failed',hasAnswers:true}),'failed');
});
test('mandatory drafts and connectivity take precedence over old saved answers',()=>{
  assert.equal(voteSaveState({connection:'ready',requiredRemaining:2,hasAnswers:true}),'required');
  assert.equal(voteSaveState({connection:'ready',dirty:true,hasAnswers:true}),'unsaved');
  assert.equal(voteSaveState({connection:'offline',hasAnswers:true}),'offline');
  assert.equal(voteSaveState({connection:'offline',phase:'failed'}),'offlineUnsaved');
  assert.equal(voteSaveState({connection:'checking',hasAnswers:true}),'checking');
  assert.equal(voteSaveState({connection:'unavailable',hasAnswers:true}),'unavailable');
  assert.equal(voteSaveState({connection:'saving',saving:true}),'saving');
});
