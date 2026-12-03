import {useEffect,useState} from 'react';

// Required ratings are a local draft until a complete ballot can be sent atomically.
export default function useRatingBallot({options,myVotes,onVote,votingMode='standard',requireAll=false}){
  const [draft,setDraft]=useState(null),[retry,setRetry]=useState(false);
  const saved=JSON.stringify(myVotes);
  useEffect(()=>{setDraft(null);setRetry(false);},[saved]);
  const answers=requireAll?(draft||myVotes):myVotes;
  const values=votingMode==='yes-no'?['yes','no']:['yes','maybe','no'];
  const missing=Object.keys(options).filter(id=>!values.includes(answers[id])).length;
  const dirty=requireAll&&Object.keys(options).some(id=>(answers[id]||'none')!==(myVotes[id]||'none'));
  async function choose(id,value){
    if(!requireAll)return onVote(id,value);
    const next={...answers,[id]:value};setDraft(next);setRetry(false);
    if(Object.keys(options).some(option=>!values.includes(next[option])))return;
    const changes=Object.fromEntries(Object.keys(options).map(option=>[option,next[option]]));
    setRetry(await onVote(id,value,changes)!==true);
  }
  return {answers,values,missing,dirty,retry,choose,retrySave:()=>{const id=Object.keys(options)[0];return choose(id,answers[id]);}};
}
