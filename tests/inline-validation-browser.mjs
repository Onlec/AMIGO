import assert from 'node:assert/strict';
import {withBrowser,until} from './fixtures/browser.mjs';
import {createPlannerBackend} from './fixtures/planner-backend.mjs';
import {createBringBackend} from './fixtures/bring-backend.mjs';

for(const tool of ['planner','group-vote','bring']){
  const backend=await(tool==='bring'?createBringBackend():createPlannerBackend(tool));
  process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
  try{await withBrowser(async({command,evaluate,origin,errors})=>{
    await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const settled=()=>until(()=>evaluate("[...document.querySelectorAll('.collapsible-segment[data-open=true]')].every(node=>Math.abs(node.querySelector('.collapsible-segment__body').getBoundingClientRect().height-node.querySelector('.collapsible-segment__content').getBoundingClientRect().height)<.5)"));
    const geometry=selectors=>evaluate(`(()=>{const box=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return [r.top,r.left,r.width,r.height];};return ${JSON.stringify(selectors)}.map(box);})()`);
    const unchanged=(before,after)=>assert.ok(before.every((box,i)=>box.every((value,j)=>Math.abs(value-after[i][j])<1)),'Validation must not move or resize the segments or fields: '+JSON.stringify({before,after}));
    const inline=async id=>{
      assert.equal(await evaluate(`(()=>{const field=document.getElementById('${id}'),error=document.getElementById('${id}-error'),label=document.getElementById('${id}-label');const e=error.getBoundingClientRect(),l=label.getBoundingClientRect(),input=field.getBoundingClientRect();return error.closest('.field-caption,.access-field-caption')!==null&&e.height<=20.1&&e.top<input.top&&Math.abs(l.top-e.top)<2&&e.right<=input.right+1&&field.getAttribute('aria-describedby').split(' ').includes(error.id)&&field.getAttribute('aria-labelledby')===label.id&&field.getAttribute('aria-invalid')==='true';})()`),true,id+' has a single-line accessible error beside its label');
    };
    async function layouts(check){
      for(const width of [320,390,720,900,1440])for(const locale of ['nl-BE','en-GB'])for(const theme of ['light','dark']){
        await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
        await evaluate(`(async()=>{const {setLocale}=await import('/src/i18n/index.js');const {setTheme}=await import('/src/utils/theme.js');setLocale('${locale}');setTheme('${theme}');await document.fonts.ready;})()`);
        await check(locale);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
      }
    }
    await command('Page.navigate',{url:origin+'?page='+tool});await until(()=>evaluate("document.querySelector('#create-password')!==null"));
    const creationSelectors=['.create-planner-settings','.create-planner-organizer','#create-title','#create-name','#create-password'];
    await layouts(async locale=>{
      for(const id of ['create-title','create-name','create-password']){await input('#'+id,'valid');await input('#'+id,'');}
      await settled();const before=await geometry(creationSelectors);
      await click('.create-actions button[type=submit]');await settled();
      for(const id of ['create-title','create-name','create-password'])await inline(id);
      unchanged(before,await geometry(creationSelectors));
      assert.equal(await evaluate("document.querySelector('#create-name-label').textContent"),locale==='nl-BE'?'Naam':'Name');
      assert.equal(await evaluate("document.querySelector('#create-password-label').textContent"),locale==='nl-BE'?'Wachtwoord':'Password');
      assert.equal(await evaluate("document.querySelector('#create-password-help').textContent.length>0&&getComputedStyle(document.querySelector('#create-password-help')).visibility==='visible'"),true,'Helpful password context stays visible during inline validation');
    });
    await input('#create-title','Inline errors');await input('#create-name','Mark');await input('#create-password','secret');
    if(tool==='planner')await click('.calendar-cell[data-day] button');
    else for(const label of ['First','Second']){await input('.item-composer input',label);await click('.item-add');}
    await click('.create-actions button[type=submit]');await until(()=>evaluate("document.querySelector('.share-link-segment')!==null"));
    const id=[...backend.state.polls.keys()].at(-1),param=tool==='planner'?'poll':tool==='bring'?'bring':'vote';
    await command('Page.navigate',{url:origin+'?'+param+'='+id});await until(()=>evaluate("document.querySelector('.voter-credentials button[type=button]')!==null"));
    await click('.voter-credentials button[type=button]');await until(()=>evaluate("document.querySelector('#voter-name')!==null"));
    await until(()=>backend.state.roles.get(id)===false);
    const loginSelectors=['.form .collapsible-segment','#voter-name','#voter-password','.voter-credentials button'];
    await layouts(async()=>{
      await input('#voter-name','');await input('#voter-password','');await settled();const before=await geometry(loginSelectors);
      await click('.voter-credentials button[type=submit]');await inline('voter-name');await settled();
      unchanged(before,await geometry(loginSelectors));
      assert.equal(await evaluate("document.querySelectorAll('.planner-page [role=alert]').length"),1);
      await input('#voter-name','Guest');await click('.voter-credentials button[type=submit]');await inline('voter-password');await settled();
      unchanged(before,await geometry(loginSelectors));
      assert.equal(await evaluate("document.querySelectorAll('.planner-page [role=alert]').length"),1);
    });
    await command('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:true});
    await input('#voter-name','Mark');await input('#voter-password','incorrect');await settled();const beforeRejection=await geometry(loginSelectors);
    await click('.voter-credentials button[type=submit]');await until(()=>evaluate("document.querySelector('.login-help .action-feedback [role=alert]')!==null"));await settled();
    unchanged(beforeRejection,await geometry(loginSelectors));
    assert.equal(await evaluate("document.querySelectorAll('.planner-page [role=alert]').length"),1);
    assert.equal(await evaluate("(()=>{const error=document.querySelector('.login-help [role=alert]');return error.getBoundingClientRect().height<=parseFloat(getComputedStyle(error).lineHeight)+1;})()"),true,'Neutral credentials rejection fits one line');
    // Unknown sign-in outcomes lock the credentials, but recovery remains usable.
    backend.state.loseOnce='signIn';await input('#voter-password','secret');await click('.voter-credentials button[type=submit]');
    await until(()=>evaluate("document.querySelector('.login-help .action-feedback button')!==null"));
    assert.equal(await evaluate("document.querySelector('.voter-credentials').disabled"),true);
    assert.equal(await evaluate("document.querySelector('.login-help .action-feedback button').matches(':disabled')"),false,'Receipt recovery is outside the locked credential fieldset');
    assert.equal(await evaluate("document.querySelector('.login-help .action-feedback').closest('[aria-busy=true]')"),null,'Recovery feedback can be announced outside the busy form');
    await click('.login-help .action-feedback button');await until(()=>evaluate("document.querySelector('#voter-name')===null"));
    assert.deepEqual(errors,[]);
    console.log('PASS: '+tool+' compact labels, inline required errors, stable organiser/participant geometry, accessible field descriptions and one neutral login rejection across five widths and both languages/themes.');
  });}finally{await backend.close();}
}
