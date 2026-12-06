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
  const enter=async selector=>{await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});};
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const clickText=(selector,text)=>evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(el=>el.textContent===${JSON.stringify(text)}).click()`);
  const homeEdges=new Map();
  await navigate('');await until(()=>evaluate("document.querySelectorAll('[data-tool-index]').length===15"));
  assert.equal(await evaluate("document.querySelectorAll('#grid [data-tool-index]').length"),15);
  assert.equal(await evaluate("document.querySelectorAll('#grid h3, .home-tool-group').length"),0);
  assert.equal(await evaluate("document.querySelector('#alle-tools').tagName"),'NAV');
  assert.equal(await evaluate("document.querySelector('.home-directory summary')"),null);
  assert.equal(await evaluate("document.querySelectorAll('#grid a').length"),0,'tool selection never navigates directly');
  assert.equal(await evaluate("document.querySelector('#selected-tool-name').textContent"),'Date planner');
  assert.equal(await evaluate("document.querySelectorAll('.home-principles__grid > div').length"),3);
  assert.equal(await evaluate("document.querySelector('.home-categories')"),null);
  assert.equal(await evaluate("document.querySelectorAll('.home-tool-option__keywords').length"),15);
  assert.equal(await evaluate("document.querySelectorAll('.home-tool-option__status, .home-directory__note').length"),0);
  for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark'])for(const width of [320,390,599,600,719,720,768,859,860,861,899,900,1120,1440]){
    await evaluate(`(()=>{const select=document.querySelector('.language-select');select.value='${locale}';select.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='${theme}';})()`);
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});await pause(50);
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`home/${locale}/${theme}/${width}`);
    assert.equal(await evaluate("(()=>{const row=document.querySelector('#grid [aria-pressed=true]'),style=getComputedStyle(row);return style.backgroundColor!==getComputedStyle(document.querySelector('.home-index-panel > .bar')).backgroundColor&&style.boxShadow!=='none'&&getComputedStyle(row.querySelector('.home-tool-option__name')).fontWeight==='700';})()"),true,`list selection uses a subtle surface, accent and bold name/${locale}/${theme}/${width}`);
    assert.equal(await evaluate("(()=>{const height=document.querySelector('#grid .home-tool-entry').getBoundingClientRect().height;return [...document.querySelectorAll('.ctl button')].every(button=>Math.abs(button.getBoundingClientRect().height-height)<0.1);})()"),true,`control buttons match complete list row height/${locale}/${theme}/${width}`);
    if(width>=900)assert.equal(await evaluate("(()=>{const list=document.querySelector('.home-directory__body');return getComputedStyle(list).scrollbarWidth==='none'&&list.scrollHeight>list.clientHeight;})()"),true,'desktop directory remains scrollable without a visible scrollbar');
    if(width>=900){
      const edges=await evaluate(`(async()=>{
        const list=document.querySelector('.home-directory__body'),results=[];
        for(const top of [0,100000]){
          list.scrollTop=top;await new Promise(requestAnimationFrame);
          const bounds=list.getBoundingClientRect();
          const rows=[...list.querySelectorAll('.home-tool-entry')].map(row=>row.getBoundingClientRect()).filter(row=>row.bottom>bounds.top+1&&row.top<bounds.bottom-1);
          results.push({top:rows[0].top-bounds.top,bottom:rows.at(-1).bottom-bounds.bottom});
        }
        list.scrollTop=0;
        return {results,snap:getComputedStyle(list).scrollSnapType};
      })()`);
      assert.equal(edges.snap,'none','manual scrolling is not snapped to rows');
      for(const edge of edges.results)assert.ok(Math.abs(edge.top)<1&&Math.abs(edge.bottom)<1,`whole rows at both scroll endpoints/${locale}/${theme}/${width}: ${JSON.stringify(edge)}`);
    }
    assert.equal(await evaluate(`(()=>{
      const segment=document.querySelector('.home-tool-index'),preview=segment.querySelector('.home-tool-preview').getBoundingClientRect(),directory=segment.querySelector('.home-directory').getBoundingClientRect();
      const frame=segment.querySelector('.frame').getBoundingClientRect();
      const start=segment.querySelector('#open').getBoundingClientRect(),description=segment.querySelector('#rd').getBoundingClientRect();
      const svg=segment.querySelector('#sv').getBoundingClientRect();
      const panel=segment.querySelector('.home-index-panel').getBoundingClientRect(),bar=segment.querySelector('.home-index-panel > .bar').getBoundingClientRect();
      const controls=segment.querySelector('.ctl').getBoundingClientRect();
      const chosen=segment.querySelector('.home-chosen').getBoundingClientRect();
      const directoryLayout=innerWidth>=900 ? directory.left>=frame.right && Math.abs(chosen.top-frame.top)<1 && Math.abs(directory.top-chosen.bottom)<1 && Math.abs(directory.bottom-controls.bottom)<1 : directory.top>=chosen.bottom && Math.abs(directory.left-frame.left)<1 && Math.abs(directory.right-frame.right)<1;
      const uniformBorders=getComputedStyle(segment.querySelector('.home-index-panel')).borderLeftWidth==='1px'&&getComputedStyle(segment.querySelector('.ctl')).borderTopWidth==='1px'&&getComputedStyle(segment.querySelector('.ctl button + button')).borderLeftWidth==='1px';
      const previous=segment.querySelector('#pv').getBoundingClientRect(),next=segment.querySelector('#nx').getBoundingClientRect();
      const ordered=description.top>=chosen.top&&description.bottom<=chosen.bottom&&Math.abs(previous.right-start.left)<1&&Math.abs(start.right-next.left)<1&&Math.abs(start.top-next.top)<1;
      return uniformBorders && ordered && directoryLayout && Math.abs(bar.left-panel.left-1)<1 && Math.abs(bar.right-panel.right+1)<1 && svg.width<=504.5 && Math.abs(svg.left+svg.width/2-frame.left-frame.width/2)<1;
    })()`),true,`rotary and direct tool directory stay aligned/${locale}/${theme}/${width}`);
    const edges=await evaluate(`(()=>{
      const content=document.querySelector('.home-page .hero').getBoundingClientRect();
      const logo=document.querySelector('.logo').getBoundingClientRect();
      const footer=document.querySelector('.footer-statistic__prefix').getBoundingClientRect();
      const nav=document.querySelector('.top nav').getBoundingClientRect();
      const frame=document.querySelector('.frame'),controls=document.querySelector('.home-selection-dock > .ctl');
      const emptyFrame=controls.getBoundingClientRect().top-frame.getBoundingClientRect().bottom;
      return {left:content.left,right:content.right,emptyFrame,aligned:Math.abs(logo.left-content.left)<1&&Math.abs(footer.left-content.left)<1&&Math.abs(nav.right-content.right)<1};
    })()`);
    assert.equal(edges.aligned,true,`home rails/${locale}/${theme}/${width}`);homeEdges.set(locale+theme+width,edges);
    assert.ok(Math.abs(edges.emptyFrame)<1,`rotary frame ends immediately below its controls/${locale}/${theme}/${width}: ${edges.emptyFrame}`);
    assert.equal(await evaluate("document.querySelector('.home-directory__body').getBoundingClientRect().height>0"),true,`tool list is always visible/${locale}/${theme}/${width}`);
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`tool directory/${locale}/${theme}/${width}`);
    assert.equal(await evaluate("getComputedStyle(document.querySelector('#grid')).gridTemplateColumns.split(' ').length"),width>=600&&width<900?2:1);
    if(width<900)assert.equal(await evaluate("(()=>{const first=document.querySelector('#grid [data-tool-index]'),name=first.querySelector('.home-tool-option__name').getBoundingClientRect(),keywords=first.querySelector('.home-tool-option__keywords').getBoundingClientRect();return Math.abs(name.left-keywords.left)<1&&keywords.top>=name.bottom;})()"),true,'stacked directory keeps keywords directly below the name');
  }
  await evaluate("(()=>{const select=document.querySelector('.language-select');select.value='en-GB';select.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='light';document.querySelector('#sv').focus();})()");
  await screenshot('home-desktop');
  if(process.argv.includes('--screenshots')){
    await command('Emulation.setDeviceMetricsOverride',{width:861,height:1000,deviceScaleFactor:1,mobile:false});
    await screenshot('home-breakpoint');
  }
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});await screenshot('home-mobile');
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  const cardLayoutErrors=await evaluate(`(async()=>{
    await document.fonts.ready;
    const errors=[],svg=document.querySelector('#sv');
    for(const locale of ['en-GB','nl-BE']){
      const select=document.querySelector('.language-select');select.value=locale;select.dispatchEvent(new Event('change',{bubbles:true}));
      svg.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true,cancelable:true}));
      await new Promise(requestAnimationFrame);
      const controlsTop=document.querySelector('.ctl').getBoundingClientRect().top;
      for(let index=0;index<15;index++){
        const card=svg.querySelector(':scope > g[aria-selected="true"]');
        const title=card.querySelector('.rotary-card-title'),keywords=card.querySelector('.rotary-card-keywords');
        const a=title.getBBox(),b=keywords.getBBox();
        if(title.querySelectorAll('tspan').length>2||keywords.querySelectorAll('tspan').length>2)errors.push(locale+'/'+index+': too many lines');
        if(a.x<11||b.x<11||a.x+a.width>149||b.x+b.width>149||b.y+b.height>95)errors.push(locale+'/'+index+': text outside print area');
        if(a.y+a.height+6>b.y)errors.push(locale+'/'+index+': title/keywords overlap');
        if(card.querySelector('[textLength]'))errors.push(locale+'/'+index+': compressed text');
        if(!card.querySelector('.rotary-card-rule'))errors.push(locale+'/'+index+': missing vertical rule');
        if(Math.abs(document.querySelector('.ctl').getBoundingClientRect().top-controlsTop)>1)errors.push(locale+'/'+index+': description moves the controls');
        if(document.querySelector('#open').hidden)errors.push(locale+'/'+index+': start button disappears');
        svg.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
        await new Promise(requestAnimationFrame);
      }
    }
    const select=document.querySelector('.language-select');select.value='en-GB';select.dispatchEvent(new Event('change',{bubbles:true}));
    return errors;
  })()`);
  assert.deepEqual(cardLayoutErrors,[],'all card faces wrap naturally within the print area in EN/NL');
  await evaluate("document.querySelector('#alle-tools').scrollIntoView({block:'nearest',behavior:'instant'})");
  assert.equal(await evaluate("document.querySelector('.home-directory__body').getBoundingClientRect().height>0"),true);
  await screenshot('home-tools-desktop');
  const manualListScroll=await evaluate("(()=>{const list=document.querySelector('.home-directory__body');list.scrollTop=150;return list.scrollTop;})()");
  for(let i=2;i<15;i++){
    await click(`[data-tool-index="${i}"]`);
    await until(()=>evaluate(`document.querySelector('[data-tool-index="${i}"]').getAttribute('aria-pressed')==='true'`));
    assert.equal(await evaluate("document.querySelectorAll('[data-tool-index][aria-pressed=true]').length"),1);
    assert.equal(await evaluate("document.querySelector('#selected-tool-name').textContent"),await evaluate(`document.querySelector('[data-tool-index="${i}"] .home-tool-option__name').textContent`));
    assert.equal(await evaluate("document.querySelector('#open').disabled"),![2,4].includes(i));
    assert.equal(await evaluate("document.querySelector('.home-chosen').hasAttribute('href')"),[2,4].includes(i),'Selected preview only links to available tools');
    assert.equal(await evaluate("document.querySelector('#rn').textContent"),`${String(i+1).padStart(2,'0')} / 15`);
    assert.equal(await evaluate("document.querySelector('.home-directory__body').scrollTop"),manualListScroll,'selection preserves the manual scroll position');
    assert.equal(await evaluate("document.querySelector('#open').hidden"),false,'planned tool reserves the same space with an inactive start button');
  }
  const homepageUrl=await evaluate('location.href');
  await click('.home-chosen');
  assert.equal(await evaluate('location.href'),homepageUrl,'An unavailable selected preview does not navigate');
  await evaluate("document.querySelector('#sv').focus()");
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter'});
  assert.equal(await evaluate('location.href'),homepageUrl,'planned tools never navigate to a fake route');
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Home'});await until(()=>evaluate("document.querySelector('#selected-tool-name').textContent==='Date planner'"));
  const railCounts=await evaluate(`(async()=>{
    const svg=document.querySelector('#sv'),counts=[];
    for(const direction of [-1,1])for(let step=0;step<60;step++){
      svg.dispatchEvent(new WheelEvent('wheel',{deltaY:direction*120,cancelable:true,bubbles:true}));
      await new Promise(requestAnimationFrame);
      counts.push(svg.querySelectorAll(':scope > line.ln').length);
    }
    return counts;
  })()`);
  assert.ok(railCounts.every(count=>count>=6),'both side rails retain their moving marks over repeated forward and backward rotations: '+railCounts.join(','));
  assert.equal(await evaluate("document.querySelector('.home-directory__body').scrollTop"),manualListScroll,'wrapping from 01 to 15 and back never scrolls the tool list');
  await click('#pv');await until(()=>evaluate("document.querySelector('#selected-tool-name').textContent==='Rota'"));
  const activeListRowVisible=()=>evaluate("(()=>{const panel=document.querySelector('.home-chosen').getBoundingClientRect(),name=document.querySelector('#selected-tool-name').getBoundingClientRect();return name.top>=panel.top-1&&name.bottom<=panel.bottom+1;})()");
  assert.equal(await activeListRowVisible(),true,'Previous reveals the selected tool at the end of the list');
  await click('#nx');await until(()=>evaluate("document.querySelector('#selected-tool-name').textContent==='Date planner'"));
  assert.equal(await activeListRowVisible(),true,'Next reveals the selected tool at the start of the list');
  const buttonListScroll=await evaluate("document.querySelector('.home-directory__body').scrollTop");
  await evaluate("document.querySelector('#sv').dispatchEvent(new WheelEvent('wheel',{deltaY:-120,cancelable:true,bubbles:true}))");
  await until(()=>evaluate("document.querySelector('#selected-tool-name').textContent==='Rota'"));
  assert.equal(await evaluate("document.querySelector('.home-directory__body').scrollTop"),buttonListScroll,'wheel scrolling after a button click still leaves the list stationary');
  await evaluate("document.querySelector('#sv').dispatchEvent(new WheelEvent('wheel',{deltaY:120,cancelable:true,bubbles:true}))");
  await until(()=>evaluate("document.querySelector('#selected-tool-name').textContent==='Date planner'"));
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight'});await until(()=>evaluate("document.querySelector('#selected-tool-name').textContent==='Group vote'"));
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Home'});await until(()=>evaluate("document.querySelector('#selected-tool-name').textContent==='Date planner'"));
  await click('#nx');await until(()=>evaluate("document.querySelector('#selected-tool-name').textContent==='Group vote'"));
  await evaluate("localStorage.setItem('amigo-planner-live-v1:create-draft',JSON.stringify({title:'Keep my planner',selectedDates:{}}))");
  assert.equal(await evaluate("document.querySelector('.home-chosen').getAttribute('href')"),'?page=group-vote');
  await click('.home-chosen #rd');await until(()=>evaluate("document.querySelector('.choice-fields')!==null"));
  assert.equal(await evaluate("document.querySelectorAll('.item-list-row').length"),0);
  assert.equal(await evaluate("document.querySelectorAll('.item-composer input').length"),1);
  for(const width of [320,390,719,720,768,899,900,1440]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});await pause(50);
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`create/${width}`);
    const choices=await evaluate(`(()=>{
      const list=document.querySelector('.choice-fields');
      const composer=list.querySelector('.item-builder__composer').getBoundingClientRect();
      const added=list.querySelector('.item-builder__list').getBoundingClientRect();
      const segment=document.querySelector('#choice-options');
      const content=segment.querySelector('.collapsible-segment__content')||segment;
      const right=content.getBoundingClientRect().right-parseFloat(getComputedStyle(content).paddingRight)-(content===segment?parseFloat(getComputedStyle(segment).borderRightWidth):0);
      const first=document.querySelector('.create-planner-settings .planner-fields').getBoundingClientRect();
      const last=document.querySelector('.create-planner-organizer .planner-fields').getBoundingClientRect();
      return {full:Math.abs(list.getBoundingClientRect().right-right)<1,
        aligned:Math.abs(composer.left-first.left)<1&&Math.abs(added.right-last.right)<1,
        arranged:innerWidth>=720?added.left>composer.right+23&&Math.abs(added.top-composer.top)<1:added.top>=composer.bottom+23};
    })()`);
    assert.equal(choices.full,true,`choice fields fill the segment/${width}`);
    assert.equal(choices.arranged&&choices.aligned,true,`composer and list align and stack on mobile/${width}`);
  }
  if(process.argv.includes('--screenshots')){
    await screenshot('group-vote-create-desktop');
    await command('Emulation.setDeviceMetricsOverride',{width:899,height:900,deviceScaleFactor:1,mobile:false});
    await screenshot('group-vote-create-tablet');
    await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  }
  await click('button[type=submit]');assert.equal(await evaluate('document.activeElement.id'),'create-title');
  await input('#create-title','Where shall we eat?');await input('#create-name','Mark');await input('#create-password','organizer');
  await evaluate("window.entryInput=document.querySelector('.item-composer input');entryInput.focus()");
  await input('.item-composer input','  ');
  assert.equal(await evaluate("document.querySelector('.item-add').disabled"),true,'blank choices cannot be added');
  await input('.item-composer input','Restaurant A');
  assert.equal(await evaluate("document.querySelectorAll('.item-list-row').length"),0,'typing alone does not submit a choice');
  await click('.item-add');
  assert.equal(await evaluate("document.activeElement===entryInput&&entryInput.value===''"),true,'adding clears the same input and restores focus');
  const rowBefore=await evaluate("(()=>{const row=document.querySelector('.item-list-row'),actions=row.querySelector('.item-list-actions').getBoundingClientRect();return {height:row.getBoundingClientRect().height,right:actions.right,top:actions.top};})()");
  await click('.item-list-row:first-child .item-edit');
  assert.equal(await evaluate("document.querySelector('.item-list-number').textContent"),'01','editing preserves the list number');
  assert.equal(await evaluate("document.querySelector('.item-edit-fields .field-caption')"),null,'editing does not add a visible field heading');
  const rowEditing=await evaluate("(()=>{const row=document.querySelector('.item-list-row'),actions=row.querySelector('.item-list-actions').getBoundingClientRect();return {height:row.getBoundingClientRect().height,right:actions.right,top:actions.top};})()");
  assert.ok(Object.keys(rowBefore).every(key=>Math.abs(rowBefore[key]-rowEditing[key])<1),'inline editing keeps the row and action buttons in place');
  await click('.item-note');
  await input('.item-list-edit textarea','A terrace with room for everyone');await click('.item-edit-save');
  assert.equal(await evaluate("document.querySelector('.item-list-content .description').textContent"),'A terrace with room for everyone');
  await click('.item-list-row:first-child .item-edit');await click('.item-note');assert.equal(await evaluate("document.querySelector('.item-list-edit textarea').value"),'A terrace with room for everyone');await click('.item-edit-cancel');
  await click('.item-list-row:first-child .item-edit');
  await input('.item-edit-fields input','Do not save this');
  await enter('.item-edit-cancel');
  assert.equal(await evaluate("document.querySelector('.item-list-label').textContent"),'Restaurant A','Enter on Cancel must cancel the row edit');
  await until(()=>evaluate("document.activeElement===document.querySelector('.item-list-row:first-child .item-edit')"));
  const beforeSingle=backend.state.requests.length;await click('.create-actions button[type=submit]');
  assert.equal(backend.state.requests.length,beforeSingle,'spare row never counts as a second choice');
  assert.equal(await evaluate("document.activeElement===document.querySelector('.item-composer input')"),true,'minimum-choice validation points at the entry input');
  await input('.item-composer input','Restaurant B');
  await evaluate("document.querySelector('.item-composer input').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true}))");
  assert.equal(await evaluate("document.querySelectorAll('.item-list-row').length"),1,'IME confirmation does not accidentally add a choice');
  await click('.create-actions button[type=submit]');
  assert.equal(await evaluate("document.querySelector('.item-builder__error').textContent"),en['items.finishEntry'],'unfinished input is not silently discarded');
  await enter('.item-composer input');
  assert.equal(await evaluate("document.querySelectorAll('.item-list-row').length"),2,'Enter adds a choice without creating the poll');
  await pause(300);await command('Page.reload');await until(()=>evaluate("document.querySelector('.resume-draft')!==null"));
  await click('.resume-draft');await until(()=>evaluate("document.querySelector('#create-title')?.value==='Where shall we eat?'"));
  assert.equal(await evaluate("document.querySelector('#create-password').value"),'');
  assert.equal(await evaluate("localStorage.getItem('amigo-group-vote-v1:create-draft').includes('organizer\"')"),false);
  await input('#create-password','organizer');backend.state.holdKind='createPoll';await click('button[type=submit]');
  await until(()=>backend.state.requests.length>0);assert.equal(await evaluate("new URLSearchParams(location.search).has('vote')"),false);
  backend.release();await until(()=>evaluate("new URLSearchParams(location.search).get('screen')==='share'"));
  const id=await evaluate("new URLSearchParams(location.search).get('vote')");
  const poll=backend.state.polls.get(id),[a,b]=Object.keys(poll.options),owner=poll.organizerVoter;
  assert.equal(Object.keys(poll.options).length,2,'only named choices reach the database');
  assert.equal(await evaluate("localStorage.getItem('amigo-group-vote-v1:create-draft')"),null);
  assert.ok((await evaluate("localStorage.getItem('amigo-planner-live-v1:create-draft')")).includes('Keep my planner'));
  await click('.edit-actions a');await until(()=>evaluate("document.querySelector('.choice-cards button')?.disabled===false"));
  assert.equal(await evaluate("document.querySelector('.calendar')!==null"),false);
  const savedLabel=poll.options[a].label;
  poll.options[a].label='A restaurant with a very long name and a detailed explanation that should remain readable without making the whole table wider';
  await evaluate("window.dispatchEvent(new Event('online'))");
  await until(()=>evaluate("document.querySelector('.choice-column-heading')?.textContent.length>100"));
  for(const width of [390,1440]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
    const heading=await evaluate("(()=>{const h=document.querySelector('.choice-column-heading');return {clipped:h.scrollWidth>h.clientWidth,width:h.getBoundingClientRect().width,title:h.title,text:h.textContent,ellipsis:getComputedStyle(h).textOverflow};})()");
    assert.equal(heading.clipped,true,'long choice headers are visually truncated');
    assert.equal(heading.ellipsis,'ellipsis');assert.ok(heading.width<180);
    assert.equal(heading.title,heading.text,'hover retains the complete answer');
    await evaluate("document.querySelector('.choice-column-heading').focus()");
    assert.equal(await evaluate("getComputedStyle(document.activeElement).whiteSpace"),'normal','keyboard focus reveals the complete text');
    await evaluate("document.activeElement.blur()");
  }
  poll.options[a].label=savedLabel;await evaluate("window.dispatchEvent(new Event('online'))");
  await until(()=>evaluate("document.querySelector('.choice-column-heading')?.textContent==='Restaurant A'"));
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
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
  await input('.organizer-panel .item-composer input','Temporary choice');await click('.organizer-panel .item-add');
  assert.equal(await evaluate("document.querySelectorAll('.organizer-panel .item-list-row').length"),3,'the composer also works while editing');
  await click('.organizer-panel .item-list-row:nth-child(3) .item-remove');
  assert.equal(await evaluate("document.querySelectorAll('.organizer-panel .item-composer input').length"),1,'removal preserves the fixed input');
  const editFields=await evaluate(`(()=>{
    const title=document.querySelector('#edit-title'),description=document.querySelector('#edit-description');
    return {titleTop:title.getBoundingClientRect().top,descriptionTop:description.getBoundingClientRect().top,
      titleLeft:title.getBoundingClientRect().left,descriptionLeft:description.getBoundingClientRect().left,
      titleRight:title.getBoundingClientRect().right,descriptionRight:description.getBoundingClientRect().right,
      titleHeight:title.getBoundingClientRect().height};
  })()`);
  assert.ok(editFields.descriptionTop>editFields.titleTop+editFields.titleHeight,'Title and description follow one reading order');
  assert.ok(Math.abs(editFields.titleLeft-editFields.descriptionLeft)<1&&Math.abs(editFields.titleRight-editFields.descriptionRight)<1,'Title and description share their input rails');
  assert.equal(editFields.titleHeight,48,'The title input keeps its normal height');
  assert.equal(await evaluate("document.querySelector('.voter-availability').dataset.open"),'false');
  await click('.organizer-panel .item-list-row:first-child .item-edit');
  await click('.organizer-panel .item-note');
  assert.equal(await evaluate("document.querySelector('.organizer-panel .item-list-edit textarea').value"),'A terrace with room for everyone','existing descriptions remain editable');
  await input('.organizer-panel .item-edit-fields input','Restaurant C');
  const beforeUnfinished=backend.state.requests.length;await click('.organizer-panel button[type=submit]');
  assert.equal(backend.state.requests.length,beforeUnfinished,'the main save cannot silently discard an open row edit');
  assert.equal(await evaluate("document.querySelector('.item-list-edit .item-builder__error').textContent"),en['items.finishEdit']);
  await click('.organizer-panel .item-edit-save');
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
  assert.equal(await evaluate("document.querySelector('.item-composer input').disabled"),true);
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
  assert.deepEqual(errors,[]);console.log('PASS: 15-tool rotary/direct selection, planned tools blocked, keyboard/wraparound, isolated drafts/caches, confirmed group creation, votes/revisions, share fallback, destructive edit recovery, final choice/reopen, logout, neutral login, partial responses, 72 layouts and offline blocking.');
});}finally{await backend.close();}
