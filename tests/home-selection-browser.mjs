import assert from 'node:assert/strict';
import {withBrowser, until, pause} from './fixtures/browser.mjs';
import en from '../src/i18n/en-GB.js';

process.env.VITE_SUPABASE_URL = '';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = '';
await withBrowser(async ({command, evaluate, origin, errors}) => {
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  const viewport=(width,height=700)=>command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});
  const home=async()=>{
    await command('Page.navigate',{url:origin});
    await until(()=>evaluate("document.querySelectorAll('[data-tool-index]').length===15"));
    await evaluate('document.fonts.ready');
  };
  for(const width of [390,768]){
    await viewport(width);await home();
    assert.equal(await evaluate("document.querySelectorAll('#grid [data-tool-index]').length"),15);
    assert.equal(await evaluate("document.querySelectorAll('.home-tool-details, .frame #rd').length"),0);
    await evaluate("document.querySelector('#nx').click()");await pause(800);
    assert.equal(await evaluate('scrollY'),0,'rotary browsing does not pull the page toward the list');
    await evaluate("document.querySelector('#pv').click()");
    const result=await evaluate(`(async()=>{
      const tool=document.querySelector('[data-tool-index="13"]');
      tool.scrollIntoView({block:'center',behavior:'instant'});
      await new Promise(requestAnimationFrame);
      const url=location.href,before=scrollY;
      tool.focus({preventScroll:true});tool.click();
      await new Promise(requestAnimationFrame);
      return {sameUrl:url===location.href,before,after:scrollY,
        selected:document.querySelector('#selected-tool-name').textContent,
        description:document.querySelector('#rd').textContent,
        remaining:[...document.querySelectorAll('#grid [data-tool-index]')].map(button=>+button.dataset.toolIndex),
        count:document.querySelectorAll('[data-tool-index]').length,
        dockTop:document.querySelector('.home-selection-dock').getBoundingClientRect().top,
        chosenTop:document.querySelector('.home-chosen').getBoundingClientRect().top,
        controlsBottom:document.querySelector('.ctl').getBoundingClientRect().bottom,
        chosenBottom:document.querySelector('.home-chosen').getBoundingClientRect().bottom,
        staysInList:tool.closest('#grid')!==null,
        marked:tool.getAttribute('aria-pressed')==='true'&&getComputedStyle(tool).boxShadow!=='none',
        focused:document.activeElement===tool,
        disabled:document.querySelector('#open').disabled,
        overflow:document.documentElement.scrollWidth>innerWidth};
    })()`);
    assert.equal(result.sameUrl,true,'selection does not open a tool');
    assert.equal(result.selected,en['home.tools.groceries.name']);
    assert.equal(result.description,en['home.tools.groceries.description']);
    assert.equal(result.count,15,'all tools stay in the list');
    assert.deepEqual(result.remaining,Array.from({length:15},(_,index)=>index),'complete list retains its order');
    assert.ok(result.after>result.before-150,'selection never jumps back to the rotary');
    assert.ok(Math.abs(result.dockTop)<1,'controls and selection stick together at viewport top');
    assert.ok(Math.abs(result.chosenTop-result.controlsBottom)<1&&result.chosenBottom<700,'description stays directly under the controls');
    assert.equal(result.staysInList,true);
    assert.equal(result.marked,true,'selected row is visibly marked in the list');
    assert.equal(result.focused,true,'selection preserves focus');
    assert.equal(result.disabled,true);
    assert.equal(result.overflow,false);
    await evaluate("document.querySelector('#nx').click()");
    await until(()=>evaluate("document.querySelector('#grid [aria-pressed=true]').dataset.toolIndex==='14'"));
    assert.equal(await evaluate("document.querySelector('#rd').textContent"),en['home.tools.rota.description']);
    await evaluate("scrollBy({top:40,behavior:'instant'})");await pause(100);
    assert.equal(await evaluate("document.querySelector('#grid [aria-pressed=true]').dataset.toolIndex"),'14','page scrolling never selects another tool');
    await viewport(width,200);
    await evaluate("scrollTo({top:document.querySelector('.home-principles').getBoundingClientRect().top+scrollY,behavior:'instant'})");await pause(100);
    assert.ok(await evaluate("document.querySelector('.home-selection-dock').getBoundingClientRect().bottom<=1"),'entire sticky selection stops at the end of the chooser');
    await viewport(width);await home();
    await evaluate("document.querySelector('[data-tool-index=\"1\"]').click();document.querySelector('#open').click()");
    await until(()=>evaluate("document.querySelector('.choice-fields')!==null"));
    assert.equal(await evaluate('location.search'),'?page=group-vote');
  }
  await viewport(1440);await home();
  await evaluate("document.querySelector('.home-directory__body').scrollTop=70;document.querySelector('[data-tool-index=\"1\"]').click()");
  assert.equal(await evaluate('location.search'),'');
  assert.equal(await evaluate("document.querySelector('#rd').textContent"),en['group.description']);
  assert.equal(await evaluate("(()=>{const chosen=document.querySelector('.home-chosen').getBoundingClientRect(),frame=document.querySelector('.frame').getBoundingClientRect();return chosen.left>=frame.right&&Math.abs(chosen.top-frame.top)<1;})()"),true,'desktop selection sits above the right-hand list');
  assert.equal(await evaluate("document.querySelectorAll('#rd').length"),1);
  await evaluate("document.querySelector('#sv').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))");
  await until(()=>evaluate("document.querySelector('.choice-fields')!==null"));
  for(const width of [390,768,1440]){
    await viewport(width);await home();
    await evaluate("document.querySelector('[data-tool-index=\"0\"]').click()");
    assert.equal(await evaluate('location.search'),'','first click on the default selected tool only confirms selection');
    await evaluate("document.querySelector('[data-tool-index=\"1\"]').click();document.querySelector('[data-tool-index=\"0\"]').click()");
    assert.equal(await evaluate('location.search'),'','returning to another tool requires a new selection click');
    await evaluate("document.querySelector('#nx').click();document.querySelector('#pv').click();document.querySelector('[data-tool-index=\"0\"]').click()");
    assert.equal(await evaluate('location.search'),'','rotary navigation resets the list shortcut');
    await pause(750);
    await evaluate("document.querySelector('[data-tool-index=\"0\"]').click()");
    await until(()=>evaluate("location.search==='?page=planner'&&document.querySelector('.calendar')!==null"));
    await home();
    const point=await evaluate("(async()=>{const row=document.querySelector('[data-tool-index=\"1\"]');row.scrollIntoView({block:'center',behavior:'instant'});await new Promise(requestAnimationFrame);const bounds=row.getBoundingClientRect();return {x:bounds.left+bounds.width/2,y:bounds.top+bounds.height/2};})()");
    for(const clickCount of [1,2]){
      await command('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount,...point});
      await command('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount,...point});
    }
    await until(()=>evaluate("location.search==='?page=group-vote'&&document.querySelector('.choice-fields')!==null"));
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: fixed summary and sticky group, stable 15-tool list, explicit Open, first-click selection, delayed second-click opening and native double-click on mobile/tablet/desktop.');
});
