import { PLANNER_STORAGE_NAMESPACE } from '../config.js';
const key = PLANNER_STORAGE_NAMESPACE + ':create-draft';
export function readDraft() {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
export function saveDraft(value) {
  // Deliberately whitelist non-secret fields; never persist credentials here.
  const { title='', description='', organizerName='', participating=true, anonymous=false, votingMode='standard',requireAll=false,selectedDates={}, timesEnabled=false, defaultTime='' } = value;
  try { localStorage.setItem(key, JSON.stringify({ title, description, organizerName, participating, anonymous,votingMode,requireAll, selectedDates, timesEnabled, defaultTime })); } catch {}
}
export function clearDraft() { try { localStorage.removeItem(key); } catch {} }
