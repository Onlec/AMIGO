import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildPersonalDataExport} from '../src/utils/personalData.js';

const record=(tool='planner',id='event-a',participantId='person-a')=>({
  schemaVersion:1,snapshotAt:'2026-12-03T10:00:00Z',
  event:{id,tool,title:'Shared context',status:'open',anonymous:true,finalOptionId:null,
    votingMode:'yes-no',requireAll:true,createdContent:{description:'My setup',settings:{timesEnabled:true,defaultTime:'18:00',votingMode:'yes-no',requireAll:true,proof:'SECRET'}}},
  subject:{participantId,signInName:'Same chosen name',displayName:'Blue Orange',roles:['participant'],verifier:'SECRET'},
  responses:[{optionId:'option-a',date:'2027-01-01',time:'18:00',label:'Cups',description:'Shared option',answer:'yes',quantityRequested:4,quantityReserved:1,proof:'SECRET'}],
  session:{access_token:'SECRET'},others:[{name:'OTHER PERSON'}],
});
test('one export format preserves separate verified event identities for later account bundles',()=>{
  const result=buildPersonalDataExport([record(),record('group-vote','event-b','person-b')],'2026-12-03T11:00:00Z');
  assert.equal(result.format,'amigo-personal-data');assert.equal(result.schemaVersion,1);assert.equal(result.events.length,2);
  assert.deepEqual(result.events.map(event=>[event.event.tool,event.event.id,event.subject.participantId]),[['planner','event-a','person-a'],['group-vote','event-b','person-b']]);
  assert.equal(result.events[0].subject.signInName,result.events[1].subject.signInName,'same names do not merge identities');
});
test('explicit field lists exclude credentials, unrelated people and non-owned created content',()=>{
  for(const tool of ['planner','group-vote','bring']){
    const result=buildPersonalDataExport([record(tool)]),json=JSON.stringify(result);
    assert.equal(json.includes('SECRET'),false);assert.equal(json.includes('OTHER PERSON'),false);
    assert.equal(result.events[0].event.createdContent,undefined);
    assert.equal(result.events[0].subject.displayName,'Blue Orange');
  }
});
test('organiser-only profiles export their own setup without assuming a participant identity',()=>{
  const input=record();input.subject={participantId:null,signInName:'Owner',displayName:'Owner',roles:['organizer']};
  const result=buildPersonalDataExport([input]);
  assert.equal(result.events[0].subject.participantId,null);
  assert.deepEqual(result.events[0].event.createdContent,{description:'My setup',settings:{timesEnabled:true,defaultTime:'18:00',votingMode:'yes-no',requireAll:true}});
  assert.equal(JSON.stringify(result).includes('SECRET'),false);
});
test('export schema rejects incompatible records and keeps quantities as numbers',()=>{
  for(const input of [[],[{}],[{...record(),schemaVersion:2}],[record('unsupported')]])assert.throws(()=>buildPersonalDataExport(input));
  const input=record('bring');input.responses[0].quantityReserved={proof:'SECRET'};
  assert.equal(buildPersonalDataExport([input]).events[0].responses[0].quantityReserved,null);
});

test('gift-exchange exports whitelist own wishes and never carry a pairing',()=>{
  const input=record('draw');input.responses=[{optionId:'self',wishlist:'A book',recipient:'OTHER PERSON',giver:'SECRET'}];
  input.event.createdContent.settings={mode:'roster',budget:25,giftDate:'2026-12-25',pairs:'SECRET'};
  const result=buildPersonalDataExport([input]);
  assert.deepEqual(result.events[0].responses,[{optionId:'self',wishlist:'A book'}]);
  assert.equal(JSON.stringify(result).includes('recipient'),false);assert.equal(JSON.stringify(result).includes('SECRET'),false);
});
