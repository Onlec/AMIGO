import assert from 'node:assert/strict';
import {withBrowser,until} from './fixtures/browser.mjs';

process.env.VITE_SUPABASE_URL='';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='';
process.env.VITE_PRIVACY_CONTROLLER='';process.env.VITE_PRIVACY_EMAIL='';
process.env.VITE_PRIVACY_HOSTING_PROVIDER='';process.env.VITE_PRIVACY_STORAGE_REGION='';
await withBrowser(async({command,evaluate,origin,errors})=>{
  const navigate=path=>command('Page.navigate',{url:origin+path});
  await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');"});
  await navigate('');await until(()=>evaluate("document.querySelector('.site-footer a[href=\"?page=privacy\"]')!==null"));
  await evaluate("localStorage.setItem('unrelated','keep');sessionStorage.setItem('saved-session','keep');");
  await evaluate("document.querySelector('.site-footer a[href=\"?page=privacy\"]').click()");
  await until(()=>evaluate("document.querySelector('.privacy-page')!==null"));
  assert.equal(await evaluate('location.search'),'?page=privacy');
  assert.equal(await evaluate('document.title'),'AMIGO — Privacy & local storage');
  assert.equal(await evaluate("document.querySelector('.privacy-contact a').getAttribute('href')"),'mailto:amigo-events@proton.me');
  assert.equal(await evaluate("document.querySelector('.privacy-contact').textContent.includes('not yet been published')"),true,'missing controller is disclosed rather than invented');
  assert.equal(await evaluate("import('/src/privacy.js').then(p=>[p.privacyHosting('amigo.pages.dev'),p.privacyHosting('amigo.vercel.app'),p.privacyHosting('example.org')])").then(JSON.stringify),JSON.stringify(['Cloudflare Pages','Vercel','']));
  assert.equal(await evaluate("document.querySelector('.privacy-page').textContent.includes('currently have no automatic expiry')"),true,'current persistent storage is described honestly');
  const details=await evaluate("import('/src/data/polls.js').then(async data=>{await data.updateLocal('privacy-test',row=>{row.base={title:'Keep this planner',votes:{}};});return data.readLocal('privacy-test');})");
  assert.equal(details.base.title,'Keep this planner');
  for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark'])for(const width of [320,390,720,1120,1440]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
    await evaluate(`(()=>{const select=document.querySelector('.language-select');select.value='${locale}';select.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='${theme}';})()`);
    assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"),true,`privacy overflow/${locale}/${theme}/${width}`);
    assert.equal(await evaluate("document.querySelectorAll('.privacy-section').length"),4);
    assert.equal(await evaluate("(()=>{const title=document.querySelector('.privacy-page h1').getBoundingClientRect(),content=document.querySelector('.privacy-section p').getBoundingClientRect();return Math.abs(title.left-content.left)<1;})()"),true,'page title follows the shared inset');
    assert.equal(await evaluate("[...document.querySelectorAll('.site-footer__actions a')].every(link=>{const r=link.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})"),true,'footer links fit small screens');
  }
  assert.equal(await evaluate("document.querySelector('.privacy-page h1').textContent"),'Privacy & lokale opslag');
  assert.equal(await evaluate('document.title'),'AMIGO — Privacy & lokale opslag');
  assert.equal(await evaluate("localStorage.getItem('unrelated')"),'keep');
  assert.equal(await evaluate("sessionStorage.getItem('saved-session')"),'keep');
  assert.equal(await evaluate("import('/src/data/polls.js').then(data=>data.readLocal('privacy-test')).then(row=>row.base.title)"),'Keep this planner');
  for(const page of ['planner','group-vote','bring','statistics']){
    await navigate('?page='+page);
    const marker={planner:'#create-dates','group-vote':'#choice-options',bring:'#bring-items',statistics:'.statistics-page'}[page];
    await until(()=>evaluate(`document.querySelector(${JSON.stringify(marker)})!==null&&document.querySelector('.site-footer a[href="?page=privacy"]')!==null`));
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: privacy route/footer across tools, configured contact, honest storage periods, 20 layouts and preservation of local data.');
});

// The remaining public details are supplied by the actual website operator.
process.env.VITE_PRIVACY_CONTROLLER='Test operator';process.env.VITE_PRIVACY_EMAIL='privacy@example.org';
process.env.VITE_PRIVACY_HOSTING_PROVIDER='Test host';process.env.VITE_PRIVACY_STORAGE_REGION='Test region';
await withBrowser(async({command,evaluate,origin,errors})=>{
  await command('Page.navigate',{url:origin+'?page=privacy'});await until(()=>evaluate("document.querySelector('.privacy-page')!==null"));
  assert.equal(await evaluate("document.querySelector('.privacy-contact').textContent.includes('Test operator')"),true);
  assert.equal(await evaluate("document.querySelector('.privacy-contact a').getAttribute('href')"),'mailto:privacy@example.org');
  assert.equal(await evaluate("document.querySelector('.privacy-page').textContent.includes('Test host')&&document.querySelector('.privacy-page').textContent.includes('Test region')"),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: public deployment settings override controller, contact, hosting and verified region.');
});
