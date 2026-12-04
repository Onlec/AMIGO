import React,{forwardRef} from 'react';

// Text actions keep their contextual layout; icon buttons share a compact shape.
const Button=forwardRef(function Button({variant='primary',iconOnly=false,className='',type='button',...props},ref){
  return <button ref={ref} type={type} className={['btn','btn-'+variant,iconOnly&&'btn-icon',className].filter(Boolean).join(' ')} {...props}/>;
});
export default Button;
