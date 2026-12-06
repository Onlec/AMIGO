import { message } from './index.js';

// The RPC currently returns Dutch messages. Map that contract to stable client keys.
// Keep the server's fixed message contract separate from editable translations.
const serverKeys = new Map([
  ['Kies minstens één datum.', 'validation.oneDate'],
  ['Vul een geldig tijdstip in.', 'times.required'],
  ['Vul een tijdstip in voor elke datum.', 'times.required'],
  ['Het tijdstip is gewijzigd. Controleer de datum opnieuw.', 'vote.refreshRequired'],
  ['Deze opdracht is niet geldig.', 'action.invalid'],
  ['Vernieuw de pagina om online te stemmen.', 'vote.updateRequired'],
  ['De gekozen datum blijft behouden.', 'server.keepDate'],
  ['De prikker is gesloten of verwijderd.', 'server.closedOrRemoved'],
  ['De prikker is gesloten.', 'server.closed'],
  ['Deze aanmelding is niet geldig. Probeer opnieuw.', 'server.invalidLogin'],
  ['Deze datum is verwijderd.', 'server.dateRemoved'],
  ['Deze deelnemer is verwijderd.', 'server.voterRemoved'],
  ['Deze naam is al in gebruik. Kies je bestaande stem of gebruik een andere naam.', 'server.nameTaken'],
  ['Kies een stemwachtwoord.', 'server.passwordRequired'],
  ['Kies minstens twee datums.', 'server.twoDates'],
  ['Onbekende wijziging.', 'server.unknownChange'],
  ['Ontgrendel eerst de bewerkmodus.', 'server.organizerRequired'],
  ['Sessie ontbreekt.', 'server.sessionMissing'],
  ['Vul je beschikbaarheid in.', 'server.availabilityRequired'],
  ['Vul je naam in.', 'validation.nameRequired'],
  ['Wachtwoord klopt niet.', 'server.wrongPassword'],
  ['Prikker niet gevonden.', 'sync.missing'],
  ['Heropen de poll om datums aan te passen.', 'organizer.reopenForDates'],
  ['De gekozen einddatum blijft behouden.', 'organizer.keepFinalDate'],
]);

export function errorMessage(error) {
  if(error?.message?.startsWith('draw.'))return message(error.message);
  if(['recovery.invalid','recovery.differentPassword'].includes(error?.message))return message(error.message);
  if(error?.message==='planner.allRequired')return message(error.message);
  if(['dataExport.onlineRequired','dataExport.signInRequired','dataExport.missing','dataExport.failed'].includes(error?.message))return message(error.message);
  if(['group.allRequired','group.modeChanged','group.modeConfirmRequired','group.modeInvalid'].includes(error?.message))return message(error.message);
  if(['anonymous.changed','anonymous.confirmRequired'].includes(error?.message))return message(error.message);
  if(['limits.title','limits.name','limits.item','limits.note','limits.description'].includes(error?.message))return message(error.message);
  if (['bring.itemsRequired','bring.itemInvalid','bring.capacity','bring.changed','bring.closed','bring.quantityBelowClaims','bring.claimedRemoval','group.twoOptions','group.optionChanged','group.closed','group.missing','group.reopenFirst'].includes(error?.message)) return message(error.message);
  if (error?.localizationKey) return message(error.localizationKey);
  const key = serverKeys.get(error?.message);
  if (key) return message(key);
  const removedDate = /^De datum (\d{4}-\d{2}-\d{2}) is verwijderd\. Controleer je keuzes\.$/.exec(error?.message || '');
  if (removedDate) return message('server.specificDateRemoved', { date: removedDate[1] });
  return message('error.generic');
}

const credentialErrors = new Set(['server.wrongPassword', 'server.nameTaken']);

export function loginRejection(rejection) {
  const detail = rejection?.key === 'sync.rejection' ? rejection.params?.detail : rejection;
  const resolved = typeof detail === 'string' ? errorMessage({message: detail}) : detail;
  return credentialErrors.has(resolved?.key) ? message('login.credentialsMismatch') : detail;
}

export function isLoginNotice(notice, loginResults = {}) {
  if (notice?.params?.operation?.key === 'login.signIn' || notice?.key === 'login.credentialsMismatch') return true;
  // Receipts identify already cached duplicates, including older text notices.
  return Object.values(loginResults).some(result => result.rejection
    && JSON.stringify(result.rejection) === JSON.stringify(notice));
}
