import React from 'react';

export default function OrganizerPanelFrame({title,final=false,children}){
  return <section className={'organizer-panel'+(final?' organizer-panel--final':'')}>
    <h2>{title}</h2>
    {children}
  </section>;
}
