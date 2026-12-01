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
    assert.equal(await evaluate("document.querySelectorAll('[data-tool-index][aria-expanded=true]').length"),0,'explanations stay closed until the list is used');
    await evaluate("document.querySelector('#nx').click()");await pause(800);
    assert.equal(await evaluate('scrollY'),0,'rotary browsing does not pull the page toward the list');
    assert.equal(await evaluate("document.querySelectorAll('[data-tool-index][aria-expanded=true]').length"),0);
    await evaluate("document.querySelector('#pv').click()");
    const result=await evaluate(`(async()=>{
      document.querySelector('[data-tool-index="0"]').click();
      await new Promise(resolve=>setTimeout(resolve,700));
      const tool=document.querySelector('[data-tool-index="13"]');
      tool.scrollIntoView({block:'center',behavior:'instant'});
      await new Promise(requestAnimationFrame);
      const url=location.href,before=scrollY,heights=[];
      tool.click();
      const detail=document.querySelector('#tool-details-groceries');
      const started=performance.now();
      while(performance.now()-started<800){await new Promise(requestAnimationFrame);heights.push(detail.getBoundingClientRect().height);}
      return {url,sameUrl:url===location.href,before,after:scrollY,heights,
        selected:document.querySelector('#selected-tool-name').textContent,
        expanded:document.querySelectorAll('[data-tool-index][aria-expanded=true]').length,
        collapsed:document.querySelector('#tool-details-planner').getBoundingClientRect().height,
        sticky:document.querySelector('.ctl').getBoundingClientRect().top,
        disabled:document.querySelector('#open').disabled,
        describedBy:document.querySelector('#open').getAttribute('aria-describedby'),
        overflow:document.documentElement.scrollWidth>innerWidth};
    })()`);
    assert.equal(result.sameUrl,true,'selection does not open a tool');
    assert.equal(result.selected,en['home.tools.groceries.name']);
    assert.equal(result.expanded,1,'only the selected explanation is expanded');
    assert.ok(result.collapsed<1,'previous explanation closes: '+JSON.stringify({height:result.collapsed,expanded:result.expanded,selected:result.selected}));
    assert.ok(new Set(result.heights).size>3,'explanation slides open through intermediate heights');
    assert.ok(result.after>result.before-150,'selection never jumps back to the rotary');
    assert.ok(Math.abs(result.sticky)<1,'mobile controls stick to viewport top while reading the list');
    assert.equal(result.disabled,true,'unimplemented tool cannot be opened');
    assert.equal(result.describedBy,'tool-details-groceries');
    assert.equal(result.overflow,false);
    await evaluate("document.querySelector('#nx').click()");
    await until(()=>evaluate("document.querySelector('[data-tool-index=\"14\"]').getAttribute('aria-expanded')==='true'"));
    await pause(750);
    assert.equal(await evaluate("document.querySelector('#selected-tool-name').textContent"),en['home.tools.rota.name']);
    assert.equal(await evaluate("(()=>{const row=document.querySelector('[data-tool-index=\"14\"]').getBoundingClientRect(),bar=document.querySelector('.ctl').getBoundingClientRect();return row.top>=bar.bottom-1&&row.bottom<=innerHeight+1;})()"),true,'Next reveals the selected row below sticky controls');
    await evaluate("scrollBy({top:40,behavior:'instant'})");await pause(100);
    assert.equal(await evaluate("document.querySelector('[data-tool-index][aria-pressed=true]').dataset.toolIndex"),'14','page scrolling never selects another tool');
    await viewport(width,200);
    await evaluate("scrollTo({top:document.querySelector('.home-principles').getBoundingClientRect().top+scrollY,behavior:'instant'})");
    await pause(100);
    assert.ok(await evaluate("document.querySelector('.ctl').getBoundingClientRect().bottom<=1"),'sticky controls stop at the end of the tool chooser');
    await viewport(width);await home();
    await evaluate("document.querySelector('[data-tool-index=\"1\"]').click();document.querySelector('#open').click()");
    await until(()=>evaluate("document.querySelector('.choice-fields')!==null"));
    assert.equal(await evaluate('location.search'),'?page=group-vote','Open uses the chosen tool even before rotary motion finishes');
  }
  await viewport(1440);await home();
  await evaluate("document.querySelector('[data-tool-index=\"1\"]').click()");
  assert.equal(await evaluate('location.search'),'');
  assert.equal(await evaluate("document.querySelector('#rd').textContent"),en['group.description']);
  assert.equal(await evaluate("document.querySelectorAll('[aria-expanded=true][data-tool-index]').length"),0,'desktop retains the visible rotary explanation');
  await evaluate("document.querySelector('#sv').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))");
  await until(()=>evaluate("document.querySelector('.choice-fields')!==null"));
  assert.deepEqual(errors,[]);
  console.log('PASS: list selection expands one mobile explanation without navigation, sticky controls stay within chooser, Next reveals selection, explicit Open works immediately on mobile/tablet/desktop.');
});
