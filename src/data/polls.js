import { openDB } from 'idb';
import { PLANNER_STORAGE_NAMESPACE } from '../config.js';
import { message } from '../i18n/index.js';
import { saveDraft } from './draft.js';
import { toolFor } from '../tools.js';

const databases = new Map();
const updates = new EventTarget();
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(PLANNER_STORAGE_NAMESPACE) : null;
function notify(id) {
  updates.dispatchEvent(new CustomEvent('change', { detail: id }));
}
if (channel) channel.onmessage = ({ data }) => notify(data);

function db(tool = 'planner') {
  if (!databases.has(tool)) databases.set(tool, openDB(toolFor(tool).namespace, 1, {
    upgrade(connection) { connection.createObjectStore('polls', { keyPath: 'id' }); },
  }));
  return databases.get(tool);
}

export function watchPoll(id, callback, tool = 'planner') {
  const listener = event => { if (event.detail === (tool === 'planner' ? id : tool + ':' + id)) callback(); };
  updates.addEventListener('change', listener);
  return () => updates.removeEventListener('change', listener);
}

export async function readLocal(id, tool = 'planner') { return (await db(tool)).get('polls', id); }
export async function pendingPolls() {
  return (await (await db()).getAll('polls')).filter(row => row.queue.length).map(row => row.id);
}

export async function discardPendingActions(id) {
  const row = await readLocal(id);
  if (!row?.queue.length) return;
  const draft = row.queue.find(item => item.kind === 'createPoll')?.body;
  if (draft) saveDraft({ ...draft, selectedDates: draft.dates });
  const key = row.queue.every(item => item.kind === 'ballot') ? 'vote.discarded' : 'action.discarded';
  await updateLocal(id,current => {
    current.queue = [];
    if (!current.notices.some(notice => notice?.key === key)) current.notices.push(message(key));
  });
}

export async function updateLocal(id, change, tool = 'planner') {
  const tx = (await db(tool)).transaction('polls', 'readwrite');
  const row = await tx.store.get(id) ?? { id, base: null, queue: [], notices: [] };
  change(row);
  await tx.store.put(row);
  await tx.done;
  const topic = tool === 'planner' ? id : tool + ':' + id;
  notify(topic);
  channel?.postMessage(topic);
}

// Display only confirmed server data. Old queued changes must never appear as saved.
export function project(row) { return row?.base ? structuredClone(row.base) : null; }
export async function enqueue() {
  throw Object.assign(new Error('Online confirmation required'), {localizationKey:'action.onlineRequired'});
}
