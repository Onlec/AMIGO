import {useEffect,useRef,useState} from 'react';

export function hasDraftContent(value){
  return Boolean(value&&(value.title?.trim()||value.description?.trim()||value.organizerName?.trim()
    ||Object.keys(value.selectedDates||{}).length||value.options?.length||value.items?.length
    ||value.names?.length||value.budget||value.giftDate||value.mode==='roster'
    ||value.anonymous||value.requireAll||(value.votingMode&&value.votingMode!=='standard')||value.timesEnabled||value.defaultTime||value.participating===false));
}
export default function useCreationDraft({empty,read,save,clear}){
  const [pending,setPending]=useState(()=>{const value=read();return hasDraftContent(value)?value:null;});
  const [form,setFormState]=useState(empty),[revision,setRevision]=useState(0);
  const saved=useRef(false),generation=useRef(0),edited=useRef(false);
  useEffect(()=>{
    if(pending||saved.current)return;
    const version=generation.current;
    const persist=()=>{if(!saved.current&&generation.current===version){if(hasDraftContent(form))save(form);else if(edited.current)clear();}};
    const timer=setTimeout(persist,250);window.addEventListener('pagehide',persist);
    return()=>{clearTimeout(timer);window.removeEventListener('pagehide',persist);};
  },[form,pending,save,clear]);
  function focus(){requestAnimationFrame(()=>document.getElementById('create-title')?.focus());}
  function setForm(value){generation.current++;edited.current=true;setFormState(value);}
  function resume(){generation.current++;edited.current=false;setFormState({...empty(),...pending});setPending(null);focus();}
  function discardStored(){generation.current++;edited.current=false;clear();}
  function reset(){discardStored();setFormState(empty());setPending(null);setRevision(value=>value+1);focus();}
  function complete(){saved.current=true;generation.current++;clear();}
  return {form,setForm,pending,resume,reset,discardStored,complete,revision};
}
