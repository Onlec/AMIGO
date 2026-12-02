import React,{forwardRef} from 'react';
import CollapsibleSegment from './CollapsibleSegment.jsx';

// Stay open for ordinary content changes. Explicit resets can still run the
// existing close/swap/open sequence through the forwarded ref.
export default forwardRef(function ResizableSegment({className='',...props},ref){
  return <CollapsibleSegment {...props} ref={ref} className={'resizable-segment'+(className?' '+className:'')} open initiallyExpanded/>;
});
