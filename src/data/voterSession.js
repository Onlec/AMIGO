import { hashPassword } from '../utils/password.js';
import { PLANNER_STORAGE_NAMESPACE } from '../config.js';
import { toolFor } from '../tools.js';

export const voterStorageKey = (id, tool = 'planner') => toolFor(tool).namespace + ':voter:' + id;
export const ballotStorageKey = id => PLANNER_STORAGE_NAMESPACE + ':ballot:' + id;

export async function voterSession(pollId, voter, password) {
  const proof = await hashPassword(pollId + '/voter/' + voter, password);
  return { voter, proof };
}

export function readVoterSession(id, tool = 'planner') {
  try { return JSON.parse(sessionStorage.getItem(voterStorageKey(id, tool)) || 'null'); } catch { return null; }
}

export function rememberVoterSession(id, session, tool = 'planner') {
  const key = voterStorageKey(id, tool);
  if (session) sessionStorage.setItem(key, JSON.stringify(session));
  else sessionStorage.removeItem(key);
}
