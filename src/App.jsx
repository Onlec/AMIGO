import React, { useEffect, useState } from 'react';
import SiteHeader from './components/SiteHeader.jsx';
import HomePage from './components/HomePage.jsx';
import CreatePollPage from './components/CreatePollPage.jsx';
import CreateChoicePage from './components/CreateChoicePage.jsx';
import CreateBringPage from './components/CreateBringPage.jsx';
import BringPage from './components/BringPage.jsx';
import CreateDrawPage from './components/CreateDrawPage.jsx';
import DrawPage from './components/DrawPage.jsx';
import PollPage from './components/PollPage.jsx';
import StatisticsPage from './components/StatisticsPage.jsx';
import PrivacyPage from './components/PrivacyPage.jsx';
import SiteFooter from './components/SiteFooter.jsx';
import { PLANNER_ONLY } from './config.js';
import { useLocale } from './i18n/react.js';
import { t } from './i18n/index.js';

function getRoute() {
  const params = new URLSearchParams(window.location.search);
  const pollId = params.get('poll');
  if(params.get('draw'))return {name:'draw-event',tool:'draw',pollId:params.get('draw'),share:params.get('screen')==='share'};
  if(params.get('page')==='draw')return {name:'draw',tool:'draw'};
  if(params.get('bring'))return {name:'bring-list',tool:'bring',pollId:params.get('bring'),share:params.get('screen')==='share'};
  if(params.get('page')==='bring')return {name:'bring',tool:'bring'};
  if (pollId) {
    return { name: 'poll', tool: 'planner', pollId, share: params.get('screen') === 'share' };
  }
  if(params.get('vote'))return {name:'poll',tool:'group-vote',pollId:params.get('vote'),share:params.get('screen')==='share'};
  if(params.get('page')==='group-vote')return {name:'group-vote',tool:'group-vote'};
  if (params.get('page') === 'planner') {
    return { name: 'planner' };
  }
  if (params.get('page') === 'statistics') return { name: 'statistics' };
  if (params.get('page') === 'privacy') return { name: 'privacy' };
  return { name: PLANNER_ONLY ? 'planner' : 'home' };
}

export default function App() {
  const locale = useLocale();
  const [route, setRoute] = useState(getRoute);
  useEffect(()=>{const update=()=>setRoute(getRoute());window.addEventListener('popstate',update);return()=>window.removeEventListener('popstate',update);},[]);
  useEffect(() => {
    if (route.name !== 'home') document.title = t(route.name === 'privacy'?'privacy.documentTitle':route.name === 'statistics' ? 'statistics.documentTitle' : route.tool==='draw'?'draw.documentTitle':route.tool==='bring'?'bring.documentTitle':route.tool==='group-vote'?'group.documentTitle':'app.documentTitle');
  }, [route.name, route.tool, locale]);

  function showShare(pollId, link, tool='planner') {
    window.history.replaceState(null, '', link + '&screen=share');
    setRoute({ name: tool==='draw'?'draw-event':tool==='bring'?'bring-list':'poll', tool, pollId, share: true });
  }

  if (route.name === 'home') {
    return <><HomePage /><SiteFooter /></>;
  }

  return (
    <>
      <SiteHeader />
      {route.name==='draw'&&<CreateDrawPage onCreated={showShare}/>}
      {route.name==='draw-event'&&<DrawPage key={route.pollId} pollId={route.pollId} share={route.share}/>}
      {route.name === 'bring' && <CreateBringPage onCreated={showShare} />}
      {route.name === 'bring-list' && <BringPage key={route.pollId} pollId={route.pollId} share={route.share} />}
      {route.name === 'poll' && <PollPage key={route.tool+route.pollId} tool={route.tool} pollId={route.pollId} share={route.share} />}
      {route.name === 'planner' && <CreatePollPage onCreated={showShare} />}
      {route.name === 'group-vote' && <CreateChoicePage onCreated={showShare} />}
      {route.name === 'statistics' && <StatisticsPage />}
      {route.name === 'privacy' && <PrivacyPage />}
      <SiteFooter />
    </>
  );
}
