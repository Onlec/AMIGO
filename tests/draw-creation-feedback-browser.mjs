import assert from 'node:assert/strict';
import {withBrowser,until} from './fixtures/browser.mjs';
import {createDrawBackend} from './fixtures/draw-backend.mjs';

const backend=await createDrawBackend();
process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
try{await withBrowser(async({command,evaluate,origin,errors})=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');"});
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
  await command('Page.navigate',{url:origin+'?page=draw'});
  await until(()=>evaluate("Boolean(document.querySelector('#create-title'))"));
  for(const [selector,value] of [['#create-title','Gifts'],['#create-name','Mark'],['#create-password','secret'],['#draw-mode','roster'],['#draw-budget','10'],['#draw-gift-date','2026-12-17']])await input(selector,value);
  for(const name of ['Arne','Andre']){await input('#draw-name-entry',name);await click('.draw-roster-fields .item-add');}
  backend.state.rejectOnce={kind:'createPoll',code:'21000',message:'UPDATE requires a WHERE clause'};
  await click('.create-actions button[type=submit]');
  await until(()=>evaluate("Boolean(document.querySelector('.action-feedback p'))&&!document.querySelector('.create-actions button[type=submit]').disabled"));
  assert.equal(backend.state.polls.size,0,'a database rejection creates no exchange');
  assert.equal(await evaluate("Boolean(document.querySelector('.action-feedback button'))"),false,'a confirmed database rejection does not ask to check a receipt');
  const rejectedOperation=backend.state.requests.at(-1).operation;
  backend.state.loseOnce='createPoll';
  await click('.create-actions button[type=submit]');
  await until(()=>evaluate("Boolean(document.querySelector('.create-planner-form > .action-feedback button'))"));
  assert.equal(backend.state.polls.size,1,'an unconfirmed response never means creation failed');
  const id=[...backend.state.polls.keys()][0];
  assert.equal(Object.keys(backend.state.polls.get(id).votes).length,3,'minimum roster includes the organiser');
  for(const width of [320,720,1440]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<600});
    const geometry=await evaluate(`(()=>{const box=s=>document.querySelector(s).getBoundingClientRect();return {field:box('#create-title').left,message:box('.action-feedback p').left,recovery:box('.action-feedback button').right,submit:box('.create-actions button[type=submit]').right,overflow:document.documentElement.scrollWidth>innerWidth};})()`);
    assert.ok(Math.abs(geometry.field-geometry.message)<=1,'warning follows field alignment at '+width);
    assert.ok(Math.abs(geometry.recovery-geometry.submit)<=1,'check button follows create alignment at '+width);
    assert.equal(geometry.overflow,false);
  }
  await click('.action-feedback button');
  await until(()=>evaluate("Boolean(document.querySelector('.share-link-segment'))"));
  assert.equal(backend.state.polls.size,1,'checking a receipt does not create another exchange');
  assert.equal(new Set(backend.state.requests.filter(request=>request.kind==='createPoll'&&request.operation!==rejectedOperation).map(request=>request.operation)).size,1,'any transport retry keeps the original operation');
  assert.deepEqual(errors,[]);
  console.log('PASS: database rejection unlocks creation; three-person exchange, lost response, aligned feedback at three widths and receipt recovery without duplicates.');
});}finally{await backend.close();}
