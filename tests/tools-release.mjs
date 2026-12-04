// Full local introduction check. All data is temporary; SQL uses pinned PGlite.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {registeredToolAdapters} from './fixtures/tool-adapters.mjs';
registeredToolAdapters();
const checks=[
  ['tests/tools-browser.mjs'],
  ['tests/recovery-browser.mjs'],
  ['--test','tests/personal-data.test.mjs','tests/share-text.test.mjs','tests/statistics.test.mjs','tests/localization.test.mjs','tests/text-limits.test.mjs','tests/recovery.test.mjs'],
  ['tests/personal-data-browser.mjs'],['tests/privacy-browser.mjs'],['tests/planner-sql-local.mjs'],
];
for(const args of checks){
  const result=spawnSync(process.execPath,args,{cwd:fileURLToPath(new URL('../',import.meta.url)),env:process.env,stdio:'inherit',windowsHide:true});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error('Tool introduction check failed: '+args.join(' ')+' (exit '+result.status+')');
}
console.log('PASS: full local tool introduction checks. See docs/new-tool-checklist.md for real-environment concurrency checks.');
