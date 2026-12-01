import assert from 'node:assert/strict';
import {withBrowser, until, pause} from './fixtures/browser.mjs';

process.env.VITE_SUPABASE_URL = '';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = '';
await withBrowser(async ({command, evaluate, origin, errors}) => {
  await command('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion', value:'no-preference'}]});
  await command('Emulation.setDeviceMetricsOverride', {width:1440, height:900, deviceScaleFactor:1, mobile:false});
  await command('Page.navigate', {url:origin});
  await until(() => evaluate("document.querySelectorAll('[data-tool-index]').length===15"));
  await evaluate('document.fonts.ready');
  assert.equal(await evaluate(`(()=>{
    const total=document.querySelectorAll('[data-tool-index]').length;
    const front=document.querySelector('#sv > g[data-i="'+(total-1)+'"] > .kb');
    const rear=document.querySelector('#sv > g[data-i="'+(total-2)+'"] > .kb');
    const length=rear.getTotalLength();
    for(let step=0;step<=200;step++)if(!front.isPointInFill(rear.getPointAtLength(length*step/200)))return false;
    return true;
  })()`),true,'rear lower card and tab stay behind the front lower card at rest');
  const trace = await evaluate(`(async () => {
    const list=document.querySelector('.home-directory__body'),samples=[];
    const joined=()=>[...document.querySelectorAll('#sv > g[data-i]')].every(card=>card.querySelectorAll(':scope > .k, :scope > .kb').length===1&&!card.querySelector('.sm, .smb'));
    list.scrollTop=0;
    document.querySelector('#pv').click();
    samples.push({top:list.scrollTop,selected:document.querySelector('[data-tool-index][aria-current=true], [data-tool-index][aria-pressed=true]').dataset.toolIndex,joined:joined()});
    for(let frame=0;frame<90;frame++){
      await new Promise(requestAnimationFrame);
      samples.push({top:list.scrollTop,selected:document.querySelector('[data-tool-index][aria-current=true], [data-tool-index][aria-pressed=true]').dataset.toolIndex,joined:joined()});
    }
    return samples;
  })()`);
  assert.equal(trace[0].top, 0, 'button click does not immediately jump the list');
  assert.ok(trace.every(sample=>sample.joined),'tabs and cards share a continuous silhouette throughout the animation');
  assert.ok(trace.filter(sample => sample.selected==='0').every(sample => sample.top===0), 'list waits for the selected card to change');
  assert.equal(trace.find(sample => sample.top>0)?.selected, '14', 'selection changes before list movement starts');
  assert.ok(new Set(trace.map(sample => sample.top)).size>3, 'list scrolls through intermediate positions');
  const visible = () => evaluate(`(() => {
    const bounds=document.querySelector('.home-directory__body').getBoundingClientRect();
    const row=document.querySelector('[data-tool-index][aria-current=true], [data-tool-index][aria-pressed=true]').getBoundingClientRect();
    return row.top>=bounds.top-1 && row.bottom<=bounds.bottom+1;
  })()`);
  await until(visible);
  await evaluate("document.querySelector('#nx').click()");
  await until(() => evaluate("document.querySelector('[data-tool-index=\"0\"]').getAttribute('aria-pressed')==='true'"));
  await pause(80);
  const stopped = await evaluate(`(async () => {
    const list=document.querySelector('.home-directory__body');
    document.querySelector('#sv').dispatchEvent(new WheelEvent('wheel',{deltaY:120,cancelable:true,bubbles:true}));
    const top=list.scrollTop,positions=[];
    for(let frame=0;frame<30;frame++){await new Promise(requestAnimationFrame);positions.push(list.scrollTop);}
    return {top,positions};
  })()`);
  // The compositor may commit its pending frame before the instant cancellation.
  assert.ok(stopped.positions.every(top => top===stopped.positions[0]), 'wheel input cancels any in-flight list scroll: '+JSON.stringify(stopped));
  assert.deepEqual(errors, []);
  console.log('PASS: animated Previous/Next update selection before smoothly revealing it; rotary wheel input stops list following.');
});
