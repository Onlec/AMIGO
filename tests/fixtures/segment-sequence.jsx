import React,{createRef,useLayoutEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import CollapsibleSegment from '../../src/components/CollapsibleSegment.jsx';

export function mount(node){
 const controls={commits:0};
 function Harness(){
  const [wanted,setWanted]=useState([true,true,true,true,false]),[versions,setVersions]=useState([0,0,0,0,0]);
  const refs=useRef(Array.from({length:5},()=>createRef()));
  useLayoutEffect(()=>{
   controls.setWanted=setWanted;
   controls.swapAll=()=>refs.current.slice(0,4).forEach((ref,index)=>ref.current.transitionContent(()=>{controls.commits++;setVersions(current=>current.map((value,i)=>value+(i===index?1:0)));}));
   controls.edit=()=>refs.current[3].current.transitionContent(()=>setWanted([true,false,true,true,false]));
   controls.cancel=()=>refs.current[3].current.transitionContent(()=>setWanted([true,true,true,true,false]));
  },[]);
  return <main className="page planner-page" data-sequence-test><div className="form">{wanted.map((open,index)=><CollapsibleSegment key={index} ref={refs.current[index]} data-test-id={index+1} title={'0'+(index+1)+' — Segment'} open={open} initiallyExpanded><p>Content {versions[index]}</p><button type="button">Action</button></CollapsibleSegment>)}</div></main>;
 }
 const root=createRoot(node);root.render(<Harness/>);controls.unmount=()=>root.unmount();return controls;
}
