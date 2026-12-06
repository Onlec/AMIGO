import assert from 'node:assert/strict';
import {withBrowser,until} from './fixtures/browser.mjs';
import {registeredToolAdapters} from './fixtures/tool-adapters.mjs';
import {ACCESS_EXPLANATION_KEY} from '../src/data/accessExplanation.js';

for(const adapter of registeredToolAdapters()){
  const backend=await adapter.backend();process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
  try{await withBrowser(async({command,evaluate,origin,errors})=>{
    await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');"});
    const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const ready=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`));
    const enabled=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))&&!document.querySelector(${JSON.stringify(selector)}).matches(':disabled')`));
    const navigate=path=>command('Page.navigate',{url:origin+path});
    const preference=()=>evaluate(`localStorage.getItem(${JSON.stringify(ACCESS_EXPLANATION_KEY)})`);
    const popup='.access-explanation[open]';
    const logout=async()=>{await enabled('.voter-credentials button');await click('.voter-credentials button');await ready('#voter-name');};
    const enter=async selector=>{
      await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
      await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});
      await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    };
    const escape=async()=>{for(const type of ['keyDown','keyUp'])await command('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});};
    await navigate(adapter.route);await ready('#create-title');assert.equal(await preference(),null);
    await click('.create-actions button[type=submit]');assert.equal(await evaluate(`document.querySelector(${JSON.stringify(popup)})===null`),true,'validate missing fields before the explanation');
    await input('#create-title','First event');await input('#create-name','Owner');await input('#create-password','first-secret');await adapter.createContent({click,input});
    await click('.create-actions button[type=submit]');await ready(popup);assert.equal(backend.state.requests.length,0,'no creation before acknowledgment');
    for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark'])for(const width of [320,720,1440]){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      await evaluate(`(()=>{document.documentElement.dataset.theme='${theme}';const el=document.querySelector('.language-select');el.value='${locale}';el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      assert.equal(await evaluate("(()=>{const box=document.querySelector('.access-explanation[open]');return document.documentElement.scrollWidth<=innerWidth&&box.scrollWidth<=box.clientWidth;})()"),true,'popup fits '+locale+'/'+theme+'/'+width);
    }
    await evaluate("(()=>{const el=document.querySelector('.language-select');el.value='en-GB';el.dispatchEvent(new Event('change',{bubbles:true}));})()");
    await click(popup+' input[type=checkbox]');await click(popup+' .access-explanation-back');
    assert.equal(await preference(),null,'Back does not save the checked preference');assert.equal(backend.state.polls.size,0);
    assert.equal(await evaluate("document.querySelector('#create-password').value"),'first-secret');assert.equal(await evaluate('document.activeElement.id'),'create-password');
    await input('#create-password','chosen-secret');await click('.create-actions button[type=submit]');await ready(popup);await escape();
    await until(()=>evaluate(`document.querySelector(${JSON.stringify(popup)})===null`));assert.equal(backend.state.polls.size,0,'Escape never creates an event');
    await click('.create-actions button[type=submit]');await ready(popup);await click(popup+' .access-explanation-continue');await ready('.share-link-segment');
    assert.equal(await preference(),null,'without the checkbox acknowledgment is not persisted');assert.equal(backend.state.polls.size,1);
    const id=[...backend.state.polls.keys()][0];await click('.edit-actions a');await enabled('.voter-credentials button');await logout();
    await input('#voter-name','Guest');await input('#voter-password','guest-secret');const before=backend.state.requests.length;
    await enabled('#voter-password');await enter('#voter-password');await ready(popup);assert.equal(backend.state.requests.length,before,'Enter cannot bypass the explanation or register a participant');
    await click(popup+' input[type=checkbox]');await click(popup+' .access-explanation-continue');await ready('.voter-credentials strong');
    assert.equal(await preference(),'hidden');assert.equal(await evaluate("document.querySelector('.voter-credentials strong').textContent"),'Guest');
    await logout();await input('#voter-name','Owner');await input('#voter-password','chosen-secret');await click('.voter-credentials button[type=submit]');await ready('.voter-credentials strong');
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(popup)})===null`),true,'stored preference skips returning sign-in');
    await navigate(adapter.route);await ready('#create-title');await input('#create-title','Second event');await input('#create-name','Other Owner');await input('#create-password','other-secret');await adapter.createContent({click,input});
    await click('.create-actions button[type=submit]');await ready('.share-link-segment');assert.equal(backend.state.polls.size,2,'preference spans events and survives navigation');
    await navigate('?'+adapter.linkParam+'='+id);await ready('.voter-credentials strong');await click('.recovery-open');await ready('.recovery-dialog[open]');
    await click('.access-explanation-open');await ready(popup);assert.equal(await evaluate(`document.querySelector('${popup} input[type=checkbox]').checked`),true,'manual explanation is always available');
    await click(popup+' input[type=checkbox]');await click(popup+' .access-explanation-continue');assert.equal(await preference(),null,'manual explanation can restore future prompts');
    assert.equal(await evaluate("document.querySelector('.recovery-dialog').open"),true,'return to access management');
    await click('.recovery-form .btn-secondary');await logout();await command('Page.reload');await ready('#voter-name');
    await input('#voter-name','Guest');await input('#voter-password','guest-secret');await click('.voter-credentials button[type=submit]');await ready(popup);
    await evaluate(`(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===${JSON.stringify(ACCESS_EXPLANATION_KEY)})throw new DOMException('Unavailable','SecurityError');return original.call(this,key,value);};})()`);
    await click(popup+' input[type=checkbox]');await click(popup+' .access-explanation-continue');await ready('.voter-credentials strong');
    assert.equal(await preference(),null,'unavailable preference storage never blocks sign-in');assert.deepEqual(errors,[]);
    console.log('PASS: '+adapter.id+' first-use explanation, validation, Back/Escape, current password, Enter guard, browser-only preference, reload, manual explanation, unavailable storage and 12 layouts.');
  },{showAccessExplanation:true});}finally{await backend.close();}
}
