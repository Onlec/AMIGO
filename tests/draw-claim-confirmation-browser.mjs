import assert from 'node:assert/strict';
import {withBrowser,until} from './fixtures/browser.mjs';
import {createDrawBackend} from './fixtures/draw-backend.mjs';
const backend=await createDrawBackend();process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
try{await withBrowser(async({command,evaluate,origin,errors})=>{
 await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');"});
 const ready=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`));
 const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
 const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
 const popup='.access-explanation[open]';
 await command('Page.navigate',{url:origin+'?page=draw'});await ready('#create-title');
 for(const [selector,value] of [['#create-title','Gifts'],['#create-name','Owner'],['#create-password','owner-secret'],['#draw-mode','roster']])await input(selector,value);
 for(const name of ['Placeholder','Other']){await input('#draw-name-entry',name);await click('.draw-roster-fields .item-add');}
 await click('.create-actions button[type=submit]');await ready(popup);await click(popup+' .access-explanation-continue');await ready('.share-link-segment');
 const id=[...backend.state.polls.keys()][0];
 const pairs=(await backend.database.query('select giver,recipient from amigo.draw_pairs where poll_id=$1 order by giver',[id])).rows;
 await click('.edit-actions a');await ready('.voter-credentials strong');await click('.voter-credentials button');await ready('#voter-name');
 await input('#voter-name','Placeholder');await ready('#voter-claim-name');assert.equal(await evaluate("document.querySelector('#voter-claim-name').value"),'Placeholder');
 await input('#voter-claim-name','Final name');await input('#voter-password','guest-secret');
 for(const width of [320,720,1440]){
  await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'claim form fits '+width);
 }
 await click('.voter-credentials button[type=submit]');await ready(popup);
 assert.equal(await evaluate(`document.querySelector('${popup} .access-summary-name').textContent`),'Final name');
 const unclaimed=(await backend.database.query("select name,verifier from amigo.draw_people where poll_id=$1 and name='Placeholder'",[id])).rows[0];
 assert.equal(unclaimed.verifier,null);assert.equal(unclaimed.name,'Placeholder');
 await click(popup+' .access-explanation-back');assert.equal(await evaluate("document.querySelector('#voter-claim-name').value"),'Final name');
 assert.equal(await evaluate("document.querySelector('#voter-password').value"),'guest-secret');
 await click('.voter-credentials button[type=submit]');await ready(popup);await click(popup+' .access-explanation-continue');await ready('.voter-credentials strong');
 assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Final name');
 assert.equal(await evaluate("document.querySelector('#draw-display-name')===null"),true,'there is no persistent group-name editor');
 assert.deepEqual((await backend.database.query('select giver,recipient from amigo.draw_pairs where poll_id=$1 order by giver',[id])).rows,pairs);
 await click('.voter-credentials button');await ready('#voter-name');
 assert.equal(await evaluate("[...document.querySelector('#voter-name').options].some(option=>option.value==='Placeholder')"),false);
 await input('#voter-name','Final name');assert.equal(await evaluate("document.querySelector('#voter-claim-name')===null"),true);
 await input('#voter-password','guest-secret');await click('.voter-credentials button[type=submit]');await ready('.voter-credentials strong');
 assert.equal(await evaluate(`document.querySelector('${popup}')===null`),true,'returning with the corrected name needs no new review');
 assert.deepEqual(errors,[]);console.log('PASS: first roster claim reviews the corrected login name before saving, Back preserves credentials, assignments stay fixed and returning access skips review.');
},{showAccessExplanation:true});}finally{await backend.close();}
