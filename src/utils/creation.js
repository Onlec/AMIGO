import {plannerTextErrors} from './textLimits.js';

export function creationErrors(form,password){
  const errors=plannerTextErrors(form);
  if(!form.title.trim())errors.title='validation.titleRequired';
  if(!form.organizerName.trim())errors.organizerName='validation.organizerRequired';
  if(!password)errors.password='validation.organizerPassword';
  return errors;
}
