import {flushSync} from 'react-dom';

const pages=new WeakMap();
const STAGGER=80,PAUSE=80;
const wait=duration=>new Promise(resolve=>setTimeout(resolve,duration));
const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const documentOrder=(a,b)=>a.node.compareDocumentPosition(b.node)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1;

// One coordinator per page. Content-height changes do not enter this queue;
// only actual open/close requests and explicit close/swap/open transitions do.
export function registerSegment(entry){
 const page=entry.node.closest('.planner-page')||entry.node.closest('main')||entry.node.parentElement;
 let sequence=pages.get(page);
 if(!sequence){
  const entries=new Set();let frame=null,running=false;
  const live=()=>[...entries].filter(item=>item.node.isConnected);
  const closing=item=>item.visible()&&(!item.wanted()||item.pendingSwap());
  const needed=()=>live().some(item=>item.visible()!==item.wanted()||item.hasTask());
  const apply=callback=>flushSync(callback);
  async function run(){
   frame=null;running=true;
   try{
    while(needed()){
     if(reduced()){
      apply(()=>{for(const item of live())item.commit();});
      apply(()=>{for(const item of live())item.instant();});
      continue;
     }
     // Close all affected frames before starting any opening. A content swap
     // can change other segments' permissions, so collect those closures too.
     while(true){
      const closes=live().filter(closing).sort(documentOrder).reverse();
      if(closes.length){
       page.dataset.segmentSequence='closing';
       const movements=[];
       for(const item of closes){
        if(entries.has(item)&&closing(item))apply(()=>movements.push(item.close()));
        if(item!==closes.at(-1))await wait(STAGGER);
       }
       await Promise.all(movements);
       await wait(PAUSE);
      }
      const swaps=live().filter(item=>item.pendingSwap()&&!item.visible());
      if(swaps.length){
       page.dataset.segmentSequence='swapping';
       apply(()=>{for(const item of swaps)item.commit();});
       await paint();
      }
      if(!live().some(closing))break;
     }
     const opens=live().filter(item=>item.wanted()&&!item.visible()).sort(documentOrder);
     if(opens.length){
      page.dataset.segmentSequence='opening';
      const movements=[];
      for(const item of opens){
       if(live().some(closing))break;
       if(entries.has(item)&&item.wanted())apply(()=>movements.push(item.show()));
       if(item!==opens.at(-1))await wait(STAGGER);
      }
      await Promise.all(movements);
     }
     apply(()=>{for(const item of live())item.settle();});
    }
   }finally{
    running=false;
    if(needed())request();
    else {apply(()=>{for(const item of live())item.settle();});page.dataset.segmentSequence='idle';}
   }
  }
  function request(){
   if(running||frame!==null)return;
   page.dataset.segmentSequence='pending';
   frame=requestAnimationFrame(run);
  }
  sequence={request,add(item){entries.add(item);request();},remove(item){entries.delete(item);if(!entries.size&&frame!==null){cancelAnimationFrame(frame);frame=null;page.dataset.segmentSequence='idle';}}};
  pages.set(page,sequence);
 }
 sequence.add(entry);
 return {request:sequence.request,dispose:()=>sequence.remove(entry)};
}
