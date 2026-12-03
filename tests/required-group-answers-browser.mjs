import assert from 'node:assert/strict';
import {withBrowser,until,pause} from './fixtures/browser.mjs';
import {createPlannerBackend} from './fixtures/planner-backend.mjs';
const backend=await createPlannerBackend('group-vote');
process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
try{await withBrowser(async({command,evaluate,origin,errors})=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');"});
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const textClick=(selector,text)=>evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(node=>node.textContent===${JSON.stringify(text)}).click()`);
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const select=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  const ready=()=>until(()=>evaluate("document.querySelector('.voter-ballot .segmented-control--status button')?.disabled===false"));
  const answer=(index,label)=>click(`.voter-ballot .choice-card:nth-child(${index}) button[aria-label$=" ${label}"]`);
  for(const mode of ['standard','yes-no'])for(const required of [false,true]){
    await command('Page.navigate',{url:origin+'?page=group-vote'});await until(()=>evaluate("document.querySelector('#choice-voting-mode')!==null"));
    await select('#choice-voting-mode',mode);
    assert.equal(await evaluate("document.querySelector('.choice-require-all input').checked"),false);
    if(required)await click('.choice-require-all input');
    await pause(300);await command('Page.reload');
    if(mode!=='standard'||required){await until(()=>evaluate("document.querySelector('.resume-draft')!==null"));await click('.resume-draft');}
    await until(()=>evaluate("document.querySelector('#choice-voting-mode')!==null"));
    assert.equal(await evaluate("document.querySelector('.choice-require-all input').checked"),required);
    await select('#choice-voting-mode','multiple');assert.equal(await evaluate("document.querySelector('.choice-require-all')"),null);
    await select('#choice-voting-mode',mode);assert.equal(await evaluate("document.querySelector('.choice-require-all input').checked"),false);
    if(required)await click('.choice-require-all input');
    await input('#create-title','All answers');await input('#create-name','Mark');await input('#create-password','secret');
    if(required)await click('.create-planner-settings .anonymous-choice input');
    for(const label of ['Beach','Forest']){await input('.item-composer input',label);await click('.item-add');}
    await click('.create-actions button[type=submit]');await until(()=>evaluate("document.querySelector('.share-link-segment')!==null"));
    const id=[...backend.state.polls.keys()].at(-1),poll=backend.state.polls.get(id),owner=poll.organizerVoter,[a,b]=Object.keys(poll.options);
    await command('Page.navigate',{url:origin+'?vote='+id});await ready();
    assert.equal(await evaluate("document.querySelector('.vote-save-feedback').dataset.state"),required?'required':'ready');
    assert.equal(await evaluate("document.querySelectorAll('.voter-ballot .choice-card:first-child button').length"),mode==='yes-no'?2:3);
    assert.equal(await evaluate(`document.querySelector('.voter-ballot button[aria-label$=" Maybe"]')!==null`),mode==='standard');
    const before=backend.state.votes.length;
    await answer(1,'Yes');
    if(required){
      assert.equal(backend.state.votes.length,before,'incomplete draft is not sent or queued');
      assert.equal(poll.votes[owner].votesJson,'{}');
      assert.equal(await evaluate("document.querySelector('.voting-save-status').textContent"),'Answer 1 more option.');
      assert.equal(await evaluate("document.querySelector('.voter-ballot .choice-card:first-child button[aria-checked=true]').getAttribute('aria-label').endsWith(' Yes')"),true);
      assert.equal(await evaluate("document.querySelector('.choice-required-help')!==null"),true);
      // Re-selecting a required rating never turns it into a blank.
      await answer(1,mode==='standard'?'Yes':'No');
      assert.equal(await evaluate("document.querySelector('.voter-ballot .choice-card:first-child button[aria-checked=true]')!==null"),true);
    }else{
      await until(()=>JSON.parse(poll.votes[owner].votesJson)[a]==='yes');await ready();
      await answer(1,'Yes');await until(()=>!JSON.parse(poll.votes[owner].votesJson)[a]);await ready();
      await answer(1,'Yes');await until(()=>JSON.parse(poll.votes[owner].votesJson)[a]==='yes');await ready();
    }
    await answer(2,mode==='standard'?'Maybe':'No');
    await until(()=>Object.keys(JSON.parse(poll.votes[owner].votesJson)).length===2);await ready();
    await until(()=>evaluate("document.querySelector('.voting-save-status').textContent==='All changes saved.'"));
    if(required){
      assert.equal(backend.state.votes.length,before+1,'one full atomic ballot is submitted');
      assert.equal(Object.keys(backend.state.votes.at(-1).body.changes).length,2);
      assert.equal(await evaluate("document.querySelector('.choice-required-help')"),null);
      assert.equal(await evaluate("document.querySelectorAll('.voter-ballot .choice-card [aria-checked=true]').length"),2);
      // A rejected update retains the complete local draft and offers an explicit retry.
      backend.state.rejectBallotOnce=true;await answer(2,'Yes');
      await until(()=>evaluate("[...document.querySelectorAll('.voter-ballot button')].some(button=>button.textContent==='Save answers again')"));
      assert.equal(await evaluate("document.querySelector('.vote-save-feedback').dataset.state"),'failed');
      assert.equal(JSON.parse(poll.votes[owner].votesJson)[b],mode==='standard'?'maybe':'no');
      await evaluate("document.dispatchEvent(new Event('visibilitychange'))");await ready();
      assert.equal(await evaluate("document.querySelector('.vote-save-feedback').dataset.state"),'failed','Reconnection does not confirm a rejected answer');
      await textClick('.voter-ballot button','Save answers again');
      await until(()=>JSON.parse(poll.votes[owner].votesJson)[b]==='yes');await ready();
    }
    if(mode==='yes-no')assert.equal(await evaluate(`(async()=>{const {rpc}=await import('/src/data/backend.js'),{choiceShareText}=await import('/src/utils/choices.js');const poll=await rpc('amigo_choice_read',{p:'${id}'});return choiceShareText(poll,location.href).includes(' ?');})()`),false,'yes/no sharing does not display maybe totals');
    await command('Page.reload');await ready();
    assert.equal(await evaluate("document.querySelectorAll('.voter-ballot .choice-card [aria-checked=true]').length"),2);
    await click('button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-voting-mode')!==null"));
    assert.equal(await evaluate("document.querySelector('.choice-require-all input').checked"),required);
    await click('.choice-require-all input');await click('.organizer-panel button[type=submit]');
    assert.equal(poll.requireAll,required,'requirement changes wait for confirmation');
    await textClick('.organizer-panel .edit-actions button','Back');
    await click('.organizer-panel button[type=submit]');await click('.organizer-panel button[type=submit]');
    await until(()=>poll.requireAll===!required);await until(()=>evaluate("document.querySelector('#edit-voting-mode')===null"));
    assert.equal(poll.votes[owner].votesJson,'{}');assert.equal(Object.keys(poll.options).length,2);
    if(!required){
      await ready();await answer(1,'Yes');
      const count=backend.state.votes.length;
      await command('Page.reload');await ready();
      assert.equal(backend.state.votes.length,count,'refresh never replays an incomplete ballot');
      assert.equal(await evaluate("document.querySelectorAll('.voter-ballot [aria-checked=true]').length"),0,'an incomplete in-memory draft is not restored as a saved vote');
    }
    for(const width of [320,720,1440]){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: optional/required yes/no and yes/maybe/no, no partial writes, full autosave, retry, draft recovery, changed requirements and 12 layouts.');
});}finally{await backend.close();}
