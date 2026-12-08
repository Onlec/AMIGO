import assert from 'node:assert/strict';
import {withBrowser,until} from './fixtures/browser.mjs';
import {registeredToolAdapters} from './fixtures/tool-adapters.mjs';

for(const adapter of registeredToolAdapters()){
 const backend=await adapter.backend();process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
 try{await withBrowser(async({command,evaluate,origin,errors})=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');localStorage.setItem('amigo-access-explanation-v1','hidden');"});
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const ready=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`));
  const enabled=selector=>until(()=>evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))&&!document.querySelector(${JSON.stringify(selector)}).matches(':disabled')`));
  const popup='.access-explanation[open]';
  const logout=async()=>{await enabled('.voter-credentials button');await click('.voter-credentials button');await ready('#voter-name');};
  const login=async(name,password)=>{await input('#voter-name',name);await input('#voter-password',password);await click('.voter-credentials button[type=submit]');};
  await command('Page.navigate',{url:origin+adapter.route});await ready('#create-title');
  await click('.create-actions button[type=submit]');assert.equal(await evaluate(`Boolean(document.querySelector('${popup}'))`),false);
  await input('#create-title','First event');await input('#create-name','Owner');await input('#create-password','first-secret');await adapter.createContent({click,input});
  await click('.create-actions button[type=submit]');await ready(popup);assert.equal(backend.state.requests.length,0,'old browser preference cannot skip a new access review');
  assert.equal(await evaluate(`document.querySelector('${popup} .access-summary-name').textContent`),'Owner');
  assert.equal(await evaluate(`document.querySelector('${popup} input').type`),'password');
  assert.equal(await evaluate(`document.querySelector('${popup} input[type=checkbox]')===null`),true,'there is no opt-out');
  await click(popup+' .access-summary-password button');assert.equal(await evaluate(`document.querySelector('${popup} input').type`),'text');
  assert.equal(await evaluate(`document.querySelector('${popup} input').value`),'first-secret');
  for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark'])for(const width of [320,720,1440]){
   await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
   await evaluate(`(()=>{document.documentElement.dataset.theme='${theme}';const el=document.querySelector('.language-select');el.value='${locale}';el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   assert.equal(await evaluate("(()=>{const el=document.querySelector('.access-explanation[open]');return document.documentElement.scrollWidth<=innerWidth&&el.scrollWidth<=el.clientWidth;})()"),true,'review fits '+locale+'/'+theme+'/'+width);
  }
  await click(popup+' .access-explanation-back');assert.equal(backend.state.polls.size,0);
  assert.equal(await evaluate("document.querySelector('#create-password').value"),'first-secret');
  assert.equal(await evaluate('document.activeElement.id'),'create-password');
  await input('#create-password','chosen-secret');await click('.create-actions button[type=submit]');await ready(popup);
  assert.equal(await evaluate(`document.querySelector('${popup} input').type`),'password','each opening masks the password');
  assert.equal(await evaluate(`document.querySelector('${popup} input').value`),'chosen-secret');
  for(const type of ['keyDown','keyUp'])await command('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until(()=>evaluate(`!document.querySelector('${popup}')`));assert.equal(backend.state.polls.size,0);
  await click('.create-actions button[type=submit]');await ready(popup);await click(popup+' .access-explanation-continue');await ready('.share-link-segment');
  assert.equal(await evaluate("document.querySelector('.access-summary')===null"),true,'closing removes password summary from the DOM');
  const id=[...backend.state.polls.keys()][0];await click('.edit-actions a');await enabled('.voter-credentials button');await logout();
  const writes=backend.state.requests.length;await login('Guest','guest-secret');await ready(popup);
  assert.equal(backend.state.requests.length,writes,'preflight does not create access or a receipt');
  assert.equal(await evaluate(`document.querySelector('${popup} .access-summary-name').textContent`),'Guest');
  await click(popup+' .access-explanation-continue');await ready('.voter-credentials strong');
  await logout();await login('Guest','wrong');await ready('.login-help [role=alert]');
  assert.equal(await evaluate(`Boolean(document.querySelector('${popup}'))`),false,'wrong existing credentials are never presented as new access');
  await login('Guest','guest-secret');await ready('.voter-credentials strong');
  assert.equal(await evaluate(`Boolean(document.querySelector('${popup}'))`),false,'returning participants skip the review');
  await click('.recovery-open');await ready('.recovery-dialog[open]');await click('.access-explanation-open');await ready(popup);
  assert.equal(await evaluate(`document.querySelector('${popup} .access-summary')===null`),true,'manual explanation never recovers or displays a stored password');
  await click(popup+' .access-explanation-continue');assert.equal(await evaluate("document.querySelector('.recovery-dialog').open"),true);
  await evaluate("(()=>{for(const storage of [localStorage,sessionStorage])for(const key of Object.keys(storage))if(/chosen-secret|guest-secret/.test(storage.getItem(key)))throw Error('Plaintext access details were persisted');})()");
  assert.deepEqual(errors,[]);
  console.log('PASS: '+adapter.id+' mandatory new-access summary, masking/reveal, Back/Escape, no writes before confirmation, returning/wrong credentials, private manual explanation and 12 layouts.');
 },{showAccessExplanation:true});}finally{await backend.close();}
}
