import React,{useLayoutEffect,useRef} from 'react';

// Match the natural field rows in the paired creation segments. Measuring the
// fields (rather than their grid tracks) also handles translated/wrapped help.
export default function CreationForm({children,...props}){
  const form=useRef(null);
  useLayoutEffect(()=>{
    const root=form.current;
    const columns=['.create-planner-settings','.create-planner-organizer'].map(selector=>{
      const fields=root.querySelector(selector+' .planner-fields');
      return [...fields.children];
    });
    const measure=()=>{
      for(let row=0;row<3;row++){
        const height=Math.max(...columns.map(column=>column[row]?.getBoundingClientRect().height||0));
        root.style.setProperty('--creation-row-'+row,height+'px');
      }
    };
    const observer=new ResizeObserver(measure);
    columns.flat().forEach(field=>observer.observe(field));
    measure();
    return()=>observer.disconnect();
  },[]);
  return <form {...props} ref={form}>{children}</form>;
}
