import assert from 'node:assert/strict';
import {withBrowser,until} from './fixtures/browser.mjs';
process.env.VITE_SUPABASE_URL='';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='';
await withBrowser(async({command,evaluate,origin,errors})=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  const navigate=path=>command('Page.navigate',{url:origin+path});
  const input=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const check=async(field,help,segment)=>{
    await until(()=>evaluate(`(()=>{const root=document.querySelector('${segment}'),body=root.querySelector('.collapsible-segment__body'),content=root.querySelector('.collapsible-segment__content');return [...document.querySelectorAll('.collapsible-segment__body')].every(node=>!node.getAnimations().some(animation=>['running','pending'].includes(animation.playState)))&&(!body||Math.abs(body.getBoundingClientRect().height-content.getBoundingClientRect().height)<.5);})()`));
    const result=await evaluate(`(async()=>{
      const field=document.querySelector('${field}'),help=document.querySelector('${help}'),root=document.querySelector('${segment}');
      const measure=()=>[root.getBoundingClientRect().height,field.getBoundingClientRect().top,field.getBoundingClientRect().height];
      const nextFrame=()=>new Promise(requestAnimationFrame);
      const before=measure(),hidden=getComputedStyle(help).visibility;
      field.focus();await nextFrame();await nextFrame();
      const focused=measure(),visible=getComputedStyle(help).visibility,description=field.getAttribute('aria-describedby');
      field.blur();await nextFrame();await nextFrame();
      return {before,focused,after:measure(),hidden,visible,hiddenAfter:getComputedStyle(help).visibility,description};
    })()`);
    assert.equal(result.hidden,'visible');assert.equal(result.visible,'visible');assert.equal(result.hiddenAfter,'visible');
    assert.equal(result.description,help.slice(1));
    assert.ok(result.before.every((value,index)=>Math.abs(value-result.focused[index])<1&&Math.abs(value-result.after[index])<1),'focus/blur preserves segment and field geometry');
  };
  for(const tool of ['planner','group-vote','bring']){
    await navigate('?page='+tool);await until(()=>evaluate("document.querySelector('#create-password')!==null"));
    assert.equal(await evaluate("document.querySelector('.create-planner-settings .anonymous-choice')!==null&&document.querySelector('.create-planner-organizer .anonymous-choice')===null"),true,'anonymity belongs to settings on every tool');
    await input('#create-password','secret');
    for(const width of [320,720,1440])for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark']){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      await evaluate(`(async()=>{const select=document.querySelector('.language-select');select.value='${locale}';select.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='${theme}';await document.fonts.ready;})()`);
      await check('#create-password','#create-password-help','.create-planner-organizer');
      if(width>=720)assert.equal(await evaluate("(()=>{const a=document.querySelector('.create-planner-settings').getBoundingClientRect(),b=document.querySelector('.create-planner-organizer').getBoundingClientRect();return Math.abs(a.top-b.top)<1&&Math.abs(a.bottom-b.bottom)<1;})()"),true,`settings and organiser frames align/${tool}/${width}/${locale}/${theme}`);
    }
    const id=crypto.randomUUID(),option=crypto.randomUUID();
    await evaluate(`(async()=>{
      const {updateLocal}=await import('/src/data/polls.js');
      await updateLocal('${id}',row=>{row.base={title:'Help test',description:'',organizerName:'Mark',organizer:false,status:'open',votes:{},claims:{},revision:1,
        dates:{'2027-01-02':{date:'2027-01-02',time:''}},options:{'${option}':{id:'${option}',label:'Choice',position:0,revision:1}},items:{'${option}':{id:'${option}',label:'Bread',quantity:1,position:0,revision:1}}};},'${tool}');
    })()`);
    await navigate('?'+(tool==='planner'?'poll':tool==='bring'?'bring':'vote')+'='+id);
    await until(()=>evaluate("document.querySelector('#voter-password')!==null"));
    for(const width of [320,720,1440])for(const locale of ['en-GB','nl-BE'])for(const theme of ['light','dark']){
      await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      await evaluate(`(()=>{const select=document.querySelector('.language-select');select.value='${locale}';select.dispatchEvent(new Event('change',{bubbles:true}));document.documentElement.dataset.theme='${theme}';})()`);
      await check('#voter-password','#voter-password-help','.form .collapsible-segment');
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: password help stays visible without moving organiser/login segments across three tools, both languages/themes and mobile/tablet/desktop.');
});
