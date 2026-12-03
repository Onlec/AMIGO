export const TEXT_LIMITS=Object.freeze({title:120,name:60,item:120,note:500,description:1000});

// Match HTML maxlength (UTF-16 units). Existing server text can stay unchanged
// or be shortened, so introducing limits never truncates an existing record.
export function textLimitError(value,kind,original=''){
  const next=String(value??'').trim(),before=String(original??'').trim(),limit=TEXT_LIMITS[kind];
  return next.length<=limit||next===before||(before.length>limit&&next.length<before.length)?'':'limits.'+kind;
}
export function plannerTextErrors(form,original={}){
  return Object.fromEntries([['title','title'],['description','description'],['organizerName','name']]
    .map(([field,kind])=>[field,textLimitError(form[field],kind,original[field])]).filter(([,error])=>error));
}
export function editorTextError(title,description,original){
  return !title.trim()?'validation.titleRequired':textLimitError(title,'title',original.title)||textLimitError(description,'description',original.description);
}
export function itemTextError(item,original={}){
  return textLimitError(item.label,'item',original.label)||textLimitError(item.description,'note',original.description);
}
export function itemsTextError(items,original={}){
  return items.map(item=>itemTextError(item,original[item.id])).find(Boolean)||'';
}
