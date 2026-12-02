import assert from 'node:assert/strict';
import {withBrowser,until,pause} from './fixtures/browser.mjs';
process.env.VITE_SUPABASE_URL='';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='';
await withBrowser(async({command,evaluate,origin,errors})=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const settled=selector=>until(()=>evaluate(`(()=>{const s=document.querySelector(${JSON.stringify(selector)});if(!s)return false;const b=s.querySelector('.collapsible-segment__body'),c=s.querySelector('.collapsible-segment__content');return s.dataset.phase==='idle'&&Math.abs(b.getBoundingClientRect().height-c.getBoundingClientRect().height)<.5;})()`));
  const sample=async(selector,action)=>evaluate(`(async()=>{
    const root=document.querySelector(${JSON.stringify(selector)}),body=root.querySelector('.collapsible-segment__body'),content=root.querySelector('.collapsible-segment__content');
    const before=body.getBoundingClientRect().height;
    ${action};
    const frames=[],started=performance.now();
    do{
      await new Promise(requestAnimationFrame);
      frames.push({height:body.getBoundingClientRect().height,phase:root.dataset.phase,open:root.dataset.open,frame:root.dataset.frame,disabled:root.disabled});
    }while(performance.now()-started<950);
    return {before,after:body.getBoundingClientRect().height,target:content.getBoundingClientRect().height,frames,sameRoot:document.querySelector(${JSON.stringify(selector)})===root};
  })()`);
  function resize(result,grow){
    assert.ok(grow?result.after>result.before+5:result.after<result.before-5,'content changes the segment height');
    assert.ok(result.frames.some(frame=>frame.height>Math.min(result.before,result.after)+1&&frame.height<Math.max(result.before,result.after)-1),'height moves through intermediate sizes');
    assert.ok(result.frames.every(frame=>frame.height>0&&frame.phase==='idle'&&frame.open==='true'&&frame.frame==='true'&&!frame.disabled),'ordinary resizing never closes or disables the segment');
    assert.ok(Math.abs(result.after-result.target)<1,'the segment settles on its content height: '+JSON.stringify({before:result.before,after:result.after,target:result.target}));
  }
  // Creation details also resize smoothly, including the paired description on desktop.
  for(const tool of ['planner','group-vote','bring'])for(const width of [390,1440]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
    await command('Page.navigate',{url:origin+'?page='+tool});
    await until(()=>evaluate("document.querySelector('.create-planner-organizer .anonymous-choice input')!==null"));
    await settled('.create-planner-organizer');
    resize(await sample('.create-planner-organizer',"document.querySelector('.create-planner-organizer .anonymous-choice input').click()"),true);
    if(width>=720)assert.equal(await evaluate("(()=>{const a=document.querySelector('.create-planner-settings').getBoundingClientRect(),b=document.querySelector('.create-planner-organizer').getBoundingClientRect(),description=document.querySelector('#create-description').getBoundingClientRect(),last=document.querySelector('.create-planner-organizer .planner-fields').lastElementChild.getBoundingClientRect();return Math.abs(a.bottom-b.bottom)<1&&Math.abs(description.bottom-last.bottom)<1;})()"),true,'paired frames and description stay aligned');
    resize(await sample('.create-planner-organizer',"document.querySelector('.create-planner-organizer .anonymous-choice input').click()"),false);
  }
  for(const tool of ['group-vote','bring'])for(const width of [390,1440]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
    await command('Page.navigate',{url:origin+'?page='+tool});
    await until(()=>evaluate("document.querySelector('.planner-page h1')!==null"));
    await evaluate("document.querySelector('.resume-draft')?.click()");
    await until(()=>evaluate("document.querySelector('.item-composer input')!==null"));
    const selector=tool==='bring'?'#bring-items':'#choice-options';
    await settled(selector);
    assert.ok(await evaluate(`document.querySelector('${selector} .collapsible-segment__body').getBoundingClientRect().height>0`),'the initial segment is already open');
    for(let i=0;i<3;i++){await input('.item-composer input','Item '+i);await click('.item-add');}
    await settled(selector);
    await input('.item-composer input','One more');
    resize(await sample(selector,"document.querySelector('.item-add').click()"),true);
    resize(await sample(selector,"document.querySelector('.item-list-row:last-child .item-remove').click()"),false);
    await click('.create-actions .clear-draft');
    const reset=await sample(selector,"document.querySelector('.draft-reset-confirm').click()");
    assert.equal(reset.sameRoot,true,'reset keeps the same frame for its close/open animation');
    assert.ok(reset.frames.some(frame=>frame.phase==='closing'));
    assert.ok(reset.frames.some(frame=>frame.height<1),'reset fully closes before replacing the content');
    assert.ok(reset.frames.some(frame=>frame.phase==='opening'));
    await settled(selector);
    assert.equal(await evaluate("document.querySelectorAll('.item-list-row').length"),0);
    assert.equal(await evaluate("document.querySelector('#create-title').value"),'');
  }
  // Confirmed clearing is effective even if navigation interrupts the animation.
  await input('#create-title','Discard before leaving');await pause(300);
  await click('.create-actions .clear-draft');await click('.draft-reset-confirm');
  assert.equal(await evaluate("localStorage.getItem('amigo-bring-v1:draft')"),null);
  await command('Page.navigate',{url:origin});await until(()=>evaluate("document.querySelector('#sv')!==null"));
  await command('Page.navigate',{url:origin+'?page=bring'});await until(()=>evaluate("document.querySelector('#create-title')!==null"));
  assert.equal(await evaluate("document.querySelector('#create-title').value"),'','leaving during the close movement never restores a cleared draft');

  // Existing organisers already use the same height observer, without a mode switch.
  for(const tool of ['group-vote','bring']){
    const id=crypto.randomUUID(),owner=crypto.randomUUID();
    await evaluate(`(async()=>{
      const {updateLocal}=await import('/src/data/polls.js'),{rememberVoterSession}=await import('/src/data/voterSession.js');
      const entries=Object.fromEntries(Array.from({length:3},(_,position)=>{const id=crypto.randomUUID();return [id,{id,label:'Item '+position,description:'',quantity:1,position,revision:1}];}));
      await updateLocal('${id}',row=>{row.base={title:'Organiser resize',description:'',organizer:true,organizerName:'Mark',organizerVoter:'${owner}',status:'open',revision:1,votes:{'${owner}':{name:'Mark',votesJson:'{}'}},claims:{},${tool==='bring'?'items':'options'}:entries};},'${tool}');
      rememberVoterSession('${id}',{name:'Mark',voter:'${owner}',proof:'b'.repeat(64),organizer:true},'${tool}');
    })()`);
    await command('Page.navigate',{url:origin+'?'+(tool==='bring'?'bring':'vote')+'='+id});
    await until(()=>evaluate("document.querySelector('.unlock-form button[value=edit]:enabled')!==null"));
    const selector='.unlock-form .collapsible-segment';await settled(selector);
    await click('.unlock-form button[value=edit]');await until(()=>evaluate("document.querySelector('.item-composer input')!==null"));await settled(selector);
    await input('.item-composer input','One more');resize(await sample(selector,"document.querySelector('.item-add').click()"),true);
    resize(await sample(selector,"document.querySelector('.item-list-row:last-child .item-remove').click()"),false);
  }
  // The date planner uses the same content-height behaviour on small screens.
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});
  await command('Page.navigate',{url:origin+'?page=planner'});
  await until(()=>evaluate("document.querySelector('#create-dates')!==null"));await settled('#create-dates');
  resize(await sample('#create-dates',"document.querySelector('.calendar-cell[data-day] button').click()"),true);
  resize(await sample('#create-dates',"document.querySelector('.calendar-cell[data-day] button').click()"),false);
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await click('.calendar-cell[data-day] button');await pause(50);
  assert.equal(await evaluate("document.querySelector('#create-dates .collapsible-segment__body').getAnimations().length"),0,'reduced motion is respected');
  assert.deepEqual(errors,[]);
  console.log('PASS: smooth growth/shrink on mobile/desktop without closing, full close/open for confirmed reset, date selection and reduced motion.');
});
