import {useState} from 'react';

// Approval belongs to exactly the draft and impact the organiser reviewed.
export default function useEditConfirmation(draft){
  const [reviewed,setReviewed]=useState(null);
  const revision=JSON.stringify(draft);
  return {confirmed:reviewed===revision,request:()=>setReviewed(revision),clear:()=>setReviewed(null)};
}
