import assert from 'node:assert/strict';
import {withBrowser,until,pause} from './fixtures/browser.mjs';
import {createPlannerBackend} from './fixtures/planner-backend.mjs';
const backend=await createPlannerBackend();
process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
try{await withBrowser(async({command,evaluate,origin,errors})=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});
  await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');localStorage.setItem('amigo-date-view','cards');"});
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const select=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  const ready=()=>until(()=>evaluate("document.querySelector('.voter-availability[data-open=true] .date-cards .segmented-control--status button')?.disabled===false"));
  const answer=(index,label)=>click(`.voter-ballot .date-cards > li:nth-child(${index}) .segmented-control--status button[aria-label$="${label}"]`);
  for(const mode of ['standard','yes-no'])for(const required of [false,true]){
    await command('Page.navigate',{url:origin+'?page=planner'});await until(()=>evaluate("document.querySelector('#planner-voting-mode')!==null"));
    assert.equal(await evaluate("document.querySelector('#planner-voting-mode').options.length"),2);
    await select('#planner-voting-mode',mode);
    if(required)await click('.choice-require-all input');
    if(required||mode!=='standard'){
      await pause(300);await command('Page.reload');await until(()=>evaluate("document.querySelector('.resume-draft')!==null"));await click('.resume-draft');
      assert.equal(await evaluate("document.querySelector('#planner-voting-mode').value"),mode);
      assert.equal(await evaluate("document.querySelector('.choice-require-all input').checked"),required);
    }
    await input('#create-title','Date formats');await input('#create-name','Mark');await input('#create-password','secret');
    if(required)await click('.anonymous-choice input');
    const days=await evaluate("[...document.querySelectorAll('.calendar-cell[data-day]')].slice(0,2).map(node=>node.dataset.day)");
    for(const day of days)await click(`.calendar-cell[data-day="${day}"] button`);
    await click('.create-actions button[type=submit]');await until(()=>evaluate("document.querySelector('.share-link-segment')!==null"));
    const id=[...backend.state.polls.keys()].at(-1),poll=backend.state.polls.get(id),owner=poll.organizerVoter,[a,b]=days;
    assert.equal(poll.votingMode,mode);assert.equal(poll.requireAll,required);
    await command('Page.navigate',{url:origin+'?poll='+id});await ready();
    assert.equal(await evaluate("document.querySelectorAll('.voter-ballot .date-cards > li:first-child .segmented-control--status button').length"),mode==='yes-no'?2:3);
    assert.equal(await evaluate("document.querySelector('.vote-save-feedback').dataset.state"),required?'required':'ready');
    const before=backend.state.votes.length;
    await answer(1,'Yes');
    if(required){
      assert.equal(backend.state.votes.length,before,'Incomplete dates are never sent');
      assert.equal(poll.votes[owner].votesJson,'{}');
      assert.equal(await evaluate("document.querySelector('.voting-save-status').textContent"),'Answer 1 more date.');
      // The local draft follows the view switch and calendar cycles omit maybe in yes/no.
      await click('.voter-ballot .date-view-actions button[aria-label=Calendar]');
      await until(()=>evaluate("document.querySelector('.voter-ballot .calendar-day-button--vote')!==null"));
      const calendarButton=`.voter-ballot .calendar-cell[data-day="${a}"] button`;
      await click(calendarButton);
      assert.equal(await evaluate(`document.querySelector(${JSON.stringify(calendarButton)}).classList.contains('vote-${mode==='yes-no'?'no':'maybe'}')`),true);
      assert.equal(backend.state.votes.length,before);
      await click('.voter-ballot .date-view-actions button[aria-label=Cards]');await ready();
      await command('Network.enable');await command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
      await until(()=>evaluate("document.querySelector('.voter-ballot .date-cards button').disabled"));
      assert.equal(backend.state.votes.length,before);
      await command('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
      await evaluate("document.dispatchEvent(new Event('visibilitychange'))");await ready();
      assert.equal(backend.state.votes.length,before,'Reconnecting does not send an incomplete draft');
    }else{
      await until(()=>JSON.parse(poll.votes[owner].votesJson)[a]==='yes');await ready();
      await answer(1,'Yes');await until(()=>!JSON.parse(poll.votes[owner].votesJson)[a]);await ready();
      await answer(1,'Yes');await until(()=>JSON.parse(poll.votes[owner].votesJson)[a]==='yes');await ready();
    }
    await answer(2,mode==='standard'?'Maybe':'No');
    await until(()=>Object.keys(JSON.parse(poll.votes[owner].votesJson)).length===2);await ready();
    await until(()=>evaluate("document.querySelector('.vote-save-feedback').dataset.state==='saved'"));
    if(required){
      assert.equal(backend.state.votes.length,before+1);
      assert.deepEqual(Object.keys(backend.state.votes.at(-1).body.expectedTimes).sort(),[...days].sort(),'Every date time is checked in a full ballot');
      backend.state.rejectBallotOnce=true;await answer(2,'Yes');
      await until(()=>evaluate("document.querySelector('.vote-save-feedback').dataset.state==='failed'"));
      await evaluate("document.dispatchEvent(new Event('visibilitychange'))");await ready();
      await evaluate("[...document.querySelectorAll('.voter-ballot button')].find(button=>button.textContent==='Save answers again').click()");
      await until(()=>JSON.parse(poll.votes[owner].votesJson)[b]==='yes');await ready();
    }
    await command('Page.reload');await ready();
    assert.equal(await evaluate("document.querySelectorAll('.voter-ballot .date-cards [aria-checked=true]').length"),2);
    await click('.unlock-form button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-voting-mode')!==null"));
    assert.equal(await evaluate("document.querySelector('#edit-voting-mode').value"),mode);
    assert.equal(await evaluate("document.querySelector('.choice-require-all input').checked"),required);
    await click('.choice-require-all input');await click('.organizer-panel button[type=submit]');
    assert.equal(poll.requireAll,required,'Destructive setting changes wait for confirmation');
    await click('.organizer-panel button[type=submit]');await until(()=>poll.requireAll===!required);await ready();
    assert.equal(poll.votes[owner].votesJson,'{}');assert.equal(poll.votingRevision,1);assert.equal(Object.keys(poll.dates).length,2);
    if(!required){
      await answer(1,'Yes');const count=backend.state.votes.length;
      await command('Page.reload');await ready();
      assert.equal(backend.state.votes.length,count,'Refresh never replays an incomplete ballot');
      assert.equal(await evaluate("document.querySelectorAll('.voter-ballot .date-cards [aria-checked=true]').length"),0);
    }
    for(const width of [320,720,1440]){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});await pause(50);
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
    }
    await click('.unlock-form button[value=final]');await until(()=>evaluate("document.querySelector('.organizer-panel--final')!==null"));
    if(mode==='yes-no')assert.equal(await evaluate("document.querySelector('.organizer-panel--final .date-card-tally').textContent.includes('?')"),false);
    await click('.organizer-panel--final .date-cards button');await click('.organizer-panel--final > .edit-actions > button');
    await until(()=>poll.status==='closed');
    await click('.unlock-form button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-voting-mode')!==null"));
    assert.equal(await evaluate("document.querySelector('#edit-voting-mode').disabled"),true,'Reopen before changing closed voting settings');
    await command('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: planner yes/no and yes/maybe/no, optional/required ballots, draft recovery, calendar/cards drafts, offline blocking, atomic saves, retry, confirmed resets, closed settings and responsive layouts.');
});}finally{await backend.close();}
