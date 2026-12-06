import { PLANNER_STORAGE_NAMESPACE } from './config.js';

export const TOOLS = [
  { id: 'planner', name: 'tools.poll.name', description: 'tools.poll.description', route: '?page=planner', linkParam: 'poll', namespace: PLANNER_STORAGE_NAMESPACE, rpc: 'amigo', channel: 'amigo:' },
  { id: 'group-vote', name: 'group.name', description: 'group.description', route: '?page=group-vote', linkParam: 'vote', namespace: 'amigo-group-vote-v1', rpc: 'amigo_choice', channel: 'amigo-choice:' },
  { id: 'bring', name: 'home.tools.bring.name', description: 'home.tools.bring.description', route: '?page=bring', linkParam: 'bring', namespace: 'amigo-bring-v1', rpc: 'amigo_bring', channel: 'amigo-bring:' },
  { id: 'draw', name: 'home.tools.draw.name', description: 'home.tools.draw.description', route: '?page=draw', linkParam: 'draw', namespace: 'amigo-draw-v1', rpc: 'amigo_draw', channel: 'amigo-draw:' },
];
export const toolFor = (id = 'planner') => TOOLS.find(tool => tool.id === id) || TOOLS[0];
export const toolLink = (id, tool = 'planner') => new URL('?' + toolFor(tool).linkParam + '=' + id, location.href).href;
