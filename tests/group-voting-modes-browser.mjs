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
  for(const initial of ['multiple','single']){
    await command('Page.navigate',{url:origin+'?page=group-vote'});await until(()=>evaluate("document.querySelector('#choice-voting-mode')!==null"));
    assert.equal(await evaluate("document.querySelector('#choice-voting-mode').value"),'standard');
    await select('#choice-voting-mode',initial);await pause(300);await command('Page.reload');
    await until(()=>evaluate("document.querySelector('.resume-draft')!==null"));await click('.resume-draft');
    assert.equal(await evaluate("document.querySelector('#choice-voting-mode').value"),initial,'draft preserves only-mode changes');
    await click('.clear-draft');await click('.draft-reset-confirm');await until(()=>evaluate("document.querySelector('#choice-voting-mode').value==='standard'"));
    await select('#choice-voting-mode',initial);
    await input('#create-title','Where to go?');await input('#create-name','Mark');await input('#create-password','secret');
    for(const label of ['Beach','Forest']){await input('.item-composer input',label);await click('.item-add');}
    await click('.create-actions button[type=submit]');await until(()=>evaluate("document.querySelector('.share-link-segment')!==null"));
    const id=[...backend.state.polls.keys()].at(-1),poll=backend.state.polls.get(id),[a,b]=Object.keys(poll.options),owner=poll.organizerVoter;
    await command('Page.navigate',{url:origin+'?vote='+id});
    await until(()=>evaluate("document.querySelector('.choice-selection input')?.disabled===false"));
    const control=initial==='single'?'radio':'checkbox';
    assert.equal(await evaluate(`document.querySelectorAll('.voter-ballot input[type=${control}]').length`),2);
    await click('.choice-card:first-child .choice-selection');
    await until(()=>JSON.parse(poll.votes[owner].votesJson)[a]==='yes');await until(()=>evaluate("document.querySelector('.choice-selection input').disabled===false"));
    await click('.choice-card:last-child .choice-selection');
    await until(()=>JSON.parse(poll.votes[owner].votesJson)[b]==='yes');await until(()=>evaluate("document.querySelector('.choice-selection input').disabled===false"));
    assert.equal(Object.keys(JSON.parse(poll.votes[owner].votesJson)).length,initial==='single'?1:2);
    assert.equal(await evaluate("document.querySelectorAll('.choice-selection input:checked').length"),initial==='single'?1:2);
    assert.equal(await evaluate(`(async()=>{const {rpc}=await import('/src/data/backend.js'),{choiceShareText}=await import('/src/utils/choices.js');const poll=await rpc('amigo_choice_read',{p:'${id}'});return choiceShareText(poll,location.href).includes('1 vote')&&!choiceShareText(poll,location.href).includes(' · 0 ?');})()`),true,'share summary counts selections without maybe/no');
    for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark'])for(const width of [320,720,1440]){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      await select('.language-select',locale);await evaluate(`document.documentElement.dataset.theme='${theme}'`);
      assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"),true);
      assert.equal(await evaluate("[...document.querySelectorAll('.choice-selection input')].every(input=>input.getBoundingClientRect().width===20&&input.getBoundingClientRect().height===20)"),true,'controls retain the compact house style');
    }
    await select('.language-select','en-GB');
    const next=initial==='multiple'?'single':'multiple';
    await click('button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-voting-mode')!==null"));
    assert.equal(await evaluate("document.querySelector('#edit-voting-mode').value"),initial);
    await select('#edit-voting-mode',next);
    const before=backend.state.requests.filter(request=>request.kind==='edit').length;
    await click('.organizer-panel button[type=submit]');
    assert.equal(backend.state.requests.filter(request=>request.kind==='edit').length,before);
    assert.equal(await evaluate("document.querySelector('.organizer-panel [role=status]').textContent.includes('clears all answers')"),true);
    await textClick('.organizer-panel .edit-actions button','Back');assert.equal(poll.votingMode,initial);
    await click('.organizer-panel button[type=submit]');await click('.organizer-panel button[type=submit]');
    await until(()=>poll.votingMode===next);await until(()=>evaluate("document.querySelector('#edit-voting-mode')===null"));
    assert.equal(poll.votes[owner].votesJson,'{}');assert.equal(Object.keys(poll.options).length,2);
    await until(()=>evaluate("document.querySelector('.choice-selection input').disabled===false"));
    await click('.choice-card:first-child .choice-selection');await until(()=>JSON.parse(poll.votes[owner].votesJson)[a]==='yes');
    await until(()=>evaluate("document.querySelector('.choice-selection input').disabled===false"));
    if(next==='single'){
      await textClick('.choice-selection-help button','Clear selection');await until(()=>poll.votes[owner].votesJson==='{}');
      await until(()=>evaluate("document.querySelector('.choice-selection input').disabled===false"));
      await click('.choice-card:first-child .choice-selection');await until(()=>JSON.parse(poll.votes[owner].votesJson)[a]==='yes');
    }
    // Saving unchanged voting settings must preserve answers and the mode revision.
    await until(()=>evaluate("document.querySelector('.choice-selection input').disabled===false"));
    await click('button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-title')!==null"));
    await input('#edit-title','Keep my vote');await click('.organizer-panel button[type=submit]');await until(()=>poll.title==='Keep my vote');
    assert.equal(poll.votingRevision,1);assert.equal(JSON.parse(poll.votes[owner].votesJson)[a],'yes');
    await command('Page.reload');await until(()=>evaluate("document.querySelector('.choice-selection input:checked')!==null"));
    assert.equal(await evaluate("document.querySelector('.choice-selection input').type"),next==='single'?'radio':'checkbox');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: group voting formats, draft recovery/reset, single/multiple selections, clearing, confirmed mode changes, retained options, share summaries and 24 layouts.');
});}finally{await backend.close();}
