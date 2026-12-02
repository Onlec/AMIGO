import assert from 'node:assert/strict';
import {withBrowser,until,pause} from './fixtures/browser.mjs';
import {createPlannerBackend} from './fixtures/planner-backend.mjs';
const backend=await createPlannerBackend('group-vote');
process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
try{await withBrowser(async({command,evaluate,origin,errors})=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  const navigate=path=>command('Page.navigate',{url:origin+path});
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const rect=selector=>evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return [r.left,r.top,r.width,r.height];})()`);
  const count=selector=>evaluate(`(()=>{const field=document.querySelector(${JSON.stringify(selector)}).closest('label'),counter=field.querySelector('.character-count');return {text:counter.textContent,visible:getComputedStyle(counter).visibility};})()`);
  for(const tool of ['planner','group-vote','bring']){
    await navigate('?page='+tool);await until(()=>evaluate("document.querySelector('#create-title')!==null"));
    assert.deepEqual(await evaluate("['#create-title','#create-description','#create-name','#create-password'].map(id=>document.querySelector(id).maxLength)"),[120,1000,60,-1]);
    for(const width of [320,720,900,1440])for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark']){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      await evaluate(`(()=>{const select=document.querySelector('.language-select');select.value='${locale}';select.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='${theme}';})()`);
      for(const [selector,limit] of [['#create-title',120],['#create-description',1000],['#create-name',60]]){
        const threshold=limit*.8;
        await input(selector,'a'.repeat(threshold-1));const before=await rect(selector);
        assert.equal((await count(selector)).visible,'hidden');
        await input(selector,'a'.repeat(threshold));const after=await rect(selector);
        assert.equal((await count(selector)).visible,'visible');
        assert.equal((await count(selector)).text,threshold+' / '+limit);
        assert.ok(before.every((value,index)=>Math.abs(value-after[index])<1),'revealing a counter must not move its input');
      }
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`${tool}/${width}/${locale}/${theme}`);
    }
    await input('#create-name','a'.repeat(60));
    await evaluate("(()=>{const nameField=document.querySelector('#create-name');nameField.focus();nameField.setSelectionRange(60,60);})()");
    await command('Input.insertText',{text:'extra'});
    assert.equal(await evaluate("document.querySelector('#create-name').value.length"),60,'native typing respects the name limit');
    await input('#create-title','x'.repeat(121));
    const before=backend.state.requests.length;
    await click('.create-actions button[type=submit]');
    assert.equal(backend.state.requests.length,before,'programmatic oversized input is rejected before sending');
    assert.equal(await evaluate("document.querySelector('#create-title').getAttribute('aria-invalid')"),'true');
    if(tool!=='planner'){
      assert.equal(await evaluate("document.querySelector('.item-composer input').maxLength"),120);
      await input('.item-composer input','😀'.repeat(61));await click('.item-add');
      assert.equal(await evaluate("document.querySelectorAll('.item-list-row').length"),0,'oversized item cannot bypass client validation');
      await input('.item-composer input','Item');await click('.item-add');await click('.item-edit');await click('.item-note');
      assert.equal(await evaluate("document.querySelector('.item-list-edit textarea').maxLength"),500);
      await input('.item-list-edit textarea','n'.repeat(400));
      assert.equal((await count('.item-list-edit textarea')).visible,'visible');
      await input('.item-list-edit textarea','n'.repeat(501));await click('.item-edit-save');
      assert.equal(await evaluate("document.querySelector('.item-list-edit')!==null"),true,'oversized note cannot be saved');
      await click('.item-edit-cancel');
    }
  }
  // Existing long records must remain usable in the UI and during sign-in.
  const id=crypto.randomUUID(),owner=crypto.randomUUID(),a=crypto.randomUUID(),b=crypto.randomUUID(),name='N'.repeat(70),title='T'.repeat(140);
  backend.state.polls.set(id,{title,description:'D'.repeat(1100),organizerVoter:owner,organizerName:name,status:'open',finalOptionId:null,
    options:{[a]:{id:a,label:'I'.repeat(130),description:'O'.repeat(550),position:0,revision:1},[b]:{id:b,label:'Second',description:'',position:1,revision:1}},votes:{[owner]:{name,votesJson:'{}'}}});
  backend.state.roles.set(id,true);
  const proofs=await evaluate(`(async()=>{const {hashPassword}=await import('/src/utils/password.js');return {owner:await hashPassword('${id}','secret'),voter:await hashPassword('${id}/voter/${owner}','secret')};})()`);
  backend.state.credentials.set(id,{organizer:name,proof:proofs.owner,voters:{[owner]:proofs.voter}});
  await evaluate(`sessionStorage.setItem('amigo-group-vote-v1:voter:${id}',JSON.stringify({name:${JSON.stringify(name)},organizer:true,voter:'${owner}',proof:'${proofs.voter}'}))`);
  await navigate('?vote='+id);await until(()=>evaluate("document.querySelector('.unlock-form button[value=edit]:enabled')!==null"));
  await click('button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-title')!==null"));
  assert.equal(await evaluate("document.querySelector('#edit-title').value"),title);
  assert.equal(await evaluate("document.querySelector('#edit-description').value.length"),1100);
  await click('.item-list-row:first-child .item-edit');
  await click('.item-note');
  assert.equal(await evaluate("document.querySelector('.item-edit-fields input').value.length"),130);
  assert.equal(await evaluate("document.querySelector('.item-list-edit textarea').value.length"),550);
  await click('.item-edit-save');await click('.choice-edit-form > .edit-actions button');
  await until(()=>evaluate("document.querySelector('button[value=edit]')!==null"));
  assert.equal(backend.state.polls.get(id).title,title);
  await click('.voter-credentials button');await until(()=>evaluate("document.querySelector('#voter-name')!==null"));
  assert.ok(await evaluate("document.querySelector('#voter-name').maxLength>=70"),'existing long names can still be entered');
  await input('#voter-name','X'.repeat(61));await input('#voter-password','secret');const before=backend.state.requests.length;
  await click('.voter-credentials button');assert.equal(backend.state.requests.length,before,'new long names are refused even with a legacy-length login field');
  await input('#voter-name',name);await input('#voter-password','secret');await click('.voter-credentials button');
  await until(()=>evaluate("document.querySelector('.voter-credentials p')?.textContent.includes('N'.repeat(70))"));
  assert.deepEqual(errors,[]);
  console.log('PASS: all text maxlengths, 80% counters without layout movement, 48 responsive/theme/locale layouts, item/note rejection and unchanged long records/sign-in.');
});}finally{await backend.close();}
