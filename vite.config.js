import { offlineShell } from './build/offline.js';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), offlineShell()],
    // Explicitly map public settings only, including unprefixed deployment names.
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(env.VITE_SUPABASE_URL ?? env.SUPABASE_URL ?? ''),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.SUPABASE_PUBLISHABLE_KEY ?? ''),
      'import.meta.env.VITE_PRIVACY_CONTROLLER': JSON.stringify(env.VITE_PRIVACY_CONTROLLER ?? env.PRIVACY_CONTROLLER ?? ''),
      'import.meta.env.VITE_PRIVACY_EMAIL': JSON.stringify(env.VITE_PRIVACY_EMAIL ?? env.PRIVACY_EMAIL ?? ''),
      'import.meta.env.VITE_PRIVACY_HOSTING_PROVIDER': JSON.stringify(env.VITE_PRIVACY_HOSTING_PROVIDER ?? env.PRIVACY_HOSTING_PROVIDER ?? ''),
      'import.meta.env.VITE_PRIVACY_STORAGE_REGION': JSON.stringify(env.VITE_PRIVACY_STORAGE_REGION ?? env.PRIVACY_STORAGE_REGION ?? ''),
    },
  };
});
