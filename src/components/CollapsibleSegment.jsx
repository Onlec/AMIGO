import React, { createContext, forwardRef, useCallback, useContext, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import {registerSegment} from '../utils/segmentSequence.js';

const SegmentTransition=createContext(null);
export const useSegmentTransition=()=>useContext(SegmentTransition);

const CollapsibleSegment=forwardRef(function CollapsibleSegment({title,open,disabled=false,children,initiallyExpanded=false,className='',...props},ref){
 const root=useRef(null),legend=useRef(null),content=useRef(null),body=useRef(null);
 const task=useRef(null),focusAfter=useRef(null),sequence=useRef(null),wanted=useRef(Boolean(open));wanted.current=Boolean(open);
 const motion=useRef({visible:Boolean(initiallyExpanded&&open),complete:null});
 const [visible,setVisible]=useState(motion.current.visible),[phase,setPhase]=useState('idle');
 const [height,setHeight]=useState(initiallyExpanded?null:0),[frameVisible,setFrameVisible]=useState(false),[focusRevision,setFocusRevision]=useState(0);

 const restoreFocus=useCallback(()=>{
  const current=task.current;task.current=null;
  if(current?.restore&&document.activeElement===legend.current)focusAfter.current=current;
  current?.onComplete?.();
 },[]);
 const transitionContent=useCallback((commit,focusSelector='button:not(:disabled), input:not(:disabled)',onComplete)=>{
  if(task.current)return false;
  const shouldRestore=root.current?.contains(document.activeElement)||document.activeElement===document.body;
  if(!wanted.current||window.matchMedia('(prefers-reduced-motion: reduce)').matches){
   const origin=document.activeElement;commit();
   if(wanted.current&&shouldRestore){focusAfter.current={focusSelector,origin,direct:true};setFocusRevision(value=>value+1);}
   onComplete?.();return true;
  }
  task.current={commit,focusSelector,restore:shouldRestore,onComplete,committed:false};
  if(shouldRestore)legend.current?.focus({preventScroll:true});
  setPhase('queued');sequence.current?.request();return true;
 },[]);
 useImperativeHandle(ref,()=>({transitionContent}),[transitionContent]);

 useLayoutEffect(()=>{
  if(phase!=='idle'||!focusAfter.current)return;
  const request=focusAfter.current;let frame;
  const attempt=()=>{
   const active=document.activeElement;
   if(!(active===legend.current||(request.direct&&(active===request.origin||active===document.body)))||root.current?.dataset.open!=='true'){focusAfter.current=null;return;}
   const target=(typeof request.focusSelector==='function'?request.focusSelector():root.current.querySelector(request.focusSelector))||legend.current;
   // A focus target in another segment may still be waiting for its turn.
   if(target?.closest('[inert]')&&root.current.closest('.planner-page')?.dataset.segmentSequence!=='idle'){frame=requestAnimationFrame(attempt);return;}
   focusAfter.current=null;
   (target?.closest('[inert]')?legend.current:target)?.focus({preventScroll:true});
  };
  attempt();return()=>cancelAnimationFrame(frame);
 },[phase,focusRevision]);

 useLayoutEffect(()=>{
  let disposed=false;
  const setOpen=value=>{motion.current.visible=value;setVisible(value);};
  function animate(nextPhase,nextOpen){
   return new Promise(resolve=>{
    let timer;
    const complete=()=>{
     clearTimeout(timer);motion.current.complete=null;
     if(!disposed){if(nextOpen)restoreFocus();setPhase(nextOpen?'idle':'closed');}
     resolve();
    };
    motion.current.complete=complete;setPhase(nextPhase);setOpen(nextOpen);
    // transitionend is primary. The fallback covers zero-height content and a
    // motion preference changing while a transition is already running.
    timer=setTimeout(complete,nextOpen?400:300);
   });
  }
  const entry={node:root.current,wanted:()=>wanted.current,visible:()=>motion.current.visible,
   hasTask:()=>Boolean(task.current),pendingSwap:()=>Boolean(task.current&&!task.current.committed),
   close:()=>animate('closing',false),show:()=>animate('opening',true),
   commit:()=>{if(task.current&&!task.current.committed){task.current.committed=true;setPhase('swapping');task.current.commit();}},
   instant:()=>{setOpen(wanted.current);restoreFocus();setPhase('idle');},
   settle:()=>{if(!motion.current.complete){if(!wanted.current)restoreFocus();setPhase('idle');}}
  };
  sequence.current=registerSegment(entry);
  return()=>{disposed=true;sequence.current?.dispose();sequence.current=null;motion.current.complete?.();task.current=null;focusAfter.current=null;};
 },[restoreFocus]);

 useLayoutEffect(()=>{sequence.current?.request();},[open]);
 useLayoutEffect(()=>{
  const node=content.current,measure=()=>setHeight(node.getBoundingClientRect().height);
  measure();
  const observer=new ResizeObserver(entries=>{for(const entry of entries){if(entry.target===node)measure();else setFrameVisible(entry.contentRect.height>0);}});
  observer.observe(node);observer.observe(body.current);return()=>observer.disconnect();
 },[]);
 const interactive=Boolean(open&&visible&&phase==='idle');
 return <fieldset {...props} ref={root} className={'collapsible-segment'+(className?' '+className:'')} data-open={visible} data-frame={visible||frameVisible} data-phase={phase}
  disabled={disabled||!interactive} aria-busy={phase!=='idle'||undefined} style={{'--segment-height':height===null?'auto':`${height}px`}}>
  <legend ref={legend} tabIndex={-1}>{title}</legend>
  <div ref={body} className="collapsible-segment__body" aria-hidden={!interactive} inert={interactive?undefined:''}
   onTransitionEnd={event=>{if(event.target===event.currentTarget&&event.propertyName==='height')motion.current.complete?.();}}>
   <div className="collapsible-segment__clip"><div ref={content} className="collapsible-segment__content"><SegmentTransition.Provider value={transitionContent}>{children}</SegmentTransition.Provider></div></div>
  </div>
 </fieldset>;
});
export default CollapsibleSegment;
