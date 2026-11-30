import assert from 'node:assert/strict';
import en from '../src/i18n/en-GB.js';
import {withBrowser,until,pause} from './fixtures/browser.mjs';
import {createPlannerBackend} from './fixtures/planner-backend.mjs';
const backend=await createPlannerBackend('group-vote');
process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
try{await withBrowser(async({command,evaluate,origin,errors,screenshot})=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await command('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('amigo-locale','en-GB');window.copied=[];window.clipboardFails=false;Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{if(window.clipboardFails)throw Error('Denied');copied.push(text);}}});`});
  const navigate=path=>command('Page.navigate',{url:origin+path});
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const clickText=(selector,text)=>evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(el=>el.textContent===${JSON.stringify(text)}).click()`);
  const homeEdges=new Map();
  await navigate('');await until(()=>evaluate("document.querySelectorAll('#grid a').length===2"));
  assert.deepEqual(await evaluate("[...document.querySelectorAll('#grid a')].map(el=>el.getAttribute('href'))"),['?page=planner','?page=group-vote']);
  assert.equal(await evaluate("document.querySelector('#rt').textContent"),'Date planner');
  assert.equal(await evaluate("document.querySelectorAll('.home-principles__grid > div').length"),3);
  for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark'])for(const width of [320,390,719,720,768,859,860,861,899,900,1120,1440]){
    await evaluate(`(()=>{const select=document.querySelector('.language-select');select.value='${locale}';select.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='${theme}';})()`);
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});await pause(50);
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`home/${locale}/${theme}/${width}`);
    assert.equal(await evaluate(`(()=>{
      const segment=document.querySelector('.home-tool-index'),frame=segment.querySelector('.frame').getBoundingClientRect(),selected=segment.querySelector('.now').getBoundingClientRect();
      return innerWidth>720 ? selected.left>=frame.right && Math.abs(selected.top+selected.height/2-frame.top-frame.height/2)<1 : selected.top>=frame.bottom;
    })()`),true,`rotary and selected tool share one responsive segment/${locale}/${theme}/${width}`);
    const edges=await evaluate(`(()=>{
      const content=document.querySelector('.home-page .hero').getBoundingClientRect();
      const logo=document.querySelector('.logo').getBoundingClientRect();
      const footer=document.querySelector('.footer-statistic__prefix').getBoundingClientRect();
      const nav=document.querySelector('.top nav').getBoundingClientRect();
      const frame=document.querySelector('.frame'),controls=frame.querySelector('.ctl');
      const emptyFrame=frame.getBoundingClientRect().bottom-parseFloat(getComputedStyle(frame).borderBottomWidth)-controls.getBoundingClientRect().bottom;
      return {left:content.left,right:content.right,emptyFrame,aligned:Math.abs(logo.left-content.left)<1&&Math.abs(footer.left-content.left)<1&&Math.abs(nav.right-content.right)<1};
    })()`);
    assert.equal(edges.aligned,true,`home rails/${locale}/${theme}/${width}`);homeEdges.set(locale+theme+width,edges);
    assert.ok(Math.abs(edges.emptyFrame)<1,`rotary frame ends immediately below its controls/${locale}/${theme}/${width}: ${edges.emptyFrame}`);
  }
  await evaluate("(()=>{const select=document.querySelector('.language-select');select.value='en-GB';select.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='light';document.querySelector('#sv').focus();})()");
  await screenshot('home-desktop');
  if(process.argv.includes('--screenshots')){
    await command('Emulation.setDeviceMetricsOverride',{width:861,height:1000,deviceScaleFactor:1,mobile:false});
    await screenshot('home-breakpoint');
  }
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});await screenshot('home-mobile');
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight'});await until(()=>evaluate("document.querySelector('#rt').textContent==='Group vote'"));
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Home'});await until(()=>evaluate("document.querySelector('#rt').textContent==='Date planner'"));
  await click('#nx');await until(()=>evaluate("document.querySelector('#rt').textContent==='Group vote'"));
  await evaluate("localStorage.setItem('amigo-planner-live-v1:create-draft',JSON.stringify({title:'Keep my planner',selectedDates:{}}))");
  await click('#open');await until(()=>evaluate("document.querySelector('.choice-fields')!==null"));
  for(const width of [320,390,719,720,768,899,900,1440]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});await pause(50);
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`create/${width}`);
    const choices=await evaluate(`(()=>{
      const list=document.querySelector('.choice-fields');
      const rows=[...list.querySelectorAll('.choice-editor')].map(node=>node.getBoundingClientRect());
      const segment=document.querySelector('#choice-options');
      const inset=parseFloat(getComputedStyle(segment).paddingLeft)+parseFloat(getComputedStyle(segment).borderLeftWidth);
      const first=document.querySelector('.create-planner-settings .planner-fields').getBoundingClientRect();
      const second=document.querySelector('.create-planner-organizer .planner-fields').getBoundingClientRect();
      return {full:Math.abs(list.getBoundingClientRect().right-segment.getBoundingClientRect().right+inset)<1,
        paired:Math.abs(rows[0].top-rows[1].top)<1&&Math.abs(rows[0].left-first.left)<1&&Math.abs(rows[0].right-first.right)<1&&Math.abs(rows[1].left-second.left)<1&&Math.abs(rows[1].right-second.right)<1,
        stacked:rows[1].top>rows[0].bottom};
    })()`);
    assert.equal(choices.full,true,`choice fields fill the segment/${width}`);
    assert.equal(width>=720?choices.paired:choices.stacked,true,`choice fields align with the upper segments/${width}`);
  }
  if(process.argv.includes('--screenshots')){
    await screenshot('group-vote-create-desktop');
    await command('Emulation.setDeviceMetricsOverride',{width:899,height:900,deviceScaleFactor:1,mobile:false});
    await screenshot('group-vote-create-tablet');
    await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  }
  await click('button[type=submit]');assert.equal(await evaluate('document.activeElement.id'),'create-title');
  await input('#create-title','Where shall we eat?');await input('#create-name','Mark');await input('#create-password','organizer');
  await input('.choice-editor:nth-child(1) input','Restaurant A');await input('.choice-editor:nth-child(1) .planner-field:nth-child(2) input','A terrace with room for everyone');
  await input('.choice-editor:nth-child(2) input','Restaurant B');
  await pause(300);await command('Page.reload');await until(()=>evaluate("document.querySelector('#create-title')?.value==='Where shall we eat?'"));
  assert.equal(await evaluate("document.querySelector('#create-password').value"),'');
  assert.equal(await evaluate("localStorage.getItem('amigo-group-vote-v1:create-draft').includes('organizer\"')"),false);
  await input('#create-password','organizer');backend.state.holdKind='createPoll';await click('button[type=submit]');
  await until(()=>backend.state.requests.length>0);assert.equal(await evaluate("new URLSearchParams(location.search).has('vote')"),false);
  backend.release();await until(()=>evaluate("new URLSearchParams(location.search).get('screen')==='share'"));
  const id=await evaluate("new URLSearchParams(location.search).get('vote')");
  const poll=backend.state.polls.get(id),[a,b]=Object.keys(poll.options),owner=poll.organizerVoter;
  assert.equal(await evaluate("localStorage.getItem('amigo-group-vote-v1:create-draft')"),null);
  assert.ok((await evaluate("localStorage.getItem('amigo-planner-live-v1:create-draft')")).includes('Keep my planner'));
  await click('.edit-actions a');await until(()=>evaluate("document.querySelector('.choice-cards button')?.disabled===false"));
  assert.equal(await evaluate("document.querySelector('.calendar')!==null"),false);
  await click('.choice-card:nth-child(1) button');await until(()=>JSON.parse(poll.votes[owner].votesJson)[a]==='yes');
  await until(()=>evaluate("document.querySelector('.voting-progress__remaining').textContent==='1 choice left'"));
  await click('.choice-card:nth-child(2) button');await until(()=>JSON.parse(poll.votes[owner].votesJson)[b]==='yes');
  assert.equal(backend.state.votes[0].body.expectedRevisions[a],1);
  await click('.share-poll > button');await click('.share-panel button');assert.equal(await evaluate('copied.at(-1)'),origin+'?vote='+id);
  await click('.share-poll > button');await click('.share-panel button:nth-child(2)');assert.ok((await evaluate('copied.at(-1)')).includes('Restaurant A'));
  await evaluate('clipboardFails=true');await click('.share-poll > button');await click('.share-panel button');
  await until(()=>evaluate("document.querySelector('.share-panel textarea')!==null"));
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape'});await evaluate('clipboardFails=false');
  await click('.unlock-form button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-title')!==null"));
  const editFields=await evaluate(`(()=>{
    const title=document.querySelector('#edit-title'),description=document.querySelector('#edit-description');
    return {titleTop:title.getBoundingClientRect().top,descriptionTop:description.getBoundingClientRect().top,
      titleCaption:title.parentElement.querySelector('.field-caption').getBoundingClientRect().top,
      descriptionCaption:description.parentElement.querySelector('.field-caption').getBoundingClientRect().top,
      titleHeight:title.getBoundingClientRect().height};
  })()`);
  assert.ok(Math.abs(editFields.titleTop-editFields.descriptionTop)<1,'Title and description inputs align at the top');
  assert.ok(Math.abs(editFields.titleCaption-editFields.descriptionCaption)<1,'Title and description labels align');
  assert.equal(editFields.titleHeight,48,'The title input keeps its normal height beside a taller textarea');
  assert.equal(await evaluate("document.querySelector('.voter-availability').dataset.open"),'false');
  await input('.organizer-panel .choice-editor:nth-child(1) input','Restaurant C');
  const before=backend.state.requests.length;await click('.organizer-panel button[type=submit]');assert.equal(backend.state.requests.length,before);
  backend.state.loseOnce='edit';await click('.organizer-panel button[type=submit]');await until(()=>evaluate("document.querySelector('.action-feedback button')!==null"));
  assert.ok(await evaluate("document.querySelector('#edit-title')!==null"));
  await click('.action-feedback button');await until(()=>evaluate("document.querySelector('#edit-title')===null"));
  assert.equal(JSON.parse(poll.votes[owner].votesJson)[a],undefined);assert.equal(JSON.parse(poll.votes[owner].votesJson)[b],'yes');
  await click('.unlock-form button[value=final]');await until(()=>evaluate("document.querySelector('.organizer-panel--final')!==null"));
  await click('.organizer-panel .choice-card button');backend.state.holdKind='close';await clickText('.organizer-panel > .edit-actions button','Confirm');
  await until(()=>backend.state.requests.some(req=>req.kind==='close'));assert.equal(await evaluate("document.querySelector('.final-date')!==null"),false);
  backend.release();await until(()=>evaluate("document.querySelector('.final-date')?.textContent==='Chosen: Restaurant C'"));
  await command('Page.reload');await until(()=>evaluate("document.querySelector('.final-date')!==null"));assert.equal(await evaluate("document.querySelector('.final-date--reveal')!==null"),false);
  await evaluate(`import('/src/data/polls.js').then(async data=>{await data.updateLocal('${id}',row=>{row.base={title:'Separate date planner'};});return true;})`);
  assert.equal(await evaluate(`import('/src/data/polls.js').then(async data=>(await data.readLocal('${id}','group-vote')).base.title)`),'Where shall we eat?');
  await click('.unlock-form button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-title')!==null"));
  assert.equal(await evaluate("document.querySelector('.choice-editor input').disabled"),true);
  await clickText('.organizer-panel .edit-actions button','Cancel');await until(()=>evaluate("document.querySelector('.unlock-form button[value=reopen]')!==null"));
  await click('.unlock-form button[value=reopen]');await until(()=>poll.status==='open');
  await click('.voter-credentials button');await until(()=>evaluate("document.querySelector('#voter-name')!==null"));
  await until(()=>backend.state.roles.get(id)===false);
  await input('#voter-name','Mark');await input('#voter-password','wrong');await click('.voter-credentials button');
  await until(()=>evaluate("document.querySelector('.action-feedback .error')!==null"));
  assert.equal(await evaluate("document.querySelector('.action-feedback .error').textContent"),en['login.credentialsMismatch']);
  await input('#voter-name','Guest');await input('#voter-password','guest');await click('.voter-credentials button');
  await until(()=>Object.values(poll.votes).some(person=>person.name==='Guest'));
  await until(()=>evaluate("document.querySelector('.voter-ballot .choice-card button')?.disabled===false"));
  await click('.voter-ballot .choice-card button');await until(()=>backend.state.votes.length===3);
  await click('.share-poll > button');await click('.share-panel button:nth-child(2)');assert.ok((await evaluate('copied.at(-1)')).includes('2/2 responded'));
  for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark'])for(const width of [320,390,768,1440]){
    await evaluate(`(()=>{const select=document.querySelector('.language-select');select.value='${locale}';select.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='${theme}';})()`);
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});await pause(50);
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`${locale}/${theme}/${width}`);
    const expected=homeEdges.get(locale+theme+width);
    const actual=await evaluate("(()=>{const heading=document.querySelector('.poll-heading').getBoundingClientRect();return {left:heading.left,right:heading.right};})()");
    assert.ok(Math.abs(actual.left-expected.left)<1&&Math.abs(actual.right-expected.right)<1,`same home/tool rails/${locale}/${theme}/${width} ${JSON.stringify({actual,expected})}`);
  }
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:850,deviceScaleFactor:1,mobile:true});await screenshot('group-vote-mobile');
  await command('Network.enable');await command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await until(()=>evaluate("document.querySelector('.voter-ballot button')?.disabled===true"));
  assert.deepEqual(errors,[]);console.log('PASS: two-tool rotary/keyboard, isolated drafts/caches, confirmed group creation, votes/revisions, share fallback, destructive edit recovery, final choice/reopen, logout, neutral login, partial responses, 72 layouts and offline blocking.');
});}finally{await backend.close();}
