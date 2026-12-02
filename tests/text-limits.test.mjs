import assert from 'node:assert/strict';
import test from 'node:test';
import {TEXT_LIMITS,textLimitError,plannerTextErrors,itemsTextError} from '../src/utils/textLimits.js';

test('all text limits accept the boundary and reject longer new text',()=>{
  for(const [kind,limit] of Object.entries(TEXT_LIMITS)){
    assert.equal(textLimitError('a'.repeat(limit),kind),'');
    assert.equal(textLimitError('a'.repeat(limit+1),kind),'limits.'+kind);
  }
  assert.equal(textLimitError('😀'.repeat(60),'title'),'');
  assert.equal(textLimitError('😀'.repeat(61),'title'),'limits.title');
});
test('existing long text is preserved, may shrink, and cannot grow or be replaced at the same excessive length',()=>{
  const old='a'.repeat(140);
  assert.equal(textLimitError(old,'title',old),'');
  assert.equal(textLimitError(old.slice(1),'title',old),'');
  assert.equal(textLimitError(old+'a','title',old),'limits.title');
  assert.equal(textLimitError('b'.repeat(140),'title',old),'limits.title');
});
test('form and item validation uses the appropriate limits and original item identity',()=>{
  assert.deepEqual(plannerTextErrors({title:'a'.repeat(121),description:'b'.repeat(1001),organizerName:'n'.repeat(61)}),{title:'limits.title',description:'limits.description',organizerName:'limits.name'});
  const item={id:'one',label:'a'.repeat(130),description:''};
  assert.equal(itemsTextError([item]),'limits.item');
  assert.equal(itemsTextError([item],{one:item}),'');
  assert.equal(itemsTextError([{id:'two',label:'OK',description:'a'.repeat(501)}]),'limits.note');
});
