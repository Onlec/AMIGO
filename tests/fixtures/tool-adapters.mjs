import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {TOOLS} from '../../src/tools.js';
import {createPlannerBackend} from './planner-backend.mjs';
import {createBringBackend} from './bring-backend.mjs';
import {createDrawBackend} from './draw-backend.mjs';

const ballot={
  responseSelector:'.voter-ballot .segmented-control--status button',
  responseCount:poll=>Object.values(poll.votes).reduce((sum,person)=>sum+Object.keys(JSON.parse(person.votesJson||'{}')).length,0),
  async close({click,ready,textClick}){
    await click('button[value=final]');await ready('.organizer-panel--final');
    await click('.organizer-panel--final .date-cards button');
    await textClick('.organizer-panel--final > .edit-actions button','Confirm');
  },
};
async function addItems({input,click},labels){
  for(const label of labels){await input('.item-composer input',label);await click('.item-add');}
}
// Add one adapter per live tool. The shared flow contains no tool-specific branches.
export const toolAdapters=[
  {id:'planner',...ballot,backend:()=>createPlannerBackend(),contentKey:'dates',sqlSuite:'supabase/tests/planner.sql',
    createContent:({click})=>click('.calendar-cell[data-day] button'),
    regressions:['planner-browser','planner-voting-modes-browser']},
  {id:'group-vote',...ballot,backend:()=>createPlannerBackend('group-vote'),contentKey:'options',sqlSuite:'supabase/tests/group-vote.sql',
    createContent:context=>addItems(context,['Beach','Forest']),
    regressions:['group-vote-browser','required-group-answers-browser']},
  {id:'bring',backend:createBringBackend,contentKey:'items',sqlSuite:'supabase/tests/bring.sql',
    createContent:context=>addItems(context,['Cups','Bread']),
    responseSelector:'.bring-claim-actions button[type=submit]',
    responseCount:poll=>Object.values(poll.claims).reduce((sum,claims)=>sum+Object.values(claims).reduce((a,b)=>a+b,0),0),
    close:({click})=>click('button[value=close]'),
    regressions:['bring-browser','bring-save-feedback-browser']},
  {id:'draw',backend:createDrawBackend,contentKey:'votes',sqlSuite:'supabase/tests/draw.sql',anonymous:false,contractSuite:'draw-browser',
    prepareResponse:async({input,ready})=>{await ready('#draw-wishlist');await input('#draw-wishlist','A private gift wish');},
    createContent:async()=>{},responseSelector:'.draw-profile-form button[type=submit]',responseCount:poll=>poll.hasWishes,
    close:async({click})=>{await click('button[value=close]');await click('.confirmation-dialog[open] .btn-danger,.confirmation-dialog[open] .btn-primary');},
    regressions:['draw-browser','draw-creation-feedback-browser','draw-claim-confirmation-browser']},
];
export function registeredToolAdapters(){
  assert.deepEqual(toolAdapters.map(adapter=>adapter.id).sort(),TOOLS.map(tool=>tool.id).sort(),
    'Every live tool needs a shared-contract adapter; remove adapters for retired tools.');
  for(const adapter of toolAdapters){
    for(const key of ['backend','createContent','responseCount','close'])assert.equal(typeof adapter[key],'function',adapter.id+': missing '+key);
    for(const key of ['contentKey','responseSelector'])assert.equal(typeof adapter[key],'string',adapter.id+': missing '+key);
    assert.ok(adapter.regressions.length,adapter.id+': register domain regression checks');
    assert.match(adapter.sqlSuite||'',/^supabase\/tests\/[a-z0-9-]+\.sql$/,adapter.id+': register SQL rights/conflict/expiry checks');
    assert.ok(existsSync(new URL('../../'+adapter.sqlSuite,import.meta.url)),adapter.id+': SQL suite must exist');
  }
  return toolAdapters.map(adapter=>({...TOOLS.find(tool=>tool.id===adapter.id),...adapter}));
}
