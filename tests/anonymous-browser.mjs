import assert from 'node:assert/strict';
import {withBrowser,until,pause} from './fixtures/browser.mjs';
import {createPlannerBackend} from './fixtures/planner-backend.mjs';
import {createBringBackend} from './fixtures/bring-backend.mjs';

for(const tool of ['planner','group-vote','bring']){
  const backend=await (tool==='bring'?createBringBackend():createPlannerBackend(tool));
  process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
  try{await withBrowser(async({command,evaluate,origin,errors})=>{
    await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');localStorage.setItem('amigo-date-view','cards');"});
    const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const textClick=(selector,text)=>evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(node=>node.textContent===${JSON.stringify(text)}).click()`);
    const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const login=async(name,password)=>{await input('#voter-name',name);await input('#voter-password',password);await click('.voter-credentials button[type=submit]');};
    const vote=async()=>{
      const selector=tool==='bring'?'.bring-claim-actions button[type=submit]':'.voter-ballot .segmented-control--status button';
      await until(()=>evaluate(`document.querySelector('.voter-availability')?.dataset.open==='true'&&Boolean(document.querySelector(${JSON.stringify(selector)}))&&!document.querySelector(${JSON.stringify(selector)}).matches(':disabled')`));
      await click(tool==='bring'?'.bring-claim-actions button[type=submit]':'.voter-ballot .segmented-control--status button');
      await until(()=>tool==='bring'?Object.values(backend.state.polls.get(id).claims).some(values=>Object.keys(values).length):Object.values(backend.state.polls.get(id).votes).some(person=>person.votesJson!=='{}'));
      await until(()=>evaluate(tool==='bring'?"document.querySelector('.bring-mine')!==null":"document.querySelector('.voter-ballot [aria-checked=true]')!==null"));
    };
    await command('Page.navigate',{url:origin+'?page='+tool});await until(()=>evaluate("document.querySelector('#create-title')!==null"));
    assert.equal(await evaluate("document.querySelector('.anonymous-choice input').checked"),false);
    await click('.anonymous-choice input');
    await input('#create-title','A shared event');await input('#create-name','Real Owner');await input('#create-password','secret');
    if(tool==='planner')await click('.calendar-cell[data-day] button');
    else for(const label of (tool==='bring'?['Cups']:['Beach','Forest'])){await input('.item-composer input',label);await click('.item-add');}
    await pause(300);await command('Page.reload');await until(()=>evaluate("document.querySelector('.resume-draft')!==null"));await click('.resume-draft');
    assert.equal(await evaluate("document.querySelector('.anonymous-choice input').checked"),true,'anonymous choice survives explicit draft recovery');
    await input('#create-password','secret');await click('.create-actions button[type=submit]');
    await until(()=>evaluate("document.querySelector('.share-link-segment')!==null"));
    const id=[...backend.state.polls.keys()][0],param=tool==='planner'?'poll':tool==='bring'?'bring':'vote';
    await command('Page.navigate',{url:origin+'?'+param+'='+id});
    await until(()=>evaluate("document.querySelector('.voter-credentials strong')!==null"));
    assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Real Owner','Private login name is separate from the public alias');
    const ownAlias=await evaluate("document.querySelector('.anonymous-voting-name strong').textContent");
    assert.notEqual(ownAlias,'Real Owner');assert.match(ownAlias,/^[A-Z][a-z]+ [A-Z][a-z]+/);
    await evaluate(`(()=>{const key='${tool==='planner'?'amigo-planner-live-v1':tool==='bring'?'amigo-bring-v1':'amigo-group-vote-v1'}:voter:${id}',session=JSON.parse(sessionStorage.getItem(key));delete session.signInName;sessionStorage.setItem(key,JSON.stringify(session));})()`);
    await command('Page.reload');await until(()=>evaluate("document.querySelector('.voter-credentials strong')?.textContent==='Real Owner'"));
    assert.equal(await evaluate("document.querySelector('.anonymous-voting-name strong').textContent"),ownAlias,'An existing private session refreshes its sign-in name without changing its alias');
    await vote();
    await textClick('.voter-credentials button','Sign out');await until(()=>evaluate("document.querySelector('#voter-name')!==null"));
    await login('Real Owner','wrong');await until(()=>evaluate("document.querySelector('.action-feedback [role=alert]')!==null||document.querySelector('.action-feedback .error')!==null"));
    assert.equal(await evaluate("document.querySelector('.voter-credentials strong')"),null,'wrong password does not reveal the assigned name');
    await login('Real Owner','secret');await until(()=>evaluate("document.querySelector('.voter-credentials strong')!==null"));
    assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Real Owner');
    assert.equal(await evaluate("document.querySelector('.anonymous-voting-name strong').textContent"),ownAlias,'same credentials retain the assigned name');
    // Every edit must explicitly confirm an anonymity change before any RPC is sent.
    await until(()=>evaluate("document.querySelector('button[value=edit]')!==null"));await click('button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-title')!==null"));
    await click('.organizer-panel .anonymous-choice input');
    const edits=backend.state.requests.filter(request=>request.kind==='edit').length;
    await click('.organizer-panel button[type=submit]');
    assert.equal(backend.state.requests.filter(request=>request.kind==='edit').length,edits);
    await until(()=>evaluate("document.querySelector('.anonymity-confirm').open"));
    assert.equal(await evaluate("document.querySelector('.anonymity-confirm').textContent.includes('clears all answers')"),true);
    assert.equal(await evaluate("document.querySelector('.organizer-edit-confirmation')===null"),true,'no duplicate warning below the list');
    await click('.anonymity-cancel');
    assert.equal(backend.state.polls.get(id).anonymous,true,'back leaves stored votes and anonymity intact');
    await click('.organizer-panel button[type=submit]');await click('.anonymity-confirm-save');
    await until(()=>backend.state.polls.get(id).anonymous===false);await until(()=>evaluate("document.querySelector('.voter-credentials strong')?.textContent==='Real Owner'"));
    const poll=backend.state.polls.get(id);
    assert.ok(Object.values(poll.votes).every(person=>person.votesJson==='{}'));
    if(tool==='bring')assert.deepEqual(poll.claims,{});
    assert.equal(Object.keys(poll[tool==='planner'?'dates':tool==='bring'?'items':'options']).length,tool==='group-vote'?2:1,'mode switch preserves all options');
    await until(()=>evaluate("document.querySelector('#edit-title')===null"));await vote();
    await click('button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-title')!==null"));
    await click('.organizer-panel .anonymous-choice input');await click('.organizer-panel button[type=submit]');await click('.anonymity-confirm-save');
    await until(()=>poll.anonymous===true);await until(()=>evaluate("document.querySelector('.anonymous-voting-name strong')!==null"));
    assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Real Owner');
    for(const width of [320,720,1440]){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'anonymous layout fits '+width);
    }
    await until(()=>evaluate("document.querySelector('#edit-title')===null"));
    if(tool!=='bring'){
      await click('button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-title')!==null"));
      await click('.organizer-panel label.participation-choice input');
      await click('.organizer-panel button[type=submit]');await click('.organizer-panel button[type=submit]');
      await until(()=>poll.organizerVoter===null);await until(()=>evaluate("document.querySelector('#edit-title')===null"));
      assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Real Owner');
      assert.equal(await evaluate("document.querySelector('.anonymous-voting-name')"),null,'No voting alias is shown for an organiser who does not participate');
      assert.equal(await evaluate("document.querySelector('.voter-availability').dataset.open"),'false');
      await click('button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-title')!==null"));
      await click('.organizer-panel label.participation-choice input');await click('.organizer-panel button[type=submit]');
      await until(()=>evaluate("document.querySelector('#edit-title')===null&&document.querySelector('.voter-availability').dataset.open==='true'"));
      assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Real Owner');
      assert.notEqual(await evaluate("document.querySelector('.anonymous-voting-name strong').textContent"),'Real Owner','organiser can rejoin under a server-assigned alias');
    }
    await textClick('.voter-credentials button','Sign out');await until(()=>evaluate("document.querySelector('#voter-name')!==null"));
    await login('Real Guest','guest-secret');await until(()=>evaluate("document.querySelector('.voter-credentials strong')!==null"));
    assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Real Guest');
    const guestAlias=await evaluate("document.querySelector('.anonymous-voting-name strong').textContent");
    assert.notEqual(guestAlias,'Real Guest');assert.notEqual(guestAlias,ownAlias);
    assert.equal(await evaluate("document.querySelector('.poll-results').textContent.includes('Real Guest')||document.querySelector('.poll-results').textContent.includes('Real Owner')"),false);
    await vote();
    await textClick('.voter-credentials button','Sign out');await until(()=>evaluate("document.querySelector('#voter-name')!==null"));
    await login('Real Guest','guest-secret');await until(()=>evaluate("document.querySelector('.voter-credentials strong')!==null"));
    assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Real Guest');
    assert.equal(await evaluate("document.querySelector('.anonymous-voting-name strong').textContent"),guestAlias);
    assert.equal(await evaluate(`(async()=>{
      const {rpc}=await import('/src/data/backend.js');const poll=await rpc('${tool==='planner'?'amigo':tool==='bring'?'amigo_bring':'amigo_choice'}_read',{p:'${id}'});
      const text=${tool==='planner'?"(await import('/src/utils/votes.js')).buildShareText(poll,poll.dates,poll.votes,location.href)":tool==='bring'?"(await import('/src/utils/bring.js')).bringShareText(poll,location.href)":"(await import('/src/utils/choices.js')).choiceShareText(poll,location.href)"};
      return text.includes('Real Guest')||text.includes('Real Owner');
    })()`),false,'shared results use only assigned names');
    // Another organiser session changes the mode while this guest stays signed in.
    backend.state.roles.set(id,true);
    const body={anonymous:false,expectedAnonymityRevision:poll.anonymityRevision,confirmAnonymityReset:true,
      ...(tool==='bring'&&{title:poll.title,description:poll.description,expectedRevision:poll.revision,items:Object.values(poll.items)})};
    const response=await fetch(backend.url+'/rest/v1/rpc/'+(tool==='planner'?'amigo':tool==='bring'?'amigo_bring':'amigo_choice')+'_action',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p:id,operation:crypto.randomUUID(),kind:'edit',body})});
    assert.equal(response.status,200);backend.state.roles.set(id,false);
    await command('Page.reload');await until(()=>evaluate("document.querySelector('.voter-credentials strong')?.textContent==='Real Guest'"));
    await until(()=>evaluate("document.querySelector('.anonymous-voting-name')===null&&document.querySelector('.voter-availability')?.dataset.open==='true'"));
    await vote();
    assert.deepEqual(errors,[]);
    console.log('PASS: '+tool+' anonymous creation/drafts, stable aliases, private login, voting, reset confirmation, retained options and responsive layouts.');
  });}finally{await backend.close();}
}
