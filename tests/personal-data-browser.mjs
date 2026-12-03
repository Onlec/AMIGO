import assert from 'node:assert/strict';
import {withBrowser,until,pause} from './fixtures/browser.mjs';
import {createPlannerBackend} from './fixtures/planner-backend.mjs';
import {createBringBackend} from './fixtures/bring-backend.mjs';

for(const tool of ['planner','group-vote','bring']){
  const backend=await (tool==='bring'?createBringBackend():createPlannerBackend(tool));
  process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
  try{await withBrowser(async({command,evaluate,origin,errors})=>{
    await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await command('Page.addScriptToEvaluateOnNewDocument',{source:`
      localStorage.setItem('amigo-locale','en-GB');window.downloads=[];
      const blobs=new Map(),create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL),click=HTMLAnchorElement.prototype.click;
      URL.createObjectURL=blob=>{const url=create(blob);blobs.set(url,blob);return url;};
      URL.revokeObjectURL=url=>{blobs.delete(url);revoke(url);};
      HTMLAnchorElement.prototype.click=function(){
        if(this.download&&blobs.has(this.href)){
          const record={filename:this.download};window.downloads.push(record);
          blobs.get(this.href).text().then(text=>{record.data=JSON.parse(text);});return;
        }return click.call(this);
      };
    `});
    const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const textClick=(selector,text)=>evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(node=>node.textContent===${JSON.stringify(text)}).click()`);
    const signedIn=()=>until(()=>evaluate("document.querySelector('.personal-data-download button')!==null"));
    const login=async(name,password)=>{await input('#voter-name',name);await input('#voter-password',password);await click('.voter-credentials button[type=submit]');await signedIn();};
    const requestDownload=async()=>{
      if(!await evaluate("document.querySelector('.personal-data-dialog').open"))await click('.footer-data-button');
      await click('.data-export-confirm');
    };
    const download=async()=>{
      const count=await evaluate('downloads.length');await requestDownload();
      await until(()=>evaluate(`downloads.length===${count+1}&&Boolean(downloads.at(-1).data)`));
      await click('.data-export-cancel');
      return evaluate('downloads.at(-1)');
    };
    await command('Page.navigate',{url:origin+'?page='+tool});await until(()=>evaluate("document.querySelector('#create-title')!==null"));
    await input('#create-title','Export test');await input('#create-name','Private Owner');await input('#create-password','owner-secret');
    await click('.anonymous-choice input');
    if(tool==='planner')await click('.calendar-cell[data-day] button');
    else for(const label of ['First','Second']){await input('.item-composer input',label);await click('.item-add');}
    await click('.create-actions button[type=submit]');await until(()=>evaluate("document.querySelector('.share-link-segment')!==null"));
    const id=[...backend.state.polls.keys()][0],param=tool==='planner'?'poll':tool==='bring'?'bring':'vote',poll=backend.state.polls.get(id),owner=poll.organizerVoter;
    await command('Page.navigate',{url:origin+'?'+param+'='+id});await signedIn();
    assert.equal(await evaluate("document.querySelector('.footer-data-button').closest('footer')!==null"),true);
    assert.equal(await evaluate("document.querySelector('.voter-credentials').closest('.collapsible-segment').querySelector('.personal-data-download')"),null);
    const beforeOpen=backend.state.exports.length;
    await click('.footer-data-button');
    assert.equal(await evaluate("document.querySelector('.personal-data-dialog').matches(':modal')"),true);
    assert.equal(backend.state.exports.length,beforeOpen,'Opening the explanation never exports data');
    assert.equal(await evaluate("document.activeElement.classList.contains('data-export-cancel')"),true);
    await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await until(()=>evaluate("!document.querySelector('.personal-data-dialog').open"));
    await until(()=>evaluate("document.activeElement.classList.contains('footer-data-button')"));
    assert.equal(await evaluate("document.activeElement.classList.contains('footer-data-button')"),true,'Escape restores focus to the footer button');
    const raw=await download();
    assert.equal(raw.filename,`amigo-my-data-${tool}-${id}.json`);
    assert.equal(raw.data.format,'amigo-personal-data');assert.equal(raw.data.events.length,1);
    assert.equal(raw.data.events[0].subject.signInName,'Private Owner');
    assert.notEqual(raw.data.events[0].subject.displayName,'Private Owner');
    assert.equal(raw.data.events[0].event.tool,tool);assert.equal(raw.data.events[0].event.id,id);
    assert.deepEqual(raw.data.events[0].subject.roles,['participant','organizer']);
    assert.equal(JSON.stringify(raw.data).includes('owner-secret'),false);
    assert.equal(JSON.stringify(raw.data).includes(backend.state.credentials.get(id).voters[owner]),false);
    const publicCache=await evaluate(`import('/src/data/polls.js').then(data=>data.readLocal('${id}','${tool}')).then(row=>JSON.stringify(row.base))`);
    assert.equal(publicCache.includes('Private Owner'),false,'private export data never enters the shared cache');

    await textClick('.voter-credentials button','Sign out');await until(()=>evaluate("document.querySelector('#voter-name')!==null"));
    assert.equal(await evaluate("document.querySelector('.personal-data-download')"),null,'no download before sign-in');
    await input('#voter-name','Other Private Person');
    assert.equal(await evaluate("document.querySelector('.personal-data-download')"),null,'typing a name does not grant export access');
    await login('Other Private Person','guest-secret');
    const guest=(await download()).data.events[0];
    assert.equal(guest.subject.signInName,'Other Private Person');assert.deepEqual(guest.subject.roles,['participant']);
    assert.equal(guest.event.createdContent,undefined);assert.equal(JSON.stringify(guest).includes('Private Owner'),false);
    assert.equal(JSON.stringify(guest).includes(owner),false,'no other internal participant identifiers');
    const guestId=guest.subject.participantId;
    // Export has no offline/cache fallback and never starts itself on reconnection.
    const count=await evaluate('downloads.length'),requests=backend.state.exports.length;
    await command('Network.enable');await command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await requestDownload();await until(()=>evaluate("document.querySelector('.personal-data-download [role=alert]')!==null"));
    assert.equal(backend.state.exports.length,requests);assert.equal(await evaluate('downloads.length'),count);
    await command('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    await evaluate("document.dispatchEvent(new Event('visibilitychange'))");await pause(300);
    assert.equal(await evaluate('downloads.length'),count,'reconnection never silently exports private data');
    await download();
    // Server revalidation rejects revoked/changed participant credentials.
    const proof=backend.state.credentials.get(id).voters[guestId];backend.state.credentials.get(id).voters[guestId]='changed';
    const beforeInvalid=await evaluate('downloads.length');await requestDownload();
    await until(()=>evaluate("document.querySelector('.personal-data-download [role=alert]')!==null"));
    assert.equal(await evaluate('downloads.length'),beforeInvalid);backend.state.credentials.get(id).voters[guestId]=proof;
    await download();
    if(tool==='planner'){
      backend.state.holdExport=true;const beforeTimeout=await evaluate('downloads.length');
      await requestDownload();
      await until(()=>evaluate("document.querySelector('.personal-data-download [role=alert]')?.textContent.includes('in time')"));
      backend.state.holdExport=false;backend.state.exportReleases.splice(0).forEach(resolve=>resolve());await pause(150);
      assert.equal(await evaluate('downloads.length'),beforeTimeout,'a late timed-out response never downloads itself');
      await download();
    }
    // A late response cannot download the previous person's record after sign-out.
    backend.state.holdExport=true;const beforeLate=await evaluate('downloads.length'),beforeRequest=backend.state.exports.length;
    await requestDownload();await until(()=>backend.state.exports.length>beforeRequest);
    await click('.data-export-cancel');
    await textClick('.voter-credentials button','Sign out');await until(()=>evaluate("document.querySelector('#voter-name')!==null"));
    backend.state.holdExport=false;backend.state.exportReleases.splice(0).forEach(resolve=>resolve());await pause(300);
    assert.equal(await evaluate('downloads.length'),beforeLate);
    await login('Private Owner','owner-secret');
    assert.equal(JSON.stringify((await download()).data).includes('Other Private Person'),false);
    poll.status='closed';
    if(tool==='planner')poll.finalDateId=Object.keys(poll.dates)[0];else if(tool==='group-vote')poll.finalOptionId=Object.keys(poll.options)[0];
    await command('Page.reload');await signedIn();assert.equal((await download()).data.events[0].event.status,'closed');
    for(const locale of ['en-GB','nl-BE'])for(const width of [320,720,1440]){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      await evaluate(`(()=>{const el=document.querySelector('.language-select');el.value='${locale}';el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
      assert.equal(await evaluate("(()=>{const links=[...document.querySelectorAll('.site-footer__actions > a,.footer-data-button')].map(node=>node.getBoundingClientRect());return links.every(box=>Math.abs(box.top-links[0].top)<1&&Math.abs(box.height-links[0].height)<1);})()"),true,'Personal data shares the same line and height as the other footer links');
      assert.equal(await evaluate("(()=>{const box=document.querySelector('.personal-data-download button').getBoundingClientRect();return box.left>=0&&box.right<=innerWidth;})()"),true);
      await click('.footer-data-button');
      assert.equal(await evaluate("(()=>{const box=document.querySelector('.personal-data-dialog').getBoundingClientRect();return box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight;})()"),true,'Confirmation fits the viewport');
      assert.equal(await evaluate("document.querySelector('.personal-data-dialog').scrollWidth<=document.querySelector('.personal-data-dialog').clientWidth"),true);
      await click('.data-export-cancel');
    }
    if(tool!=='bring'){
      await command('Page.navigate',{url:origin+'?page='+tool});await until(()=>evaluate("document.querySelector('#create-title')!==null"));
      await input('#create-title','Organiser without a ballot');await input('#create-name','Non-voting Owner');await input('#create-password','another-secret');
      await click('.create-planner-organizer .participation-choice input');
      if(tool==='planner')await click('.calendar-cell[data-day] button');
      else for(const label of ['First','Second']){await input('.item-composer input',label);await click('.item-add');}
      await click('.create-actions button[type=submit]');await until(()=>evaluate("document.querySelector('.share-link-segment')!==null"));
      const otherId=[...backend.state.polls.keys()].at(-1);
      await command('Page.navigate',{url:origin+'?'+param+'='+otherId});await signedIn();
      const ownSetup=(await download()).data.events[0];
      assert.deepEqual(ownSetup.subject.roles,['organizer']);assert.equal(ownSetup.subject.participantId,null);
      assert.equal(ownSetup.event.id,otherId);assert.equal(ownSetup.subject.signInName,'Non-voting Owner');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: '+tool+' private JSON download, authenticated access, anonymous names, isolation, online-only fetch, revoked credentials, cancelled responses and closed events.');
  });}finally{await backend.close();}
}
