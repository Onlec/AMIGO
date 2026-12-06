import assert from 'node:assert/strict';
import {withBrowser,until} from './fixtures/browser.mjs';
import {registeredToolAdapters} from './fixtures/tool-adapters.mjs';

for(const adapter of registeredToolAdapters()){
  const backend=await adapter.backend();process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
  try{await withBrowser(async({command,evaluate,origin,errors})=>{
    await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');localStorage.setItem('amigo-date-view','cards');window.copied=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>copied.push(text)}});"});
    const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const ready=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)).catch(async error=>{throw Error(selector+': '+await evaluate("document.querySelector('.recovery-dialog')?.innerText")+' '+(backend.state.recoveryError||'')+' '+error.message);});
    const enabled=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))&&!document.querySelector(${JSON.stringify(selector)}).matches(':disabled')`));
    const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const textClick=(selector,text)=>evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(el=>el.textContent===${JSON.stringify(text)}).click()`);
    await command('Page.navigate',{url:origin+adapter.route});await ready('#create-title');
    await input('#create-title','Recovery event');await input('#create-name','Owner');await input('#create-password','secret');if(adapter.anonymous!==false)await click('.anonymous-choice input');
    await adapter.createContent({click,input});await click('.create-actions button[type=submit]');await ready('.share-link-segment');await click('.edit-actions a');
    if(adapter.prepareResponse)await adapter.prepareResponse({input,ready});await enabled(adapter.responseSelector);await click(adapter.responseSelector);
    const id=[...backend.state.polls.keys()][0],poll=backend.state.polls.get(id);await until(()=>adapter.responseCount(poll)>0);
    const aliasSelector=adapter.anonymous===false?'.voter-credentials strong':'.anonymous-voting-name strong';
    const answers=adapter.responseCount(poll),alias=await evaluate(`document.querySelector(${JSON.stringify(aliasSelector)}).textContent`);
    await enabled('.recovery-open');await click('.recovery-open');await ready('.recovery-dialog[open]');await click('.recovery-generate');await ready('.recovery-generated-code');
    const code=await evaluate("document.querySelector('.recovery-generated-code').value");assert.match(code,/^[A-F0-9]{4}(-[A-F0-9]{4}){15}$/);
    await click('.recovery-dialog .copy-button');assert.equal(await evaluate('copied[0]'),code);
    assert.equal(await evaluate(`JSON.stringify({...localStorage,...sessionStorage}).includes(${JSON.stringify(code)})`),false,'code is never stored in browser storage');
    for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark'])for(const width of [320,720,1440]){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      await evaluate(`(()=>{document.documentElement.dataset.theme='${theme}';const el=document.querySelector('.language-select');el.value='${locale}';el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.recovery-dialog').scrollWidth<=document.querySelector('.recovery-dialog').clientWidth"),true,'recovery fits '+locale+'/'+theme+'/'+width);
    }
    await evaluate("(()=>{const el=document.querySelector('.language-select');el.value='en-GB';el.dispatchEvent(new Event('change',{bubbles:true}));})()");
    await click('.recovery-done');await textClick('.voter-credentials button','Sign out');await ready('#voter-name');
    await input('#voter-name','Owner');await click('.recovery-open');await ready('.recovery-dialog[open]');
    const field=suffix=>'.recovery-form input[id$="-'+suffix+'"]';
    await input(field('code'),code);await input(field('password'),'new-secret');await input(field('repeat'),'new-secret');
    await command('Network.enable');await command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    const before=backend.state.requests.length;await click('.recovery-form button[type=submit]');assert.equal(backend.state.requests.length,before,'offline recovery never queues a write');
    await command('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    backend.state.loseOnce='recovery.reset';await click('.recovery-form button[type=submit]');await ready('.recovery-dialog .action-feedback button');
    await textClick('.recovery-dialog .action-feedback button','Check again');await ready('.recovery-generated-code');
    const nextCode=await evaluate("document.querySelector('.recovery-generated-code').value");assert.notEqual(nextCode,code);
    assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Owner');
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(aliasSelector)}).textContent`),alias);assert.equal(adapter.responseCount(poll),answers);
    await click('.recovery-done');await textClick('.voter-credentials button','Sign out');await ready('#voter-name');
    await input('#voter-name','Owner');await input('#voter-password','secret');await click('.voter-credentials button[type=submit]');await ready('.login-help [role=alert]');
    await input('#voter-password','new-secret');await click('.voter-credentials button[type=submit]');await ready('.voter-credentials strong');
    // Existing sessions can change their own password without the previous password.
    await enabled('.recovery-open');await click('.recovery-open');await ready('.recovery-dialog[open]');
    await input(field('password'),'third-secret');await input(field('repeat'),'third-secret');backend.state.loseOnce='recovery.password';await click('.recovery-form button[type=submit]');await ready('.recovery-dialog .action-feedback button');
    assert.equal(await evaluate("JSON.stringify({...localStorage,...sessionStorage}).includes('third-secret')"),false,'pending operations never persist passwords');
    await command('Page.reload');await ready('.recovery-dialog[open] .action-feedback button');
    await textClick('.recovery-dialog .action-feedback button','Check again');await ready('.recovery-generate');
    await until(()=>evaluate("document.querySelector('.recovery-dialog [role=alert]')?.textContent.includes('no longer has the new code')"));
    await enabled('.recovery-generate');await click('.recovery-generate');await ready('.recovery-generated-code');
    await click('.recovery-done');assert.deepEqual(errors,[]);
    console.log('PASS: '+adapter.id+' optional recovery, private one-time code, copy, offline block, lost response, password rotation, preserved anonymous answers and 12 layouts.');
  });}finally{await backend.close();}
}
