import React from 'react';
import ItemListEditor from './ItemListEditor.jsx';

export default function ChoiceFields({options,...props}){
  return <ItemListEditor items={options} {...props}/>;
}
