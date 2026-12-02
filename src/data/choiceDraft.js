const key='amigo-group-vote-v1:create-draft';
export function readChoiceDraft(){
  try{
    const draft=JSON.parse(localStorage.getItem(key)||'null');
    return draft&&Array.isArray(draft.options)?{...draft,options:draft.options.filter(option=>option.label.trim()||option.description.trim())}:null;
  }catch{return null;}
}
export function saveChoiceDraft(value){
  const {title='',description='',organizerName='',participating=true,anonymous=false,votingMode='standard',requireAll=false,options=[]}=value;
  const safeOptions=options.map(({id,label='',description=''})=>({id,label,description}));
  try{localStorage.setItem(key,JSON.stringify({title,description,organizerName,participating,anonymous,votingMode,requireAll,options:safeOptions}));}catch{}
}
export function clearChoiceDraft(){try{localStorage.removeItem(key);}catch{}}
