// Public deployment information, never credentials. Do not invent a controller,
// storage region or provider retention period when these have not been supplied.
const configured=value=>String(value||'').trim();
export const privacyController=configured(import.meta.env.VITE_PRIVACY_CONTROLLER);
const email=configured(import.meta.env.VITE_PRIVACY_EMAIL)||'amigo-events@proton.me';
export const privacyEmail=/^[^\s@?<>]+@[^\s@?<>]+\.[^\s@?<>]+$/.test(email)?email:'';
export const privacyRegion=configured(import.meta.env.VITE_PRIVACY_STORAGE_REGION);
export function privacyHosting(hostname=globalThis.location?.hostname||''){
  const provider=configured(import.meta.env.VITE_PRIVACY_HOSTING_PROVIDER);
  if(provider)return provider;
  if(hostname.endsWith('.pages.dev'))return 'Cloudflare Pages';
  if(hostname.endsWith('.vercel.app'))return 'Vercel';
  return '';
}
