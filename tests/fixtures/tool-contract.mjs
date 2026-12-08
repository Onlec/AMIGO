import assert from 'node:assert/strict';
import {withBrowser,until,pause} from './browser.mjs';

// Common product expectations. Only content creation, responding and closing vary.
export async function runToolContract(adapter){
  const backend=await adapter.backend();
  process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
  try{await withBrowser(async({command,evaluate,origin,errors})=>{
    await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await command('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('amigo-locale','en-GB');localStorage.setItem('amigo-date-view','cards');window.copied=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>copied.push(text)}});`});
    const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const textClick=(selector,text)=>evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(el=>el.textContent===${JSON.stringify(text)}).click()`);
    const ready=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`));
    const enabled=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))&&!document.querySelector(${JSON.stringify(selector)}).matches(':disabled')`));
    const context={click,input,textClick,ready,enabled,command,evaluate};
    async function layouts(stage){
      for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark'])for(const width of [320,720,1440]){
        await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
        await evaluate(`(()=>{document.documentElement.dataset.theme='${theme}';const el=document.querySelector('.language-select');el.value='${locale}';el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
        assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`${adapter.id}/${stage}/${locale}/${theme}/${width}: no horizontal page overflow`);
        assert.equal(await evaluate(`(()=>{const buttons=[...document.querySelectorAll('.organizer-actions > button')].map(button=>button.getBoundingClientRect());return buttons.every(box=>box.left>=0&&box.right<=innerWidth)&&(innerWidth<720||buttons.every(box=>Math.abs(box.top-buttons[0].top)<=1));})()`),true,'management actions share one desktop row and wrap within the mobile page');
        assert.equal(await evaluate("[...document.querySelectorAll('.organizer-edit-form input,.organizer-edit-form textarea,.organizer-edit-form select')].every(el=>{const frame=el.closest('fieldset').getBoundingClientRect(),box=el.getBoundingClientRect();return box.left>=frame.left&&box.right<=frame.right;})"),true,'editor fields stay within their segment');
      }
      await command('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});
      await evaluate("(()=>{const el=document.querySelector('.language-select');el.value='en-GB';el.dispatchEvent(new Event('change',{bubbles:true}));})()");
    }
    await command('Page.navigate',{url:origin+adapter.route});await ready('#create-title');
    await input('#create-title','Contract event');await input('#create-name','Owner');await input('#create-password','secret');
    await adapter.createContent(context);await layouts('create');
    await click('.create-actions button[type=submit]');await ready('.share-link-segment');
    const id=[...backend.state.polls.keys()][0],poll=backend.state.polls.get(id);
    const contentCount=Object.keys(poll[adapter.contentKey]).length;
    assert.equal(await evaluate('copied.length'),0,'creation never copies automatically');
    await click('.share-link-segment .copy-button');assert.equal(await evaluate('copied[0]'),origin+'?'+adapter.linkParam+'='+id);
    await click('.edit-actions a');await enabled(adapter.responseSelector);await layouts('participate');await enabled(adapter.responseSelector);
    await click(adapter.responseSelector);await until(()=>adapter.responseCount(poll)>0);
    await enabled('.voter-credentials button');
    await click('.share-poll > button');await textClick('.share-panel button','Copy standing');await until(()=>evaluate('copied.length===1'));
    assert.equal(await evaluate(`copied[0].includes('?${adapter.linkParam}=${id}')`),true,'standing shares the same event');
    // Offline clicks cannot change the confirmed response or queue a later write.
    const responses=adapter.responseCount(poll);
    await command('Network.enable');await command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await until(()=>evaluate(`document.querySelector(${JSON.stringify(adapter.responseSelector)})?.matches(':disabled')===true`));
    await click(adapter.responseSelector);assert.equal(adapter.responseCount(poll),responses);
    await command('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    await enabled('button[value=edit]');await pause(300);assert.equal(adapter.responseCount(poll),responses,'reconnection never replays offline input');
    // All editors use the same order and preserve answers for metadata-only edits.
    await click('button[value=edit]');await ready('#edit-title');await layouts('edit');
    assert.equal(await evaluate("(()=>{const form=document.querySelector('.organizer-edit-form'),details=form.querySelector('.organizer-edit-details'),content=form.querySelector('.organizer-edit-content'),actions=form.querySelector('.organizer-edit-actions');return Boolean(details.compareDocumentPosition(content)&Node.DOCUMENT_POSITION_FOLLOWING)&&Boolean(content.compareDocumentPosition(actions)&Node.DOCUMENT_POSITION_FOLLOWING);})()"),true);
    await input('#edit-title','Renamed event');await click('.organizer-edit-form button[type=submit]');
    await until(()=>poll.title==='Renamed event');await enabled('button[value=edit]');assert.equal(adapter.responseCount(poll),responses);
    // Anonymity changes need modal approval; cancel/Escape keep the unsaved draft.
    await click('button[value=edit]');await ready('#edit-title');await click('.organizer-edit-form .anonymous-choice input');
    const edits=()=>backend.state.requests.filter(request=>request.kind==='edit').length,before=edits();
    await click('.organizer-edit-form button[type=submit]');await ready('.anonymity-confirm[open]');assert.equal(edits(),before);
    assert.equal(await evaluate("document.querySelector('.organizer-edit-confirmation')===null"),true,'warning is only in the popup');
    assert.equal(await evaluate("document.activeElement.classList.contains('anonymity-cancel')"),true,'safe action receives initial focus');
    await layouts('confirmation');
    assert.equal(await evaluate("(()=>{const dialog=document.querySelector('.anonymity-confirm'),box=dialog.getBoundingClientRect();return box.width<=innerWidth&&dialog.scrollWidth<=dialog.clientWidth;})()"),true,'popup fits mobile');
    await click('.anonymity-cancel');await until(()=>evaluate("!document.querySelector('.anonymity-confirm').open"));
    assert.equal(await evaluate("document.querySelector('.organizer-edit-form .anonymous-choice input').checked"),true,'cancel keeps the unsaved choice');
    assert.equal(await evaluate("document.activeElement===document.querySelector('.organizer-edit-form button[type=submit]')"),true,'focus returns to Save');
    await input('#edit-description','Changed after reviewing');
    await click('.organizer-edit-form button[type=submit]');await ready('.anonymity-confirm[open]');assert.equal(edits(),before,'new draft needs a fresh review');
    await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await until(()=>evaluate("!document.querySelector('.anonymity-confirm').open"));assert.equal(poll.anonymous,false);assert.equal(adapter.responseCount(poll),responses);
    await click('.organizer-edit-form button[type=submit]');await ready('.anonymity-confirm[open]');await click('.anonymity-confirm-save');
    await until(()=>poll.anonymous===true);await enabled('button[value=edit]');await ready('.anonymous-voting-name strong');
    assert.equal(adapter.responseCount(poll),0,'anonymity change resets answers');assert.equal(Object.keys(poll[adapter.contentKey]).length,contentCount,'options survive reset');
    assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Owner','private sign-in name stays visible');
    // A guest can respond, then the organiser removes them in section 04, with cancellation.
    async function logout(){await enabled('.voter-credentials button');await textClick('.voter-credentials button','Sign out');await ready('#voter-name');}
    async function login(name,password){await input('#voter-name',name);await input('#voter-password',password);await click('.voter-credentials button[type=submit]');}
    await logout();await login('Guest','guest-secret');await enabled(adapter.responseSelector);await click(adapter.responseSelector);await until(()=>adapter.responseCount(poll)>0);
    await logout();await login('Owner','wrong');await ready('.action-feedback [role=alert]');
    assert.equal(await evaluate("document.querySelectorAll('[role=alert]').length"),1,'sign-in failure stays local');
    await login('Owner','secret');await enabled('button[value=edit]');await click('button[value=edit]');await ready('.organizer-participant button');
    const people=Object.keys(poll.votes).length;
    assert.equal(await evaluate("document.querySelector('.poll-results .organizer-participant')===null"),true,'participant management belongs to section 04');
    const removals=()=>backend.state.requests.filter(request=>request.kind==='removeVoter').length,removalsBefore=removals();
    await click('.organizer-participant button');await ready('.organizer-remove-confirm[open]');
    assert.equal(await evaluate("document.activeElement.classList.contains('participant-remove-cancel')"),true,'remove popup focuses Cancel');
    const publicName=await evaluate("document.querySelector('.organizer-participant > span').textContent");
    assert.equal(await evaluate(`document.querySelector('.organizer-remove-confirm').textContent.includes(${JSON.stringify(publicName)})`),true,'confirmation identifies the public participant name');
    await layouts('remove-participant');
    assert.equal(await evaluate("(()=>{const dialog=document.querySelector('.organizer-remove-confirm'),box=dialog.getBoundingClientRect();return box.width<=innerWidth&&dialog.scrollWidth<=dialog.clientWidth;})()"),true,'remove popup fits mobile');
    await click('.participant-remove-cancel');await until(()=>evaluate("!document.querySelector('.organizer-remove-confirm').open"));
    assert.equal(Object.keys(poll.votes).length,people);assert.equal(removals(),removalsBefore,'Cancel sends no removal');
    assert.equal(await evaluate("document.activeElement===document.querySelector('.organizer-participant button')"),true,'focus returns to the removal trigger');
    await click('.organizer-participant button');await ready('.organizer-remove-confirm[open]');
    await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await until(()=>evaluate("!document.querySelector('.organizer-remove-confirm').open"));assert.equal(removals(),removalsBefore,'Escape sends no removal');
    await click('.organizer-participant button');await ready('.organizer-remove-confirm[open]');
    backend.state.holdKind='removeVoter';await click('.participant-remove-confirm');await until(()=>removals()===removalsBefore+1);
    assert.equal(await evaluate("document.querySelector('.participant-remove-confirm').disabled&&document.querySelector('.participant-remove-cancel').disabled"),true,'pending removal cannot be submitted twice or dismissed');
    backend.release();await until(()=>Object.keys(poll.votes).length===people-1);await until(()=>evaluate("!document.querySelector('.organizer-remove-confirm').open"));
    assert.equal(await evaluate("document.activeElement.id"),'edit-title','removing the final guest restores focus to the editor');
    assert.equal(adapter.responseCount(poll),0,'removing a guest also removes their answers');
    await enabled('.organizer-edit-actions button');await textClick('.organizer-edit-actions button','Cancel');await enabled('button[value=edit]');
    await adapter.close(context);await until(()=>poll.status==='closed');await enabled('button[value=reopen]');await layouts('closed');
    await click('button[value=reopen]');await until(()=>poll.status==='open');
    assert.deepEqual(errors,[]);console.log('PASS: '+adapter.id+' shared tool contract (creation, sharing, edits/review, anonymity and participant popups/cancel/Escape/focus, offline, close/reopen and 72 layouts).');
  });}finally{await backend.close();}
}
