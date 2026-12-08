import assert from 'node:assert/strict';
import {withBrowser,until} from './fixtures/browser.mjs';
import {createDrawBackend} from './fixtures/draw-backend.mjs';
for(const mode of ['open','roster']){
 const backend=await createDrawBackend();process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
 try{await withBrowser(async({command,evaluate,origin,errors})=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');window.copied=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>copied.push(text)}});"});
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(el.tagName==='SELECT'?HTMLSelectElement.prototype:el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
  const ready=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)).catch(error=>{throw Error(selector+': '+backend.state.lastError+' '+error.message);});
  const enabled=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))&&!document.querySelector(${JSON.stringify(selector)}).matches(':disabled')`));
  const pressText=(selector,text)=>evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(el=>el.textContent===${JSON.stringify(text)}).click()`);
  const confirm=()=>click('.confirmation-dialog[open] .btn-primary,.confirmation-dialog[open] .btn-danger');
  const logout=async()=>{await enabled('.voter-credentials button');await click('.voter-credentials button');await ready('#voter-name');};
  const login=async(name,password,correctedName)=>{await input('#voter-name',name);if(correctedName){await ready('#voter-claim-name');await input('#voter-claim-name',correctedName);}await input('#voter-password',password);await click('.voter-credentials button[type=submit]');await ready('.voter-credentials strong');};
  const guestName=mode==='roster'?'Guest1 Display':'Guest1';
  const layouts=async stage=>{
   for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark'])for(const width of [320,720,1440]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
    await evaluate(`(()=>{const el=document.querySelector('.language-select');el.value='${locale}';el.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='${theme}';})()`);
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,stage+'/'+locale+'/'+theme+'/'+width);
    assert.equal(await evaluate(`(()=>{const buttons=[...document.querySelectorAll('.organizer-actions > button')].map(button=>button.getBoundingClientRect());return buttons.every(box=>box.left>=0&&box.right<=innerWidth)&&(innerWidth<720||buttons.every(box=>Math.abs(box.top-buttons[0].top)<=1));})()`),true,'management actions share one desktop row and stay within the mobile page: '+stage+'/'+width);
    if(stage==='personal'){
     const aligned=await evaluate(`(()=>{const box=s=>document.querySelector(s).getBoundingClientRect();const wish=box('#draw-wishlist'),save=box('.draw-profile-form button[type=submit]'),signOut=box('.voter-credentials button');return !document.querySelector('#draw-display-name')&&Math.abs(wish.right-signOut.right)<=1&&Math.abs(save.right-signOut.right)<=1;})()`);
     assert.equal(aligned,true,'personal fields and save action share the segment content edges: '+locale+'/'+theme+'/'+width);
    }
   }
   await evaluate("(()=>{const el=document.querySelector('.language-select');el.value='en-GB';el.dispatchEvent(new Event('change',{bubbles:true}));})()");
  };
  await command('Page.navigate',{url:origin+'?page=draw'});await ready('#create-title');
  await input('#create-title','Christmas gifts');await input('#create-description','Keep the draw secret');await input('#create-name','Owner');await input('#create-password','secret');await input('#draw-budget','25');await input('#draw-gift-date','2026-12-25');await input('#draw-mode',mode);
  if(mode==='roster'){
   for(const name of ['Guest1','Guest2']){await input('#draw-name-entry',name);await click('.draw-roster-fields .item-add');}
   await input('#draw-setup-exclusion-a','organizer');
   const guestId=await evaluate("[...document.querySelector('#draw-setup-exclusion-b').options].find(option=>option.textContent==='Guest1').value");
   await input('#draw-setup-exclusion-b',guestId);await click('.draw-exclusion-fields button');
   await click('.create-actions button[type=submit]');await ready('.create-planner-form > .action-feedback');
   assert.equal(backend.state.polls.size,0,'impossible three-person exclusion rolls back creation');
   assert.equal(await evaluate("document.querySelector('.create-actions button[type=submit]').disabled"),false,'impossible exclusions leave the form editable');
   await input('#draw-name-entry','Guest3');await click('.draw-roster-fields .item-add');
  }
  await layouts('create');await click('.create-actions button[type=submit]');await ready('.share-link-segment');assert.equal(await evaluate('copied.length'),0);
  const id=[...backend.state.polls.keys()][0],poll=backend.state.polls.get(id);
  await click('.share-link-segment .copy-button');assert.equal(await evaluate('copied[0]'),origin+'?draw='+id);await click('.edit-actions a');await ready('#draw-wishlist');
  await input('#draw-wishlist','OWNER PRIVATE WISH');await enabled('.draw-profile-form button[type=submit]');await click('.draw-profile-form button[type=submit]');await until(()=>poll.hasWishes===1);
  await command('Network.enable');await command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await until(()=>evaluate("document.querySelector('#draw-wishlist').matches(':disabled')"));const offlineRequests=backend.state.requests.length;await click('.draw-profile-form button[type=submit]');assert.equal(backend.state.requests.length,offlineRequests,'offline clicks never enqueue profile writes');
  await command('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});await enabled('#draw-wishlist');
  await layouts('personal');
  if(mode==='roster'){
   assert.equal(poll.phase,'drawn');assert.equal(Object.values(poll.votes).filter(person=>person.claimed).length,1);
   await enabled('.draw-reveal-button');await click('.draw-reveal-button');await ready('.draw-recipient');
   assert.equal(await evaluate("document.querySelector('.draw-recipient h2').textContent==='Guest1'"),false,'creation exclusions apply before anyone else joins');
  }
  await logout();
  for(const name of ['Guest1','Guest2','Guest3']){
   await login(name,'guest-secret',mode==='roster'&&name==='Guest1'?guestName:null);await ready('#draw-wishlist');
   if(mode==='roster'){
    await enabled('.draw-reveal-button');await click('.draw-reveal-button');await ready('.draw-recipient');
    if(name==='Guest1')assert.equal(await evaluate("document.querySelector('.draw-recipient h2').textContent==='Owner'"),false,'mutual exclusions apply to both people');
   }
   await input('#draw-wishlist','PRIVATE WISH '+name);await enabled('.draw-profile-form button[type=submit]');await click('.draw-profile-form button[type=submit]');await until(()=>poll.hasWishes===Number(name.slice(-1))+1);await logout();
  }
  await login('Owner','secret');await enabled(mode==='roster'?'button[value=reset]':'button[value=close]');
  await click('.share-poll > button');await pressText('.share-panel button','Copy standing');await until(()=>evaluate('copied.length===1'));
  assert.equal(await evaluate("copied[0].includes('PRIVATE WISH')"),false,'shared text has no private wishes');
  if(mode==='open'){
   await click('button[value=close]');await ready('.confirmation-dialog[open]');await click('.confirmation-dialog[open] .btn-secondary');assert.equal(poll.phase,'open');
   await click('button[value=close]');await confirm();await until(()=>poll.phase==='closed');
  }else{
   await click('button[value=reset]');await confirm();await until(()=>poll.phase==='open');
  }
  await ready('#draw-exclusion-a');
  const owner=poll.organizerVoter,guest=Object.keys(poll.votes).find(key=>poll.votes[key].name===guestName);
  if(mode==='open'){await input('#draw-exclusion-a',owner);await input('#draw-exclusion-b',guest);await pressText('.draw-exclusion-fields button','Exclude pair');await until(()=>poll.exclusions.length===1);}
  await layouts('exclusions');backend.state.loseOnce='draw';await click('button[value=draw]');await confirm();await ready('.confirmation-dialog[open] .action-feedback button');
  const pairsBefore=(await backend.database.query('select giver,recipient from amigo.draw_pairs where poll_id=$1 order by giver',[id])).rows;
  await pressText('.confirmation-dialog[open] .action-feedback button','Check again');await until(()=>poll.phase==='drawn');await ready('.draw-reveal-button');
  assert.equal(pairsBefore.length,4);assert.deepEqual((await backend.database.query('select giver,recipient from amigo.draw_pairs where poll_id=$1 order by giver',[id])).rows,pairsBefore,'lost response does not reroll');
  assert.ok(pairsBefore.every(pair=>pair.giver!==pair.recipient&&!(pair.giver===owner&&pair.recipient===guest)&&!(pair.giver===guest&&pair.recipient===owner)));
  assert.equal(await evaluate("document.querySelector('.draw-recipient')===null"),true,'recipient starts hidden');await enabled('.draw-reveal-button');await click('.draw-reveal-button');await ready('.draw-recipient');
  assert.equal(await evaluate(`(async()=>JSON.stringify(await(await import('/src/data/polls.js')).readLocal('${id}','draw')).includes('PRIVATE WISH'))()`),false,'no private wishes in IndexedDB');
  const record=await evaluate(`(async()=>{const {rpc}=await import('/src/data/backend.js');const session=JSON.parse(sessionStorage.getItem('amigo-draw-v1:voter:${id}'));return rpc('amigo_export_participation',{p:'${id}',tool:'draw',body:{voter:session.voter,proof:session.proof}});})()`);
  assert.equal(JSON.stringify(record).includes('recipient'),false);assert.equal(JSON.stringify(record).includes('PRIVATE WISH Guest'),false);
  await command('Page.reload');await ready('.draw-reveal-button');assert.equal(await evaluate("document.querySelector('.draw-recipient')===null"),true,'refresh never auto-reveals');
  await enabled('button[value=edit]');await click('button[value=edit]');await ready('#edit-title');assert.equal(await evaluate("document.querySelector('.voter-availability').dataset.open"),'false');
  assert.equal(await evaluate("document.querySelector('#draw-mode').disabled"),true);await input('#edit-title','Christmas gifts updated');await click('.organizer-edit-form button[type=submit]');await until(()=>poll.title==='Christmas gifts updated');await enabled('button[value=reset]');
  assert.deepEqual((await backend.database.query('select giver,recipient from amigo.draw_pairs where poll_id=$1 order by giver',[id])).rows,pairsBefore,'metadata edit preserves assignment');
  await layouts('drawn');await click('button[value=reset]');await confirm();await until(()=>poll.phase==='open');await enabled('button[value=edit]');await click('button[value=edit]');await ready('.draw-participant-manager');
  const formerGuest=(await backend.database.query("select id,verifier from amigo.draw_people where poll_id=$1 and name='Guest2'",[id])).rows[0];
  const releaseButton=await evaluate("(()=>{const row=[...document.querySelectorAll('.organizer-participant')].find(row=>row.textContent.startsWith('Guest2'));row.querySelector('button').click();return true;})()");assert.equal(releaseButton,true);await ready('.confirmation-dialog[open]');await confirm();await until(()=>Object.values(poll.votes).some(person=>person.name==='Guest2'&&!person.claimed));
  await pressText('.organizer-edit-actions button','Cancel');await enabled('.voter-credentials button');await logout();await login('Guest2','guest-secret');await ready('#draw-wishlist');assert.equal(await evaluate("document.querySelector('#draw-wishlist').value"),'','released identity starts a fresh wish list');
  const newGuest=(await backend.database.query("select id,verifier from amigo.draw_people where poll_id=$1 and name='Guest2'",[id])).rows[0];assert.notEqual(newGuest.id,formerGuest.id);assert.notEqual(newGuest.verifier,formerGuest.verifier,'same password cannot revive a former claim');
  await logout();await login(guestName,'guest-secret');await ready('#draw-wishlist');assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),guestName,'participant signs in with the fixed name selected at first claim');
  assert.deepEqual(errors,[]);console.log('PASS: draw '+mode+' real PostgreSQL creation/claims, wishes, sharing, close, exclusions, private reveal/cache/export, lost-response receipt, metadata edit, reset, release and 48 layouts.');
 });}finally{await backend.close();}
}
