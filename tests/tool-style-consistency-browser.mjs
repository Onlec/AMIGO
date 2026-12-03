import assert from 'node:assert/strict';
import {withBrowser,until,pause} from './fixtures/browser.mjs';
import {createPlannerBackend} from './fixtures/planner-backend.mjs';
import {createBringBackend} from './fixtures/bring-backend.mjs';

for(const tool of ['planner','group-vote','bring']){
  const backend=await(tool==='bring'?createBringBackend():createPlannerBackend(tool));
  process.env.VITE_SUPABASE_URL=backend.url;process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-public';
  try{await withBrowser(async({command,evaluate,origin,errors})=>{
    await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await command('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('amigo-locale','en-GB');localStorage.setItem('amigo-date-view','cards');"});
    const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    async function layouts(check){
      for(const width of [320,390,720,900,1440,1920])for(const locale of ['nl-BE','en-GB'])for(const theme of ['light','dark']){
        await command('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<600});
        await evaluate(`(async()=>{const {setLocale}=await import('/src/i18n/index.js');const {setTheme}=await import('/src/utils/theme.js');setLocale('${locale}');setTheme('${theme}');await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);})()`);
        await pause(30);
        assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`${tool}/${width}/${locale}/${theme}: page overflow`);
        await check({width,locale,theme});
      }
    }
    await command('Page.navigate',{url:origin+'?page='+tool});await until(()=>evaluate("document.querySelector('#create-title')!==null"));
    // Error/help rows must align as well as a completed form.
    await click('.create-actions button[type=submit]');
    await layouts(async({width,locale})=>{
      assert.equal(await evaluate("document.querySelector('.create-actions button[type=submit]').textContent"),locale==='nl-BE'?'Aanmaken':'Create');
      if(width>=720)assert.equal(await evaluate("(()=>{const box=selector=>document.querySelector(selector).getBoundingClientRect();const close=(a,b)=>Math.abs(a-b)<1;const a=box('.create-planner-settings'),b=box('.create-planner-organizer');return close(a.bottom,b.bottom)&&close(box('#create-title').top,box('#create-name').top)&&close(box('#create-description').top,box('#create-password').top);})()"),true,'Paired fields align even with validation/help text');
    });
    await input('#create-title','Samen aan tafel');await input('#create-description','Een avond met vrienden.');await input('#create-name','Mark');await input('#create-password','secret');
    await layouts(async({width})=>{
      if(width>=720&&tool!=='bring')assert.equal(await evaluate("(()=>{const anonymous=document.querySelector('.create-planner-settings .anonymous-choice input').getBoundingClientRect();const participation=document.querySelector('.create-planner-organizer .participation-choice input').getBoundingClientRect();return Math.abs(anonymous.top-participation.top)<1;})()"),true,'Anonymity and participation checkboxes share a row');
    });
    if(tool==='planner')for(const index of [0,1])await evaluate(`document.querySelectorAll('.calendar-cell[data-day] button')[${index}].click()`);
    else for(const label of ['Pizza','Dessert']){await input('.item-composer input',label);await click('.item-add');}
    await click('.create-actions button[type=submit]');await until(()=>evaluate("document.querySelector('.share-link-segment')!==null"));
    const id=[...backend.state.polls.keys()].at(-1),param=tool==='planner'?'poll':tool==='bring'?'bring':'vote';
    await command('Page.navigate',{url:origin+'?'+param+'='+id});await until(()=>evaluate("document.querySelector('.voter-availability[data-open=true]')!==null"));
    await layouts(async()=>{
      if(tool==='bring'){
        assert.equal(await evaluate("[...document.querySelectorAll('.bring-claim-actions button[type=submit]')].every(button=>{const box=button.getBoundingClientRect();return Math.abs(box.width-128)<1&&Math.abs(box.height-48)<1;})"),true,'Bring buttons use the same fixed dimensions');
        assert.equal(await evaluate("getComputedStyle(document.querySelector('.bring-card')).padding"),'12px');
      }else{
        assert.equal(await evaluate("[...document.querySelectorAll('.voter-ballot .date-cards > li')].every(card=>{const title=card.querySelector('.choice-card__content')||card.querySelector(':scope > strong');const action=card.querySelector('.segmented-control--status');const a=action.getBoundingClientRect(),t=title.getBoundingClientRect(),container=card.parentElement.closest('.date-choices__cards,.choice-cards').getBoundingClientRect();return container.width>360||(a.top>=t.bottom+parseFloat(getComputedStyle(card).rowGap)-.5&&Math.abs(a.left-t.left)<1);})"),true,'Narrow date and option cards put answers below the heading on the same left edge');
      }
    });
    await click('.unlock-form button[value=edit]');await until(()=>evaluate("document.querySelector('#edit-title')!==null"));
    await layouts(async()=>{
      assert.equal(await evaluate("(()=>{const title=document.querySelector('#edit-title').getBoundingClientRect(),description=document.querySelector('#edit-description').getBoundingClientRect(),caption=document.querySelector('#edit-title').closest('label').querySelector('.field-caption').getBoundingClientRect();const other=document.querySelector('.organizer-panel .choice-voting-mode select,.organizer-panel .item-composer input,.organizer-panel .calendar');return Math.abs(title.left-description.left)<1&&Math.abs(title.left-caption.left)<1&&caption.bottom<title.top&&(!other||Math.abs(title.left-other.getBoundingClientRect().left)<1);})()"),true,'Editor captions and controls use one consistent left edge');
    });
    assert.deepEqual(errors,[]);
    console.log('PASS: '+tool+' shared creation rows, compact labels, card layout/padding, button dimensions and editor alignment across both languages/themes and six widths.');
  });}finally{await backend.close();}
}
