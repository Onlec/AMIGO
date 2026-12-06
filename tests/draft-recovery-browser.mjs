import assert from 'node:assert/strict';
import {withBrowser,until,pause} from './fixtures/browser.mjs';
process.env.VITE_SUPABASE_URL='';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='';
await withBrowser(async({command,evaluate,origin,errors})=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  const navigate=path=>command('Page.navigate',{url:origin+path});
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const keys={planner:'amigo-planner-live-v1:create-draft','group-vote':'amigo-group-vote-v1:create-draft',bring:'amigo-bring-v1:draft'};
  await navigate('');await until(()=>evaluate("document.querySelector('.language-select')!==null"));
  await evaluate(`(async()=>{
    const planner=await import('/src/data/draft.js'),choice=await import('/src/data/choiceDraft.js'),bring=await import('/src/data/bringDraft.js');
    window.seedDraft=tool=>{
      const base={title:'Draft '+tool,description:'Keep this description',organizerName:'Mark',password:'Never store this'};
      if(tool==='planner')planner.saveDraft({...base,participating:false,timesEnabled:true,defaultTime:'18:00',selectedDates:{'2027-01-02':{time:'18:00'},'2027-01-03':{time:'19:00'}}});
      if(tool==='group-vote')choice.saveChoiceDraft({...base,options:[{id:crypto.randomUUID(),label:'Restaurant A',description:'Terrace'},{id:crypto.randomUUID(),label:'Restaurant B',description:''}]});
      if(tool==='bring')bring.saveBringDraft({...base,items:[{id:crypto.randomUUID(),label:'Bread',description:'Gluten free',quantity:2},{id:crypto.randomUUID(),label:'Juice',description:'',quantity:3}]});
    };
    for(const tool of ['planner','group-vote','bring'])seedDraft(tool);
    sessionStorage.setItem('saved-session','keep');localStorage.setItem('unrelated-data','keep');
    const data=await import('/src/data/polls.js');await data.updateLocal('existing-poll',row=>{row.base={title:'Existing poll',votes:{person:{name:'Existing voter',votesJson:'{"date":"yes"}'}}};});
  })()`);
  for(const tool of Object.keys(keys)){
    const key=keys[tool],otherKey=Object.values(keys).find(value=>value!==key);
    const original=await evaluate(`localStorage.getItem('${key}')`),other=await evaluate(`localStorage.getItem('${otherKey}')`);
    assert.equal(original.includes('Never store this'),false);
    await navigate('?page='+tool);await until(()=>evaluate("document.querySelector('.resume-draft')!==null"));
    assert.equal(await evaluate("document.querySelector('#create-title')"),null,'nothing is restored before a choice');
    await pause(tool==='planner'?2700:300);
    assert.equal(await evaluate("document.querySelector('.resume-draft')!==null"),true,'recovery does not disappear on a timer');
    assert.equal(await evaluate(`localStorage.getItem('${key}')`),original,'waiting must not replace the saved draft');
    for(const width of [320,900])for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark']){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      await evaluate(`(()=>{const select=document.querySelector('.language-select');select.value='${locale}';select.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='${theme}';})()`);
      await click('.clear-draft');
      assert.equal(await evaluate("document.querySelector('.draft-reset-cancel').closest('dialog').open"),true);
      assert.equal(await evaluate("document.activeElement.classList.contains('draft-reset-cancel')"),true,'confirmation starts on the safe Cancel action');
      assert.equal(await evaluate("(()=>{const box=document.querySelector('.draft-reset-cancel').closest('dialog').getBoundingClientRect();return box.left>=0&&box.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth;})()"),true,'confirmation fits the screen');
      await click('.draft-reset-cancel');
      assert.equal(await evaluate(`localStorage.getItem('${key}')`),original,'cancel keeps the complete draft');
    }
    await click('.resume-draft');await until(()=>evaluate("document.querySelector('#create-title')!==null"));
    assert.equal(await evaluate("document.querySelector('#create-title').value"),'Draft '+tool);
    assert.equal(await evaluate("document.querySelector('#create-description').value"),'Keep this description');
    assert.equal(await evaluate("document.querySelector('#create-password').value"),'');
    if(tool==='planner'){
      assert.equal(await evaluate("document.querySelectorAll('.date-row').length"),2);
      assert.equal(await evaluate("document.querySelector('.time-bulk-row input').value"),'18:00');
      await input('.time-bulk-row input','20:00');
    }else{
      assert.equal(await evaluate("document.querySelectorAll('.item-list-row').length"),2);
      await input('.item-composer input','Not added yet');
      await click('.item-list-row:first-child .item-edit');
    }
    await input('#create-password','secret');await input('#create-title','Edited draft');
    await click('.create-actions .clear-draft');await click('.draft-reset-cancel');
    assert.equal(await evaluate("document.querySelector('#create-title').value"),'Edited draft','cancel never changes current input');
    await click('.create-actions .clear-draft');await click('.draft-reset-confirm');
    await until(()=>evaluate("document.querySelector('#create-title')?.value===''"));
    assert.deepEqual(await evaluate("['#create-title','#create-description','#create-name','#create-password'].map(id=>document.querySelector(id).value)"),['','','','']);
    if(tool==='planner'){
      assert.equal(await evaluate("document.querySelectorAll('.date-row,.time-bulk-row').length"),0);
      assert.equal(await evaluate("document.querySelector('.date-time-fields input[type=checkbox]').checked"),false);
    }else{
      assert.equal(await evaluate("document.querySelectorAll('.item-list-row').length"),0);
      assert.equal(await evaluate("document.querySelector('.item-composer input').value"),'','reset clears uncommitted item input too');
    }
    await evaluate("window.dispatchEvent(new Event('pagehide'))");await pause(350);
    assert.equal(await evaluate(`localStorage.getItem('${key}')`),null,'late autosave cannot revive cleared data');
    assert.equal(await evaluate(`localStorage.getItem('${otherKey}')`),other,'other tools retain their own drafts');
    assert.equal(await evaluate("sessionStorage.getItem('saved-session')"),'keep');
    assert.equal(await evaluate("localStorage.getItem('unrelated-data')"),'keep');
    assert.equal(await evaluate("document.querySelector('.language-select').value"),'nl-BE');
    await command('Page.reload');await until(()=>evaluate("document.querySelector('#create-title')!==null"));
    assert.equal(await evaluate("document.querySelector('.draft-recovery')"),null,'cleared drafts stay blank after refreshing');
    await evaluate(`(async()=>{const mod=await import('${tool==='planner'?'/src/data/draft.js':tool==='bring'?'/src/data/bringDraft.js':'/src/data/choiceDraft.js'}');const save=mod.saveDraft||mod.saveChoiceDraft||mod.saveBringDraft;save({title:'Discard me',options:[],items:[]});})()`);
    await command('Page.reload');await until(()=>evaluate("document.querySelector('.resume-draft')!==null"));
    await click('.clear-draft');await click('.draft-reset-confirm');
    await until(()=>evaluate("document.querySelector('#create-title')?.value===''"));
    assert.equal(await evaluate(`localStorage.getItem('${key}')`),null,'Start fresh uses confirmed clearing');
  }
  assert.equal(await evaluate("import('/src/data/polls.js').then(data=>data.readLocal('existing-poll')).then(row=>row.base.votes.person.votesJson)"),'{"date":"yes"}','confirmed polls and answers are untouched');
  assert.deepEqual(errors,[]);
  console.log('PASS: explicit resume/start fresh for three tools, complete confirmed reset, cancel, secrets, dates/times, item editor state, draft isolation, no delayed revival and existing poll/session preservation.');
});
